export class CliError extends Error {
  constructor(exit, code, message, details = {}) {
    super(message);
    this.exit = exit;
    this.code = code;
    this.details = details;
  }
}

export function invalid(field, message, details) {
  throw new CliError(2, 'INVALID_INPUT', message, { field, ...details });
}

export function failure(err) {
  if (err instanceof CliError) return err;
  const message = String(err?.message || err).split('\n    at ')[0].split('\n\nUsage:')[0].slice(0, 1000);
  if (/Chromium|jForge desktop app is not running|dist directory|DevTools|headless mode|WebSocket is not defined/i.test(message))
    return new CliError(3, 'RUNTIME_UNAVAILABLE', message, { suggestion: 'Run jforge-cli doctor --json' });
  if (/^(Error: )?(Unknown |Invalid |Use: |.* requires |.*not found:)/i.test(message))
    return new CliError(2, 'INVALID_INPUT', message);
  return new CliError(5, 'EXECUTION_FAILED', message);
}

export function diagnostic(error) {
  const err = failure(error);
  return { code: err.code, message: err.message, ...err.details };
}

// Legacy RPC responses may include desktop connection details and binary payloads.
export function encode(result, includeGraph = false) {
  return JSON.stringify(result, (key, value) => {
    if (/^(token|authorization|base64|password|secret|desktopToken|apiKey)$/i.test(key)) return;
    if (!includeGraph && (key === 'geoGraph' || key === 'graph')) return;
    if (typeof value === 'string' && value.startsWith('data:') && value.includes(';base64,')) return;
    return value;
  });
}
