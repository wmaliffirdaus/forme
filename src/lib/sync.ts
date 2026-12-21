import { db as defaultDb, outboxKey, type FormeDB, type OutboxEntry } from './db';
import { nowIso } from './ids';
import { SYNC_ORDER, type TableName } from '../domain/types';

// ---------------------------------------------------------------------------
// The server, as the sync engine sees it. Production uses Supabase
// (see supabaseRemote below); tests pass a fake.
// ---------------------------------------------------------------------------
export interface RemoteError {
  message: string;
  code?: string;
}

export interface Remote {
  upsert(table: TableName, rows: Record<string, unknown>[]): Promise<{ error: RemoteError | null }>;
  pull(table: TableName, since: string, limit: number): Promise<{ data: Record<string, unknown>[] | null; error: RemoteError | null }>;
}

/**
 * Errors a retry cannot fix: constraint violations (23xxx), RLS refusals
 * (42501) and malformed data (22xxx). Anything else (network, timeouts,
 * 5xx) is retried on the next sync.
 */
export function isPermanent(e: RemoteError): boolean {
  const c = e.code ?? '';
  return c.startsWith('23') || c.startsWith('22') || c === '42501' || c.startsWith('PGRST1');
}

const BATCH = 200;
const PULL_PAGE = 500;
const EPOCH = '1970-01-01T00:00:00.000Z';
/**
 * Each pull starts a little before the saved cursor, so a row committed late
 * by a slow transaction (with an earlier synced_at) is still picked up.
 * Re-downloaded rows are harmless: the merge keeps the newer version.
 */
const OVERLAP_MS = 5 * 60_000;
const NUMERIC_FIELDS = ['weight_kg', 'kg', 'height_cm', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'servings'];

function toUpload(entry: OutboxEntry): Record<string, unknown> {
  // synced_at belongs to the server; it sets it on every write.
  const { synced_at: _ignored, ...rest } = entry.payload as Record<string, unknown> & { synced_at?: unknown };
  return rest;
}

function fromServer(row: Record<string, unknown>): Record<string, unknown> {
  const out = { ...row };
  for (const f of NUMERIC_FIELDS) {
    if (out[f] !== null && out[f] !== undefined) out[f] = Number(out[f]);
  }
  return out;
}

export interface SyncResult {
  uploaded: number;
  downloaded: number;
  failedRows: number;
  error: RemoteError | null;
}

export class SyncEngine {
  constructor(
    private readonly remote: Remote,
    private readonly database: FormeDB = defaultDb
  ) {}

  /** Uploads queued edits, parents before children. Stops at the first retryable error. */
  async flush(): Promise<Omit<SyncResult, 'downloaded'>> {
    let uploaded = 0;
    let failedRows = 0;
    for (const table of SYNC_ORDER) {
      const entries = (await this.database.outbox.where('table').equals(table).toArray()).filter((e) => !e.failed);
      for (let i = 0; i < entries.length; i += BATCH) {
        const chunk = entries.slice(i, i + BATCH);
        const { error } = await this.remote.upsert(table, chunk.map(toUpload));
        if (!error) {
          uploaded += await this.clear(chunk);
          continue;
        }
        if (!isPermanent(error)) return { uploaded, failedRows, error };
        // One bad row must not block the rest: retry row by row and set the
        // rejected ones aside.
        for (const entry of chunk) {
          const single = await this.remote.upsert(table, [toUpload(entry)]);
          if (!single.error) {
            uploaded += await this.clear([entry]);
          } else if (isPermanent(single.error)) {
            failedRows += 1;
            await this.database.outbox.update(entry.key, {
              failed: { code: single.error.code ?? '', message: single.error.message, at: nowIso() }
            });
          } else {
            return { uploaded, failedRows, error: single.error };
          }
        }
      }
    }
    return { uploaded, failedRows, error: null };
  }

  /** Removes uploaded entries unless a newer edit replaced them meanwhile. */
  private async clear(entries: OutboxEntry[]): Promise<number> {
    let n = 0;
    await this.database.transaction('rw', this.database.outbox, async () => {
      for (const e of entries) {
        const current = await this.database.outbox.get(e.key);
        if (current && current.rev === e.rev) {
          await this.database.outbox.delete(e.key);
          n += 1;
        }
      }
    });
    return n;
  }

  /**
   * Downloads rows changed on the server since the last pull. A row with a
   * pending local edit is skipped (the local edit uploads and wins); otherwise
   * the newer updated_at wins.
   */
  async pull(): Promise<{ downloaded: number; error: RemoteError | null }> {
    let downloaded = 0;
    for (const table of SYNC_ORDER) {
      const cursorKey = `cursor:${table}`;
      const saved = (await this.database.meta.get(cursorKey))?.value ?? EPOCH;
      let cursor = saved === EPOCH ? EPOCH : new Date(Date.parse(saved) - OVERLAP_MS).toISOString();
      for (;;) {
        const { data, error } = await this.remote.pull(table, cursor, PULL_PAGE);
        if (error) return { downloaded, error };
        const rows = (data ?? []).map(fromServer);
        const store = this.database.table(table);
        await this.database.transaction('rw', store, this.database.outbox, async () => {
          for (const row of rows) {
            const id = String(row.id);
            if (await this.database.outbox.get(outboxKey(table, id))) continue;
            const local = (await store.get(id)) as { updated_at?: string } | undefined;
            if (!local || String(row.updated_at) >= String(local.updated_at ?? '')) {
              await store.put(row);
              downloaded += 1;
            }
          }
        });
        const last = rows[rows.length - 1];
        if (last) {
          cursor = String(last.synced_at);
          await this.database.meta.put({ key: cursorKey, value: cursor });
        }
        if (rows.length < PULL_PAGE) break;
      }
    }
    return { downloaded, error: null };
  }

  async sync(): Promise<SyncResult> {
    const up = await this.flush();
    if (up.error) return { ...up, downloaded: 0 };
    const down = await this.pull();
    if (!down.error) await this.database.meta.put({ key: 'last_synced_at', value: nowIso() });
    return { ...up, downloaded: down.downloaded, error: down.error };
  }
}
