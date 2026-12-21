import { useSyncExternalStore } from 'react';
import { db } from './db';
import { onLocalWrite } from './repo';
import { SyncEngine, type Remote } from './sync';

export interface SyncStatus {
  online: boolean;
  syncing: boolean;
  /** Edits waiting to upload (not counting rejected ones). */
  pending: number;
  /** Edits the server rejected; they stay on this device. */
  failed: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

let state: SyncStatus = {
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  syncing: false,
  pending: 0,
  failed: 0,
  lastSyncedAt: null,
  lastError: null
};
const listeners = new Set<() => void>();

function set(patch: Partial<SyncStatus>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );
}

async function refreshCounts() {
  const all = await db.outbox.toArray();
  const failed = all.filter((e) => e.failed).length;
  const last = (await db.meta.get('last_synced_at'))?.value ?? null;
  set({ pending: all.length - failed, failed, lastSyncedAt: last });
}

/**
 * Runs sync when the app starts, when the device comes back online, shortly
 * after each local edit, every minute, and when the app goes to the
 * background. Only one sync runs at a time; a request during a run queues
 * one more run.
 */
export function startSyncScheduler(remote: Remote): () => void {
  const engine = new SyncEngine(remote);
  let running = false;
  let again = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  async function run() {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    if (!navigator.onLine) {
      await refreshCounts();
      return;
    }
    running = true;
    set({ syncing: true });
    try {
      const result = await engine.sync();
      set({ lastError: result.error ? result.error.message : null });
    } catch (e) {
      set({ lastError: e instanceof Error ? e.message : String(e) });
    } finally {
      running = false;
      set({ syncing: false });
      await refreshCounts();
      if (again) {
        again = false;
        void run();
      }
    }
  }

  const soon = () => {
    void refreshCounts();
    clearTimeout(debounce);
    debounce = setTimeout(run, 1500);
  };
  const online = () => {
    set({ online: true });
    void run();
  };
  const offline = () => set({ online: false });
  const hidden = () => {
    if (document.visibilityState === 'hidden') void run();
  };

  const unsubscribe = onLocalWrite(soon);
  window.addEventListener('online', online);
  window.addEventListener('offline', offline);
  document.addEventListener('visibilitychange', hidden);
  const timer = setInterval(run, 60_000);
  void run();

  return () => {
    stopped = true;
    unsubscribe();
    window.removeEventListener('online', online);
    window.removeEventListener('offline', offline);
    document.removeEventListener('visibilitychange', hidden);
    clearInterval(timer);
    clearTimeout(debounce);
  };
}

/** For screens that need the latest counts without waiting for a sync. */
export { refreshCounts as refreshSyncCounts };
