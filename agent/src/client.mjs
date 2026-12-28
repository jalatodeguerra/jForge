import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HeadlessSession } from './headless.mjs';
import { TOOL_TO_METHOD } from './tools.mjs';

const APP_IDENTIFIER = 'com.jalatodeguerra.jforge';

export function defaultConfigDir() {
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), APP_IDENTIFIER);
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', APP_IDENTIFIER);
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), APP_IDENTIFIER);
}

export function defaultDiscoveryPath() {
  return path.join(defaultConfigDir(), 'agent-api.json');
}

function resolveOutPath(outPath, fallbackName) {
  if (outPath.endsWith('/') || outPath.endsWith('\\')) {
    return path.resolve(path.join(outPath, fallbackName));
  }
  try {
    if (fs.statSync(outPath).isDirectory()) {
      return path.resolve(path.join(outPath, fallbackName));
    }
  } catch {
    // does not exist yet; treat as file path
  }
  return path.resolve(outPath);
}

function writeBase64File(outPath, fallbackName, base64) {
  const target = resolveOutPath(outPath, fallbackName);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.from(base64, 'base64'));
  return target;
}

export class JForgeClient {
  constructor(opts = {}) {
    this.mode = opts.mode || process.env.JFORGE_AGENT_MODE || 'auto';
    this.dataDir = opts.dataDir || process.env.JFORGE_DATA_DIR || '';
    this.distDir = opts.distDir || process.env.JFORGE_DIST || '';
    this.desktopUrl = opts.desktopUrl || process.env.JFORGE_AGENT_URL || '';
    this.desktopToken = opts.desktopToken || process.env.JFORGE_AGENT_TOKEN || '';
    this.discoveryFile = opts.discoveryFile || process.env.JFORGE_AGENT_DISCOVERY || defaultDiscoveryPath();
    this._headless = null;
  }

  async findDesktopConnection() {
    let url = this.desktopUrl ? this.desktopUrl.replace(/\/+$/, '') : '';
    let token = this.desktopToken || '';
    let port = null;

    if (url) {
      try {
        port = Number(new URL(url).port) || null;
      } catch {
        port = null;
      }
    } else if (fs.existsSync(this.discoveryFile)) {
      try {
        const raw = JSON.parse(fs.readFileSync(this.discoveryFile, 'utf8'));
        if (raw && raw.port && raw.token) {
          port = Number(raw.port);
          token = String(raw.token);
          url = `http://127.0.0.1:${port}`;
        }
      } catch {
        return null;
      }
    }

    if (!url || !token) return null;

    try {
      const r = await fetch(`${url}/ping`, {
        headers: { 'X-JForge-Token': token },
        signal: AbortSignal.timeout(1000),
      });
      if (!r.ok) return null;
      const j = await r.json();
      if (j?.ok && j?.name === 'jforge-desktop' && j?.auth) {
        return { reachable: true, url, port, token, ready: !!j.ready };
      }
      return null;
    } catch {
      return null;
    }
  }

  _getHeadless() {
    if (!this._headless) {
      this._headless = new HeadlessSession({
        distDir: this.distDir || undefined,
        dataDir: this.dataDir || undefined,
      });
    }
    return this._headless;
  }

  async _callDesktop(conn, method, params) {
    const r = await fetch(`${conn.url}/rpc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-JForge-Token': conn.token,
      },
      body: JSON.stringify({ method, params: params ?? {} }),
      signal: AbortSignal.timeout(130000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) {
      throw new Error(j.error || `jForge desktop API returned HTTP ${r.status}`);
    }
    return j.result;
  }

  async rpc(method, params = {}) {
    if (this.mode === 'headless') {
      return { backend: 'headless', desktop: null, result: await this._getHeadless().call(method, params) };
    }

    const desk = await this.findDesktopConnection();
    if (desk) {
      return { backend: 'desktop', desktop: desk, result: await this._callDesktop(desk, method, params) };
    }

    if (this.mode === 'desktop') {
      throw new Error(
        'jForge desktop app is not running (or its local agent API is unavailable). Start jForge desktop or switch mode to "auto" / "headless".'
      );
    }

    return { backend: 'headless', desktop: null, result: await this._getHeadless().call(method, params) };
  }

  async callTool(toolName, args = {}) {
    const method = TOOL_TO_METHOD[toolName];
    if (!method) throw new Error(`Unknown jForge tool: ${toolName}`);

    const params = { ...(args || {}) };
    const outPath = params.outPath;
    if (toolName === 'jforge_export' || toolName === 'jforge_render_preview') {
      delete params.outPath;
    }

    if (toolName === 'jforge_export' && !outPath) {
      throw new Error('jforge_export requires outPath');
    }

    // The app has no file system access from the page: read the kit here and send its bytes
    if (toolName === 'jforge_load_kit') {
      if (!params.path) throw new Error('jforge_load_kit requires path');
      const file = path.resolve(String(params.path));
      params.base64 = fs.readFileSync(file).toString('base64');
      params.name = params.name || path.basename(file);
      delete params.path;
    }

    const { backend, desktop, result } = await this.rpc(method, params);

    if (toolName === 'jforge_status') {
      const deskInfo = desktop || (this.mode === 'headless' ? await this.findDesktopConnection() : null);
      return {
        ...result,
        backend,
        desktop: {
          reachable: !!deskInfo,
          port: deskInfo?.port ?? null,
        },
      };
    }

    if (toolName === 'jforge_export') {
      // Older desktop builds can return an LOD archive for a GLB request.
      if (params.format === 'glb' && Buffer.from(result.base64.slice(0, 8), 'base64').toString('ascii', 0, 4) !== 'glTF') {
        throw new Error('The connected app did not return a GLB. Update jForge or set lodCount to 1. Use lod_bundle for a ZIP.');
      }
      const savedPath = writeBase64File(outPath, result.filename, result.base64);
      const { base64: _drop, ...meta } = result;
      return { ...meta, savedPath, backend };
    }

    if (toolName === 'jforge_render_preview' && outPath) {
      const savedPath = writeBase64File(outPath, 'jforge_preview.png', result.base64);
      return { ...result, savedPath, backend };
    }

    return result;
  }

  async close() {
    if (this._headless) {
      const h = this._headless;
      this._headless = null;
      await h.close();
    }
  }
}
