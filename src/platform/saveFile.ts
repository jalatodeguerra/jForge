/**
 * Saving files from the app. In the browser this is a normal download; in the
 * Tauri desktop app (where <a download> is not reliable in every webview) it
 * opens a native Save dialog and writes the file with the fs plugin.
 */

export const isDesktop = (): boolean =>
  typeof window !== 'undefined' && !!(window as any).__TAURI_INTERNALS__;

function browserDownload(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function extFilter(name: string) {
  const m = /\.([A-Za-z0-9]+)$/.exec(name);
  if (!m) return undefined;
  const ext = m[1].toLowerCase();
  const label: Record<string, string> = { glb: 'glTF binary', zip: 'Zip archive', png: 'PNG image', json: 'JSON' };
  return [{ name: label[ext] || ext.toUpperCase(), extensions: [ext] }];
}

/** Last folder the user saved into during this session, so repeated exports land together. */
let lastDir = '';

async function desktopSave(blob: Blob, name: string): Promise<boolean> {
  const [{ save }, { writeFile }] = await Promise.all([
    import('@tauri-apps/plugin-dialog'),
    import('@tauri-apps/plugin-fs'),
  ]);
  const sep = lastDir.includes('\\') ? '\\' : '/';
  const path = await save({ defaultPath: lastDir ? lastDir + sep + name : name, filters: extFilter(name) });
  if (!path) return false; // cancelled
  await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
  const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  if (cut > 0) lastDir = path.slice(0, cut);
  return true;
}

/** Desktop saves run one after another, so an export that writes two files shows two dialogs in turn. */
let queue: Promise<unknown> = Promise.resolve();

/** Saves a blob as a file. Resolves false if the user cancelled the desktop Save dialog. */
export function saveBlob(blob: Blob, name: string): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (!isDesktop()) {
    browserDownload(blob, name);
    return Promise.resolve(true);
  }
  const run = queue.then(async () => {
    try {
      return await desktopSave(blob, name);
    } catch (err) {
      console.error('[jForge] desktop save failed, falling back to download', err);
      browserDownload(blob, name);
      return true;
    }
  });
  queue = run.catch(() => undefined);
  return run;
}
