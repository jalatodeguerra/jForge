use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc::{sync_channel, RecvTimeoutError, SyncSender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, State};

const DEFAULT_PORT: u16 = 47657;
const MAX_HEADER_BYTES: usize = 64 * 1024;
const MAX_BODY_BYTES: usize = 32 * 1024 * 1024;
const READY_TIMEOUT: Duration = Duration::from_secs(15);
const RPC_TIMEOUT: Duration = Duration::from_secs(120);
const DISCOVERY_FILE: &str = "agent-api.json";

#[derive(Clone, Debug, Serialize)]
pub struct AgentRequest {
    pub id: u64,
    pub method: String,
    pub params: Value,
}

#[derive(Clone, Debug)]
pub struct AgentReply {
    pub ok: bool,
    pub result: Option<Value>,
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RpcPayload {
    method: String,
    #[serde(default)]
    params: Value,
}

#[derive(Debug, Serialize, Deserialize)]
struct DiscoveryInfo {
    port: u16,
    token: String,
    pid: u32,
    version: u32,
}

type DispatchFn = Box<dyn Fn(AgentRequest) -> Result<(), String> + Send + Sync>;

pub struct AgentApiState {
    token: String,
    discovery_path: Option<PathBuf>,
    webview_ready: AtomicBool,
    next_id: AtomicU64,
    pending: Mutex<HashMap<u64, SyncSender<AgentReply>>>,
    dispatch: DispatchFn,
}

impl AgentApiState {
    fn new(token: String, discovery_path: Option<PathBuf>, dispatch: DispatchFn) -> Self {
        Self {
            token,
            discovery_path,
            webview_ready: AtomicBool::new(false),
            next_id: AtomicU64::new(1),
            pending: Mutex::new(HashMap::new()),
            dispatch,
        }
    }

    pub fn set_ready(&self) {
        self.webview_ready.store(true, Ordering::Release);
    }

    pub fn is_ready(&self) -> bool {
        self.webview_ready.load(Ordering::Acquire)
    }

    pub fn complete(&self, id: u64, reply: AgentReply) {
        let tx = self.pending.lock().ok().and_then(|mut map| map.remove(&id));
        if let Some(tx) = tx {
            let _ = tx.send(reply);
        }
    }

    fn wait_until_ready(&self, timeout: Duration) -> bool {
        let deadline = Instant::now() + timeout;
        while !self.is_ready() {
            if Instant::now() >= deadline {
                return false;
            }
            thread::sleep(Duration::from_millis(50));
        }
        true
    }
}

#[tauri::command]
pub fn agent_api_ready(state: State<'_, Arc<AgentApiState>>) {
    state.set_ready();
}

#[tauri::command]
pub fn agent_api_reply(
    state: State<'_, Arc<AgentApiState>>,
    id: u64,
    ok: bool,
    result: Option<Value>,
    error: Option<String>,
) {
    state.complete(id, AgentReply { ok, result, error });
}

fn generate_token() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| format!("failed to generate agent API token: {e}"))?;
    let mut hex = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write as _;
        let _ = write!(hex, "{b:02x}");
    }
    Ok(hex)
}

fn ct_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if bb.is_empty() || ab.len() != bb.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn bind_listener() -> Result<TcpListener, String> {
    let preferred = std::env::var("JFORGE_AGENT_PORT")
        .ok()
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(DEFAULT_PORT);
    TcpListener::bind(("127.0.0.1", preferred))
        .or_else(|_| TcpListener::bind(("127.0.0.1", 0)))
        .map_err(|e| format!("failed to bind agent API on 127.0.0.1: {e}"))
}

