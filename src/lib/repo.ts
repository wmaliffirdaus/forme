import Dexie from 'dexie';
import { db, outboxKey, type FormeDB } from './db';
import { newId, nowIso } from './ids';
import type { RowByTable, TableName } from '../domain/types';

type Listener = () => void;
const writeListeners = new Set<Listener>();

/**
 * Tells listeners about a write. Runs outside any open transaction: a
 * listener that reads other tables must not join (and break) the writer's
 * transaction.
 */
function notify() {
  Dexie.ignoreTransaction(() => writeListeners.forEach((fn) => fn()));
}

/** The sync scheduler subscribes here to upload soon after a local write. */
export function onLocalWrite(fn: Listener): () => void {
  writeListeners.add(fn);
  return () => writeListeners.delete(fn);
}

/**
 * Saves rows on the device and queues them for upload, in one transaction:
 * a row is never saved without being queued, or queued without being saved.
 */
export async function saveRows<T extends TableName>(
  table: T,
  rows: RowByTable[T][],
  database: FormeDB = db
): Promise<RowByTable[T][]> {
  if (!rows.length) return rows;
  const ts = nowIso();
  const stamped = rows.map((r) => ({ ...r, updated_at: ts }));
  const store = database.table(table);
  await database.transaction('rw', store, database.outbox, async () => {
    await store.bulkPut(stamped);
    await database.outbox.bulkPut(
      stamped.map((r) => ({
        key: outboxKey(table, r.id),
        table,
        row_id: r.id,
        payload: { ...r } as Record<string, unknown>,
        queued_at: ts,
        rev: newId()
      }))
    );
  });
  notify();
  return stamped;
}

/** Several tables in one transaction (e.g. a whole new programme). */
export async function saveBatch(
  batch: { [K in TableName]?: RowByTable[K][] },
  database: FormeDB = db
): Promise<void> {
  const tables = Object.keys(batch) as TableName[];
  await database.transaction('rw', [...tables.map((t) => database.table(t)), database.outbox], async () => {
    for (const t of tables) {
      // Nested call joins this transaction.
      await saveRows(t, batch[t] as never[], database);
    }
  });
}

/** Soft delete: the row stays with deleted_at set, so the deletion syncs. */
export async function softDelete<T extends TableName>(
  table: T,
  ids: string[],
  database: FormeDB = db
): Promise<void> {
  const store = database.table(table);
  const rows = (await store.bulkGet(ids)).filter(Boolean) as RowByTable[T][];
  const ts = nowIso();
  await saveRows(table, rows.map((r) => ({ ...r, deleted_at: ts })), database);
}
