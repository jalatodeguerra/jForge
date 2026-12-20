@tool
extends Node
## Tiny local HTTP server that lets jForge send assets straight into this
## project, and optionally serves a configured local web build under /app/.
## Listens on 127.0.0.1 only, and every import needs the pairing token.
##
##   GET  /ping    -> {"ok":true, "name":"jforge-godot", "auth":bool}
##   POST /import  -> body is a zip; files under "jforge/" are written to res://jforge/
##   GET  /app/*   -> static files from web_root (only when configured)

signal imported(scene_path: String, files: PackedStringArray)

const MAX_BODY := 256 * 1024 * 1024
const MAX_WRITE_PER_FRAME := 512 * 1024
const WRITE_CHUNK_SIZE := 64 * 1024
const ALLOWED_EXT := ["glb", "tscn", "tres", "png", "jpg", "jpeg", "json"]
const WEB_MIME := {
	"html": "text/html; charset=utf-8",
	"js": "text/javascript; charset=utf-8",
	"mjs": "text/javascript; charset=utf-8",
	"css": "text/css; charset=utf-8",
	"json": "application/json; charset=utf-8",
	"svg": "image/svg+xml",
	"png": "image/png",
	"jpg": "image/jpeg",
	"jpeg": "image/jpeg",
	"webp": "image/webp",
	"ico": "image/x-icon",
	"wasm": "application/wasm",
	"woff2": "font/woff2",
	"woff": "font/woff",
	"ttf": "font/ttf",
	"txt": "text/plain; charset=utf-8",
	"glb": "model/gltf-binary",
}
const ROOT_DIR := "jforge/"
const SETTING_PORT := "jforge/port"
const SETTING_TOKEN := "jforge/token"
const DEFAULT_PORT := 47653

var port: int = DEFAULT_PORT
var token: String = ""
var web_root: String = ""
var listening := false
var last_error := ""

var _server := TCPServer.new()
var _clients: Array[Dictionary] = []


func start() -> void:
	var es := EditorInterface.get_editor_settings()
	if es.has_setting(SETTING_PORT):
		port = int(es.get_setting(SETTING_PORT))
	else:
		es.set_setting(SETTING_PORT, DEFAULT_PORT)
	if es.has_setting(SETTING_TOKEN) and str(es.get_setting(SETTING_TOKEN)) != "":
		token = str(es.get_setting(SETTING_TOKEN))
	else:
		regenerate_token()
	var err := _server.listen(port, "127.0.0.1")
	listening = err == OK
	last_error = "" if listening else "Could not listen on port %d (%s)" % [port, error_string(err)]
	set_process(listening)


func stop() -> void:
	for c in _clients:
		(c["peer"] as StreamPeerTCP).disconnect_from_host()
	_clients.clear()
	_server.stop()
	listening = false


func regenerate_token() -> void:
	var chars := "abcdefghijkmnpqrstuvwxyz23456789"
	var crypto := Crypto.new()
	var bytes := crypto.generate_random_bytes(12)
	var t := ""
	for b in bytes:
		t += chars[b % chars.length()]
	token = t
	EditorInterface.get_editor_settings().set_setting(SETTING_TOKEN, token)


func _process(_dt: float) -> void:
	while _server.is_connection_available():
		var peer := _server.take_connection()
		_clients.append({
			"peer": peer,
			"buf": PackedByteArray(),
			"out": PackedByteArray(),
			"out_pos": 0,
			"writing": false,
			"t": Time.get_ticks_msec(),
		})
	for i in range(_clients.size() - 1, -1, -1):
		var c := _clients[i]
		var peer: StreamPeerTCP = c["peer"]
		peer.poll()
		var st := peer.get_status()
		if st == StreamPeerTCP.STATUS_ERROR or st == StreamPeerTCP.STATUS_NONE:
			_clients.remove_at(i)
			continue
		if bool(c["writing"]):
			if _flush_client(c):
				peer.disconnect_from_host()
				_clients.remove_at(i)
			elif Time.get_ticks_msec() - int(c["t"]) > 60000:
				peer.disconnect_from_host()
				_clients.remove_at(i)
			continue
		var n := peer.get_available_bytes()
		if n > 0:
			var r := peer.get_data(n)
			if r[0] == OK:
				var b: PackedByteArray = c["buf"]
				b.append_array(r[1])
				c["buf"] = b
		if _try_handle(c):
			if _flush_client(c):
				peer.disconnect_from_host()
				_clients.remove_at(i)
		elif Time.get_ticks_msec() - int(c["t"]) > 60000:
			peer.disconnect_from_host()
			_clients.remove_at(i)