fn write_discovery_file(path: &Path, info: &DiscoveryInfo) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("failed to create config dir {}: {e}", parent.display()))?;
    }
    let data = serde_json::to_vec_pretty(info)
        .map_err(|e| format!("failed to serialize discovery file: {e}"))?;
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut file = opts
        .open(path)
        .map_err(|e| format!("failed to open {}: {e}", path.display()))?;
    file.write_all(&data)
        .map_err(|e| format!("failed to write {}: {e}", path.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

pub fn start(app: &AppHandle) -> Result<Arc<AgentApiState>, String> {
    let listener = bind_listener()?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("failed to read agent API port: {e}"))?
        .port();
    let token = generate_token()?;

    let discovery_path = app
        .path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join(DISCOVERY_FILE));

    if let Some(ref path) = discovery_path {
        let info = DiscoveryInfo {
            port,
            token: token.clone(),
            pid: std::process::id(),
            version: 1,
        };
        if let Err(err) = write_discovery_file(path, &info) {
            eprintln!("[jForge] {err}");
        }
    }

    let handle = app.clone();
    let state = Arc::new(AgentApiState::new(
        token,
        discovery_path,
        Box::new(move |req| {
            handle
                .emit_to("main", "jforge:agent-request", req)
                .map_err(|e| format!("failed to dispatch agent request to webview: {e}"))
        }),
    ));

    spawn_server(listener, Arc::clone(&state));
    Ok(state)
}

pub fn cleanup(state: &AgentApiState) {
    let Some(ref path) = state.discovery_path else {
        return;
    };
    let Ok(bytes) = std::fs::read(path) else {
        return;
    };
    if let Ok(info) = serde_json::from_slice::<DiscoveryInfo>(&bytes) {
        if info.pid == std::process::id() {
            let _ = std::fs::remove_file(path);
        }
    }
}

fn spawn_server(listener: TcpListener, state: Arc<AgentApiState>) {
    thread::Builder::new()
        .name("jforge-agent-api".to_string())
        .spawn(move || {
            for stream in listener.incoming() {
                match stream {
                    Ok(stream) => {
                        let st = Arc::clone(&state);
                        thread::spawn(move || handle_connection(stream, st));
                    }
                    Err(err) => {
                        eprintln!("[jForge] agent API accept error: {err}");
                    }
                }
            }
        })
        .expect("failed to spawn jForge agent API thread");
}

struct ParsedHead {
    method: String,
    path: String,
    headers: HashMap<String, String>,
}

