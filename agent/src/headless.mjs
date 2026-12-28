import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIST_DIR = path.resolve(__dirname, '..', '..', 'dist');
const PERSISTENT_PORT = 47658;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.glb': 'model/gltf-binary',
};

const activeSessions = new Set();
let hooksInstalled = false;

function installExitHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;
  process.on('exit', () => {
    for (const s of activeSessions) {
      s.forceKillSync();
    }
  });
}

function existsFile(p) {
  try {
    return !!p && fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function scanPlaywrightRoot(root) {
  if (!root || !fs.existsSync(root)) return null;
  let entries;
  try {
    entries = fs.readdirSync(root).sort().reverse();
  } catch {
    return null;
  }
  const relCandidates = [
    'chrome-linux64/chrome',
    'chrome-linux/chrome',
    'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
    'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-win64/chrome.exe',
    'chrome-win/chrome.exe',
    'chrome-headless-shell-linux64/chrome-headless-shell',
  ];
  for (const prefix of ['chromium-', 'chromium_headless_shell-']) {
    for (const entry of entries) {
      if (!entry.startsWith(prefix)) continue;
      for (const rel of relCandidates) {
        const full = path.join(root, entry, rel);
        if (existsFile(full)) return full;
      }
    }
  }
  return null;
}

function findInPath(names) {
  const sep = process.platform === 'win32' ? ';' : ':';
  const dirs = (process.env.PATH || '').split(sep).filter(Boolean);
  for (const dir of dirs) {
    for (const name of names) {
      const full = path.join(dir, name);
      if (existsFile(full)) return full;
    }
  }
  return null;
}

export function findChromeExecutable() {
  if (process.env.JFORGE_CHROME) {
    if (existsFile(process.env.JFORGE_CHROME)) return process.env.JFORGE_CHROME;
    throw new Error(`JFORGE_CHROME does not point to an executable file: ${process.env.JFORGE_CHROME}`);
  }

  const pwRoots = ['/opt/ms-playwright', path.join(os.homedir(), '.cache', 'ms-playwright')];
  if (process.platform === 'darwin') {
    pwRoots.push(path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'));
  }
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    pwRoots.push(path.join(process.env.LOCALAPPDATA, 'ms-playwright'));
  }
  for (const root of pwRoots) {
    const hit = scanPlaywrightRoot(root);
    if (hit) return hit;
  }

  const osCandidates =
    process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
          '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        ]
      : process.platform === 'win32'
        ? [
            process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
            process.env['ProgramFiles(x86)'] &&
              path.join(process.env['ProgramFiles(x86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
            process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
            process.env['ProgramFiles(x86)'] &&
              path.join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
          ].filter(Boolean)
        : [
            '/opt/google/chrome/chrome',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/usr/bin/google-chrome',
            '/usr/bin/google-chrome-stable',
          ];

  for (const candidate of osCandidates) {
    if (existsFile(candidate)) return candidate;
  }

  const names =
    process.platform === 'win32'
      ? ['chrome.exe', 'msedge.exe']
      : ['chromium', 'chromium-browser', 'google-chrome', 'chrome'];
  return findInPath(names);
}

function startStaticServer(distDir, preferredPort) {
  const root = path.resolve(distDir);
  if (!fs.existsSync(path.join(root, 'index.html'))) {
    throw new Error(`jForge web build not found at ${root}. Run "npm run build" or set JFORGE_DIST.`);
  }

  const server = http.createServer((req, res) => {
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      res.end('Method Not Allowed');
      return;
    }
    const rawPath = (req.url || '/').split('?')[0];
    if (rawPath.toLowerCase().includes('%00')) {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }
    let decoded;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }
    if (decoded === '/' || decoded === '') decoded = '/index.html';
    const rel = decoded.replace(/^\/+/, '');
    const full = path.resolve(root, rel);
    if (full !== root && !full.startsWith(root + path.sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Content-Length': st.size,
        'Cache-Control': 'no-cache',
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(full).pipe(res);
    });
  });

  const listen = (port) =>
    new Promise((resolve, reject) => {
      const onErr = (err) => {
        server.off('listening', onOk);
        reject(err);
      };
      const onOk = () => {
        server.off('error', onErr);
        const addr = server.address();
        resolve({ server, url: `http://127.0.0.1:${addr.port}/`, port: addr.port });
      };
      server.once('error', onErr);
      server.once('listening', onOk);
      server.listen(port, '127.0.0.1');
    });

  return listen(preferredPort).catch((err) => {
    if (preferredPort !== 0 && err.code === 'EADDRINUSE') {
      return listen(0);
    }
    throw err;
  });
}

function waitForDevToolsUrl(proc, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for headless Chromium DevTools URL. Output:\n${stderr.slice(-1000)}`));
    }, timeoutMs);

    const onData = (chunk) => {
      stderr += chunk.toString('utf8');
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        cleanup();
        resolve(m[1]);
      }
    };
    const onExit = (code, signal) => {
      cleanup();
      reject(new Error(`Headless Chromium exited early (code=${code}, signal=${signal}). Output:\n${stderr.slice(-1000)}`));
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const cleanup = () => {
      clearTimeout(timer);
      proc.stderr?.off('data', onData);
      proc.off('exit', onExit);
      proc.off('error', onError);
    };

    proc.stderr?.on('data', onData);
    proc.once('exit', onExit);
    proc.once('error', onError);
  });
}

async function waitForPageTarget(debugHttpUrl, pageUrl, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${debugHttpUrl}/json/list`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) {
        const list = await r.json();
        const match =
          list.find((t) => t.type === 'page' && t.url && t.url.startsWith(pageUrl) && t.webSocketDebuggerUrl) ||
          list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (match) return match;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Timed out waiting for headless Chromium page target.');
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const onOpen = () => {
        cleanup();
        resolve();
      };
      const onErr = (err) => {
        cleanup();
        reject(new Error(`CDP WebSocket error: ${err?.message || err}`));
      };
      const cleanup = () => {
        this.ws.removeEventListener('open', onOpen);
        this.ws.removeEventListener('error', onErr);
      };
      this.ws.addEventListener('open', onOpen);
      this.ws.addEventListener('error', onErr);
    });

    this.ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (!msg.id) return;
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else entry.resolve(msg.result);
    });

    this.ws.addEventListener('close', () => {
      for (const [, entry] of this.pending) {
        entry.reject(new Error('CDP WebSocket closed'));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}, timeoutMs = 120000) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('CDP WebSocket is not open'));
        return;
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new Error(`CDP command timed out: ${method}`));
        }
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, timeoutMs = 120000) {
    const res = await this.send(
      'Runtime.evaluate',
      {
        expression,
        awaitPromise: true,
        returnByValue: true,
      },
      timeoutMs
    );
    if (res?.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Evaluation failed';
      throw new Error(desc);
    }
    return res?.result?.value;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
  }
}