# Returns true once the request has been answered and queued for writing.
func _try_handle(c: Dictionary) -> bool:
	var buf: PackedByteArray = c["buf"]
	var head_end := _find_header_end(buf)
	if head_end < 0:
		return false
	var head := buf.slice(0, head_end).get_string_from_utf8()
	var lines := head.split("\r\n")
	var req := lines[0].split(" ")
	if req.size() < 2:
		_respond(c, 400, {"ok": false, "error": "bad request"})
		return true
	var method := req[0]
	var path := req[1].split("?")[0]
	var headers := {}
	for i in range(1, lines.size()):
		var kv := lines[i].split(":", true, 1)
		if kv.size() == 2:
			headers[kv[0].strip_edges().to_lower()] = kv[1].strip_edges()
	var length := int(headers.get("content-length", "0"))
	if length > MAX_BODY:
		_respond(c, 413, {"ok": false, "error": "too large"})
		return true
	if buf.size() - (head_end + 4) < length:
		return false
	var body := buf.slice(head_end + 4, head_end + 4 + length)

	if method == "OPTIONS":
		_respond(c, 204, null)
	elif method == "GET" and path == "/ping":
		_respond(c, 200, {"ok": true, "name": "jforge-godot", "version": 1, "auth": headers.get("x-jforge-token", "") == token})
	elif method == "POST" and path == "/import":
		if headers.get("x-jforge-token", "") != token:
			_respond(c, 401, {"ok": false, "error": "wrong or missing pairing token"})
		else:
			var res := _import_zip(body)
			_respond(c, 200 if res.get("ok", false) else 400, res)
	elif (method == "GET" or method == "HEAD") and web_root != "" and (path == "/app" or path.begins_with("/app/")):
		_serve_web_file(c, path, method == "HEAD")
	else:
		_respond(c, 404, {"ok": false, "error": "not found"})
	return true


func _find_header_end(buf: PackedByteArray) -> int:
	for i in range(0, buf.size() - 3):
		if buf[i] == 13 and buf[i + 1] == 10 and buf[i + 2] == 13 and buf[i + 3] == 10:
			return i
	return -1


func _queue_response(c: Dictionary, header: String, body: PackedByteArray) -> void:
	var out := header.to_utf8_buffer()
	if body.size() > 0:
		out.append_array(body)
	c["out"] = out
	c["out_pos"] = 0
	c["writing"] = true
	c["t"] = Time.get_ticks_msec()


# Writes up to MAX_WRITE_PER_FRAME bytes without blocking; returns true when done or errored.
func _flush_client(c: Dictionary) -> bool:
	var peer: StreamPeerTCP = c["peer"]
	var out: PackedByteArray = c["out"]
	var pos := int(c["out_pos"])
	var written_now := 0
	while pos < out.size() and written_now < MAX_WRITE_PER_FRAME:
		var end := mini(pos + WRITE_CHUNK_SIZE, out.size())
		var r := peer.put_partial_data(out.slice(pos, end))
		if r[0] != OK:
			return true
		var sent := int(r[1])
		if sent <= 0:
			break
		pos += sent
		written_now += sent
	c["out_pos"] = pos
	if written_now > 0:
		c["t"] = Time.get_ticks_msec()
	return pos >= out.size()


