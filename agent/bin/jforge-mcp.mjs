#!/usr/bin/env node
import readline from 'node:readline';
import { JForgeClient } from '../src/client.mjs';
import { TOOLS } from '../src/tools.mjs';

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--mode' && i + 1 < argv.length) {
      opts.mode = argv[++i];
    } else if (arg.startsWith('--mode=')) {
      opts.mode = arg.slice(7);
    } else if (arg === '--data-dir' && i + 1 < argv.length) {
      opts.dataDir = argv[++i];
    } else if (arg.startsWith('--data-dir=')) {
      opts.dataDir = arg.slice(11);
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    }
  }
  return opts;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  process.stderr.write(
    'Usage: jforge-mcp [--mode auto|desktop|headless] [--data-dir <dir>]\n' +
      'Runs the jForge Model Context Protocol server over stdio.\n'
  );
  process.exit(0);
}

const client = new JForgeClient({
  mode: args.mode,
  dataDir: args.dataDir,
});

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function sendResult(id, result) {
  send({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

let shutdownPromise = null;
async function shutdown(exitCode = 0) {
  if (!shutdownPromise) {
    shutdownPromise = (async () => {
      try {
        await client.close();
      } catch (err) {
        process.stderr.write(`[jforge-mcp] cleanup error: ${err?.message || err}\n`);
      }
    })();
  }
  await shutdownPromise;
  process.exit(exitCode);
}

process.on('SIGINT', () => void shutdown(0));
process.on('SIGTERM', () => void shutdown(0));

let chain = Promise.resolve();
let stdinClosed = false;

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  if (method === 'initialize') {
    const protocolVersion = typeof params?.protocolVersion === 'string' ? params.protocolVersion : '2025-03-26';
    sendResult(id, {
      protocolVersion,
      capabilities: {
        tools: {},
      },
      serverInfo: {
        name: 'jforge-mcp',
        version: '0.1.0',
      },
    });
    return;
  }

  if (method === 'notifications/initialized' || method === 'initialized' || method === 'notifications/cancelled') {
    return;
  }

  if (method === 'ping') {
    if (!isNotification) sendResult(id, {});
    return;
  }

  if (method === 'tools/list') {
    sendResult(id, { tools: TOOLS });
    return;
  }

  if (method === 'resources/list') {
    sendResult(id, { resources: [] });
    return;
  }

  if (method === 'prompts/list') {
    sendResult(id, { prompts: [] });
    return;
  }

  if (method === 'tools/call') {
    const name = params?.name;
    const toolArgs = params?.arguments || {};
    if (typeof name !== 'string' || !name) {
      sendError(id, -32602, 'tools/call requires a tool name');
      return;
    }
    try {
      const result = await client.callTool(name, toolArgs);
      if (name === 'jforge_render_preview' && result && typeof result.base64 === 'string') {
        const { base64, mimeType, ...meta } = result;
        sendResult(id, {
          content: [
            { type: 'image', data: base64, mimeType: mimeType || 'image/png' },
            { type: 'text', text: JSON.stringify(meta, null, 2) },
          ],
        });
      } else {
        sendResult(id, {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        });
      }
    } catch (err) {
      sendResult(id, {
        content: [{ type: 'text', text: String(err?.message || err) }],
        isError: true,
      });
    }
    return;
  }

  if (!isNotification) {
    sendError(id, -32601, `Method not found: ${method}`);
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch (err) {
    sendError(null, -32700, `Parse error: ${err?.message || err}`);
    return;
  }
  chain = chain
    .then(() => handleMessage(msg))
    .catch((err) => {
      process.stderr.write(`[jforge-mcp] unhandled error: ${err?.message || err}\n`);
      if (msg && msg.id !== undefined && msg.id !== null) {
        sendError(msg.id, -32603, String(err?.message || err));
      }
    });
});

rl.on('close', () => {
  stdinClosed = true;
  void chain.finally(() => {
    if (stdinClosed) void shutdown(0);
  });
});