export class HeadlessSession {
  constructor(opts = {}) {
    this.distDir = opts.distDir || process.env.JFORGE_DIST || DEFAULT_DIST_DIR;
    this.dataDir = opts.dataDir || '';
    this.server = null;
    this.serverUrl = '';
    this.proc = null;
    this.cdp = null;
    this.tempDir = '';
    this.closed = false;
    this._startPromise = null;
  }

  async start() {
    if (this._startPromise) return this._startPromise;
    this._startPromise = this._startInternal().catch(async (err) => {
      await this.close();
      throw err;
    });
    return this._startPromise;
  }

  async _startInternal() {
    const chrome = findChromeExecutable();
    if (!chrome) {
      throw new Error(
        'No Chromium/Chrome executable found for headless mode. Install Chrome/Chromium or set JFORGE_CHROME.'
      );
    }

    const persistent = !!this.dataDir;
    const srv = await startStaticServer(this.distDir, persistent ? PERSISTENT_PORT : 0);
    this.server = srv.server;
    // IndexedDB belongs to the origin, including its port. Keep the original URL
    // even when a concurrent session needs a different loopback listener.
    this.serverUrl = persistent ? `http://127.0.0.1:${PERSISTENT_PORT}/` : srv.url;

    const userDataDir = persistent
      ? path.resolve(this.dataDir)
      : (this.tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jforge-headless-')));
    if (persistent) fs.mkdirSync(userDataDir, { recursive: true });

    const args = [
      '--headless=new',
      '--disable-gpu-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--window-size=1280,800',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
    ];
    if (process.platform === 'linux') {
      args.push('--no-sandbox', '--disable-dev-shm-usage');
    }
    if (persistent && srv.port !== PERSISTENT_PORT) {
      args.push(`--host-resolver-rules=MAP 127.0.0.1:${PERSISTENT_PORT} 127.0.0.1:${srv.port}`);
    }
    args.push(this.serverUrl);

    this.proc = spawn(chrome, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    installExitHooks();
    activeSessions.add(this);

    const wsUrl = await waitForDevToolsUrl(this.proc);
    const parsed = new URL(wsUrl);
    const debugHttpUrl = `http://127.0.0.1:${parsed.port}`;
    const target = await waitForPageTarget(debugHttpUrl, this.serverUrl);

    this.cdp = new CdpClient(target.webSocketDebuggerUrl);
    await this.cdp.connect();
    await this.cdp.send('Runtime.enable');

    const deadline = Date.now() + 30000;
    let readyErr = new Error('Timed out waiting for the jForge agent API.');
    while (Date.now() < deadline) {
      try {
        const ok = await this.cdp.evaluate(
          `Promise.resolve().then(async () => {
            if (!window.__jforgeAgent) return false;
            await window.__jforgeAgent.ready;
            return true;
          })`,
          5000
        );
        if (ok) {
          readyErr = null;
          break;
        }
      } catch (err) {
        readyErr = err;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    if (readyErr) throw readyErr;
  }

  async call(method, params = {}) {
    await this.start();
    const expr = `(async () => {
      if (!window.__jforgeAgent) throw new Error('jForge agent API is not loaded');
      await window.__jforgeAgent.ready;
      return await window.__jforgeAgent.call(${JSON.stringify(method)}, ${JSON.stringify(params ?? {})});
    })()`;
    return this.cdp.evaluate(expr, 120000);
  }

  forceKillSync() {
    if (this.proc && this.proc.exitCode === null) {
      try {
        this.proc.kill('SIGKILL');
      } catch {
        // ignore
      }
    }
    if (this.tempDir) {
      try {
        fs.rmSync(this.tempDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
      this.tempDir = '';
    }
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    activeSessions.delete(this);

    if (this.cdp) {
      this.cdp.close();
      this.cdp = null;
    }

    if (this.proc) {
      const p = this.proc;
      this.proc = null;
      if (p.exitCode === null) {
        await new Promise((resolve) => {
          const t = setTimeout(() => {
            try {
              p.kill('SIGKILL');
            } catch {
              // ignore
            }
            resolve();
          }, 2500);
          p.once('exit', () => {
            clearTimeout(t);
            resolve();
          });
          try {
            p.kill('SIGTERM');
          } catch {
            clearTimeout(t);
            resolve();
          }
        });
      }
    }

    if (this.server) {
      const s = this.server;
      this.server = null;
      await new Promise((resolve) => s.close(() => resolve()));
    }

    if (this.tempDir) {
      try {
        fs.rmSync(this.tempDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
      this.tempDir = '';
    }
  }
}
