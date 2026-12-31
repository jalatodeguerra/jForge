/* Undo / redo history for the asset being edited. Snapshots the generator params after each burst of edits. */

export interface HistoryEntry {
  label: string;
  snap: string;
  t: number;
}

interface HistoryApi {
  snap: () => Record<string, any>;
  apply: (snap: Record<string, any>) => void;
  labelOf: (key: string) => string;
  notify: () => void;
}

const MAX = 100;
const DEBOUNCE = 400;
let api: HistoryApi | null = null;
let entries: HistoryEntry[] = [];
let idx = -1;
let timer: ReturnType<typeof setTimeout> | 0 = 0;

export const initHistory = (a: HistoryApi) => {
  api = a;
};

const take = () => JSON.stringify(api!.snap());

function describe(prev: string, next: string): string {
  const a = JSON.parse(prev);
  const b = JSON.parse(next);
  const keys = Object.keys(b).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  if (!keys.length) return 'Edit';
  const first = api!.labelOf(keys[0]);
  return keys.length > 1 ? `${first} +${keys.length - 1}` : first;
}

/** Starts a fresh history from the current state (asset opened, created or switched). */
export function historyReset(label = 'Opened') {
  if (!api) return;
  clearTimeout(timer as any);
  timer = 0;
  entries = [{ label, snap: take(), t: Date.now() }];
  idx = 0;
  api.notify();
}

function commit(label?: string) {
  if (!api || !entries.length) return;
  const s = take();
  const cur = entries[idx];
  if (cur && cur.snap === s) return;
  entries = entries.slice(0, idx + 1);
  entries.push({ label: label || describe(cur.snap, s), snap: s, t: Date.now() });
  if (entries.length > MAX) entries.shift();
  idx = entries.length - 1;
  api.notify();
}

/** Called after each edit; waits for a pause so a slider drag makes one entry. */
export function historyRecord() {
  if (!api) return;
  if (!entries.length) return historyReset();
  clearTimeout(timer as any);
  timer = setTimeout(() => {
    timer = 0;
    commit();
  }, DEBOUNCE);
}

/** Records any pending edit right now. */
export function historyFlush() {
  if (timer) {
    clearTimeout(timer as any);
    timer = 0;
    commit();
  }
}

export function historyJump(i: number) {
  if (!api) return false;
  historyFlush();
  if (i < 0 || i >= entries.length || i === idx) return false;
  idx = i;
  api.apply(JSON.parse(entries[i].snap));
  api.notify();
  return true;
}
export const undo = () => historyJump(idx - 1);
export const redo = () => historyJump(idx + 1);

export function getHistory() {
  return {
    entries,
    index: idx,
    pending: !!timer,
    canUndo: idx > 0 || !!timer,
    canRedo: idx < entries.length - 1,
  };
}

/** One suspended undo stack per workspace. Never apply history to a changed document. */
export function resumeHistory(saved: ReturnType<typeof getHistory>) {
  if (!api || saved.entries[saved.index]?.snap !== take()) return;
  clearTimeout(timer as any);
  timer = 0;
  entries = saved.entries;
  idx = saved.index;
  api.notify();
}