func _respond(c: Dictionary, code: int, data: Variant) -> void:
	var body := PackedByteArray()
	if data != null:
		body = JSON.stringify(data).to_utf8_buffer()
	var status := {200: "OK", 204: "No Content", 302: "Found", 400: "Bad Request", 401: "Unauthorized", 404: "Not Found", 413: "Payload Too Large"}
	var h := "HTTP/1.1 %d %s\r\n" % [code, status.get(code, "OK")]
	h += "Access-Control-Allow-Origin: *\r\n"
	h += "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
	h += "Access-Control-Allow-Headers: Content-Type, X-JForge-Token\r\n"
	h += "Access-Control-Allow-Private-Network: true\r\n"
	h += "Access-Control-Max-Age: 600\r\n"
	h += "Content-Type: application/json\r\n"
	h += "Content-Length: %d\r\nConnection: close\r\n\r\n" % body.size()
	_queue_response(c, h, body)


func _serve_web_file(c: Dictionary, path: String, head_only: bool) -> void:
	if path == "/app":
		var redir := "HTTP/1.1 302 Found\r\nLocation: /app/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
		_queue_response(c, redir, PackedByteArray())
		return
	var raw_rel := path.substr(5)
	if raw_rel.to_lower().contains("%00"):
		_respond(c, 404, {"ok": false, "error": "not found"})
		return
	var rel := raw_rel.uri_decode()
	if rel == "":
		rel = "index.html"
	if not _clean_web_path(rel):
		_respond(c, 404, {"ok": false, "error": "not found"})
		return
	var full_path := web_root.path_join(rel)
	if not FileAccess.file_exists(full_path):
		_respond(c, 404, {"ok": false, "error": "not found"})
		return
	var f := FileAccess.open(full_path, FileAccess.READ)
	if f == null:
		_respond(c, 404, {"ok": false, "error": "not found"})
		return
	var body := f.get_buffer(f.get_length())
	f.close()
	var ext := rel.get_extension().to_lower()
	var h := "HTTP/1.1 200 OK\r\n"
	h += "Content-Type: %s\r\n" % WEB_MIME[ext]
	h += "Content-Length: %d\r\n" % body.size()
	h += "Cache-Control: no-cache\r\n"
	h += "Connection: close\r\n\r\n"
	_queue_response(c, h, PackedByteArray() if head_only else body)


func _clean_web_path(p: String) -> bool:
	if p == "" or p.begins_with("/") or p.ends_with("/") or p.contains("\\") or p.contains(":"):
		return false
	for seg in p.split("/"):
		if seg == "" or seg == "." or seg == "..":
			return false
	return WEB_MIME.has(p.get_extension().to_lower())


func _import_zip(data: PackedByteArray) -> Dictionary:
	var tmp := "user://jforge_incoming.zip"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return {"ok": false, "error": "cannot write temp file"}
	f.store_buffer(data)
	f.close()
	var zip := ZIPReader.new()
	if zip.open(tmp) != OK:
		return {"ok": false, "error": "not a valid zip"}
	var written := PackedStringArray()
	var scene := ""
	for name in zip.get_files():
		var rel := _clean_path(name)
		if rel == "":
			continue
		var abs_path := "res://" + rel
		DirAccess.make_dir_recursive_absolute(abs_path.get_base_dir())
		var out := FileAccess.open(abs_path, FileAccess.WRITE)
		if out == null:
			continue
		out.store_buffer(zip.read_file(name))
		out.close()
		written.append(abs_path)
		if abs_path.ends_with(".tscn") and scene == "":
			scene = abs_path
	zip.close()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(tmp))
	if written.is_empty():
		return {"ok": false, "error": "zip had no importable files under jforge/"}
	imported.emit(scene, written)
	return {"ok": true, "scene": scene, "files": Array(written)}


# Only plain relative paths under jforge/ with a known extension are accepted.
func _clean_path(p: String) -> String:
	p = p.replace("\\", "/")
	if p.ends_with("/") or p.begins_with("/") or p.contains("..") or p.contains(":"):
		return ""
	if not p.begins_with(ROOT_DIR):
		return ""
	if not ALLOWED_EXT.has(p.get_extension().to_lower()):
		return ""
	return p