fn parse_request_head<R: BufRead>(reader: &mut R) -> Result<Option<ParsedHead>, (u16, String)> {
    let mut header_bytes = 0usize;
    let mut lines = Vec::new();
    loop {
        let mut line = String::new();
        let n = reader
            .read_line(&mut line)
            .map_err(|e| (400, format!("failed to read request: {e}")))?;
        if n == 0 {
            if lines.is_empty() {
                return Ok(None);
            }
            return Err((400, "unexpected end of headers".to_string()));
        }
        header_bytes += n;
        if header_bytes > MAX_HEADER_BYTES {
            return Err((431, "request headers too large".to_string()));
        }
        let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
        if trimmed.is_empty() {
            break;
        }
        lines.push(trimmed.to_string());
    }

    let first = lines.first().ok_or((400, "empty request".to_string()))?;
    let mut parts = first.split_whitespace();
    let method = parts
        .next()
        .ok_or((400, "missing HTTP method".to_string()))?
        .to_string();
    let raw_target = parts
        .next()
        .ok_or((400, "missing HTTP path".to_string()))?;
    let path = raw_target
        .split('?')
        .next()
        .unwrap_or(raw_target)
        .to_string();

    let mut headers = HashMap::new();
    for line in lines.iter().skip(1) {
        if let Some((k, v)) = line.split_once(':') {
            headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
    }

    Ok(Some(ParsedHead {
        method,
        path,
        headers,
    }))
}

fn read_body<R: Read>(reader: &mut R, headers: &HashMap<String, String>) -> Result<Vec<u8>, (u16, String)> {
    let len = match headers.get("content-length") {
        Some(raw) => raw
            .parse::<usize>()
            .map_err(|_| (400, "invalid Content-Length".to_string()))?,
        None => 0,
    };
    if len > MAX_BODY_BYTES {
        return Err((413, "request body too large".to_string()));
    }
    let mut buf = vec![0u8; len];
    if len > 0 {
        reader
            .read_exact(&mut buf)
            .map_err(|e| (400, format!("failed to read request body: {e}")))?;
    }
    Ok(buf)
}

fn write_json(stream: &mut TcpStream, code: u16, value: &Value) {
    let reason = match code {
        200 => "OK",
        400 => "Bad Request",
        401 => "Unauthorized",
        404 => "Not Found",
        413 => "Payload Too Large",
        431 => "Request Header Fields Too Large",
        500 => "Internal Server Error",
        503 => "Service Unavailable",
        504 => "Gateway Timeout",
        _ => "Error",
    };
    let body = serde_json::to_vec(value).unwrap_or_else(|_| b"{}".to_vec());
    // Intentionally omit CORS headers so arbitrary browser tabs cannot call the desktop API.
    let head = format!(
        "HTTP/1.1 {code} {reason}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(&body);
    let _ = stream.flush();
}

fn handle_connection(mut stream: TcpStream, state: Arc<AgentApiState>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(30)));

    let mut read_stream = match stream.try_clone() {
        Ok(s) => BufReader::new(s),
        Err(_) => return,
    };

    let head = match parse_request_head(&mut read_stream) {
        Ok(Some(h)) => h,
        Ok(None) => return,
        Err((code, msg)) => {
            write_json(&mut stream, code, &json!({ "ok": false, "error": msg }));
            return;
        }
    };

    let supplied_token = head
        .headers
        .get("x-jforge-token")
        .map(String::as_str)
        .unwrap_or("");
    let authed = ct_eq(supplied_token, &state.token);

    match (head.method.as_str(), head.path.as_str()) {
        ("GET", "/ping") => {
            write_json(
                &mut stream,
                200,
                &json!({
                    "ok": true,
                    "name": "jforge-desktop",
                    "version": 1,
                    "auth": authed,
                    "ready": state.is_ready(),
                }),
            );
        }
        ("POST", "/rpc") => {
            if !authed {
                write_json(
                    &mut stream,
                    401,
                    &json!({ "ok": false, "error": "wrong or missing X-JForge-Token" }),
                );
                return;
            }
            let body = match read_body(&mut read_stream, &head.headers) {
                Ok(b) => b,
                Err((code, msg)) => {
                    write_json(&mut stream, code, &json!({ "ok": false, "error": msg }));
                    return;
                }
            };
            let payload: RpcPayload = match serde_json::from_slice(&body) {
                Ok(p) => p,
                Err(err) => {
                    write_json(
                        &mut stream,
                        400,
                        &json!({ "ok": false, "error": format!("invalid JSON body: {err}") }),
                    );
                    return;
                }
            };
            if payload.method.trim().is_empty() {
                write_json(
                    &mut stream,
                    400,
                    &json!({ "ok": false, "error": "missing RPC method" }),
                );
                return;
            }
            if !state.wait_until_ready(READY_TIMEOUT) {
                write_json(
                    &mut stream,
                    503,
                    &json!({ "ok": false, "error": "jForge webview is not ready yet" }),
                );
                return;
            }

            let id = state.next_id.fetch_add(1, Ordering::Relaxed);
            let (tx, rx) = sync_channel(1);
            {
                let mut map = match state.pending.lock() {
                    Ok(m) => m,
                    Err(_) => {
                        write_json(
                            &mut stream,
                            500,
                            &json!({ "ok": false, "error": "agent API state lock poisoned" }),
                        );
                        return;
                    }
                };
                map.insert(id, tx);
            }

            let req = AgentRequest {
                id,
                method: payload.method,
                params: if payload.params.is_null() {
                    json!({})
                } else {
                    payload.params
                },
            };
            if let Err(err) = (state.dispatch)(req) {
                if let Ok(mut map) = state.pending.lock() {
                    map.remove(&id);
                }
                write_json(&mut stream, 500, &json!({ "ok": false, "error": err }));
                return;
            }

            match rx.recv_timeout(RPC_TIMEOUT) {
                Ok(reply) if reply.ok => {
                    write_json(
                        &mut stream,
                        200,
                        &json!({ "ok": true, "result": reply.result.unwrap_or(Value::Null) }),
                    );
                }
                Ok(reply) => {
                    write_json(
                        &mut stream,
                        200,
                        &json!({
                            "ok": false,
                            "error": reply.error.unwrap_or_else(|| "RPC call failed".to_string())
                        }),
                    );
                }
                Err(RecvTimeoutError::Timeout) => {
                    if let Ok(mut map) = state.pending.lock() {
                        map.remove(&id);
                    }
                    write_json(
                        &mut stream,
                        504,
                        &json!({ "ok": false, "error": "RPC request timed out" }),
                    );
                }
                Err(RecvTimeoutError::Disconnected) => {
                    if let Ok(mut map) = state.pending.lock() {
                        map.remove(&id);
                    }
                    write_json(
                        &mut stream,
                        500,
                        &json!({ "ok": false, "error": "RPC channel disconnected" }),
                    );
                }
            }
        }
        _ => {
            write_json(&mut stream, 404, &json!({ "ok": false, "error": "not found" }));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn send_raw(port: u16, req: &str) -> (u16, String, Value) {
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        s.write_all(req.as_bytes()).unwrap();
        s.flush().unwrap();
        let mut resp = String::new();
        s.read_to_string(&mut resp).unwrap();
        let (head, body) = resp.split_once("\r\n\r\n").unwrap();
        let code: u16 = head
            .lines()
            .next()
            .unwrap()
            .split_whitespace()
            .nth(1)
            .unwrap()
            .parse()
            .unwrap();
        let json: Value = serde_json::from_str(body).unwrap();
        (code, head.to_string(), json)
    }

    #[test]
    fn constant_time_token_comparison() {
        assert!(ct_eq("abc123", "abc123"));
        assert!(!ct_eq("abc123", "abc124"));
        assert!(!ct_eq("abc", "abcd"));
        assert!(!ct_eq("", ""));
    }

    #[test]
    fn parses_http_head_and_query_string() {
        let raw = "POST /rpc?foo=bar HTTP/1.1\r\nHost: 127.0.0.1\r\nX-JForge-Token: tok\r\nContent-Length: 2\r\n\r\n{}";
        let mut reader = BufReader::new(Cursor::new(raw.as_bytes()));
        let head = parse_request_head(&mut reader).unwrap().unwrap();
        assert_eq!(head.method, "POST");
        assert_eq!(head.path, "/rpc");
        assert_eq!(head.headers.get("x-jforge-token").map(String::as_str), Some("tok"));
        let body = read_body(&mut reader, &head.headers).unwrap();
        assert_eq!(body, b"{}");
    }

    #[test]
    fn ping_auth_and_rpc_roundtrip() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        let token = "secret-test-token".to_string();
        let state_slot: Arc<Mutex<Option<Arc<AgentApiState>>>> = Arc::new(Mutex::new(None));
        let slot_for_cb = Arc::clone(&state_slot);

        let state = Arc::new(AgentApiState::new(
            token.clone(),
            None,
            Box::new(move |req| {
                let st = slot_for_cb.lock().unwrap().as_ref().unwrap().clone();
                thread::spawn(move || {
                    st.complete(
                        req.id,
                        AgentReply {
                            ok: true,
                            result: Some(json!({ "echoMethod": req.method, "echoParams": req.params })),
                            error: None,
                        },
                    );
                });
                Ok(())
            }),
        ));
        *state_slot.lock().unwrap() = Some(Arc::clone(&state));
        state.set_ready();
        spawn_server(listener, Arc::clone(&state));

        let (code, head, body) = send_raw(
            port,
            "GET /ping HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n",
        );
        assert_eq!(code, 200);
        assert!(!head.to_ascii_lowercase().contains("access-control-allow-origin"));
        assert_eq!(body["name"], "jforge-desktop");
        assert_eq!(body["auth"], false);
        assert_eq!(body["ready"], true);

        let (code, _, body) = send_raw(
            port,
            &format!(
                "GET /ping HTTP/1.1\r\nHost: 127.0.0.1\r\nX-JForge-Token: {token}\r\nConnection: close\r\n\r\n"
            ),
        );
        assert_eq!(code, 200);
        assert_eq!(body["auth"], true);

        let payload = r#"{"method":"status","params":{"checkEditors":false}}"#;
        let (code, _, body) = send_raw(
            port,
            &format!(
                "POST /rpc HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{payload}",
                payload.len()
            ),
        );
        assert_eq!(code, 401);
        assert_eq!(body["ok"], false);

        let (code, _, body) = send_raw(
            port,
            &format!(
                "POST /rpc HTTP/1.1\r\nHost: 127.0.0.1\r\nX-JForge-Token: {token}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{payload}",
                payload.len()
            ),
        );
        assert_eq!(code, 200);
        assert_eq!(body["ok"], true);
        assert_eq!(body["result"]["echoMethod"], "status");
        assert_eq!(body["result"]["echoParams"]["checkEditors"], false);
    }
}
