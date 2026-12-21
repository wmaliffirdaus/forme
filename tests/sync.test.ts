import { describe, expect, it, beforeEach } from 'vitest';
import { FormeDB } from '../src/lib/db';
import { onLocalWrite, saveBatch, saveRows, softDelete } from '../src/lib/repo';
import { SyncEngine, type Remote, type RemoteError } from '../src/lib/sync';
import type { TableName, WorkoutSession, SessionSet } from '../src/domain/types';

const USER = '11111111-1111-1111-1111-111111111111';
const BENCH = '7566f035-c6c9-42df-859e-cd9350f6042a';

/** An in-memory server with the same upsert/pull semantics as Supabase. */
class FakeRemote implements Remote {
  tables = new Map<TableName, Map<string, Record<string, unknown>>>();
  calls: { table: TableName; ids: string[] }[] = [];
  failNext: RemoteError | null = null;
  rejectIds = new Set<string>();
  private clock = Date.parse('2026-12-21T10:00:00Z');
  beforeUpsert?: () => Promise<void>;

  table(t: TableName) {
    if (!this.tables.has(t)) this.tables.set(t, new Map());
    return this.tables.get(t)!;
  }

  async upsert(table: TableName, rows: Record<string, unknown>[]) {
    this.calls.push({ table, ids: rows.map((r) => String(r.id)) });
    if (this.beforeUpsert) await this.beforeUpsert();
    if (this.failNext) {
      const e = this.failNext;
      this.failNext = null;
      return { error: e };
    }
    if (rows.some((r) => this.rejectIds.has(String(r.id)))) {
      return { error: { code: '23514', message: 'check constraint violated' } };
    }
    for (const r of rows) {
      this.clock += 1;
      this.table(table).set(String(r.id), { ...r, synced_at: new Date(this.clock).toISOString() });
    }
    return { error: null };
  }

  async pull(table: TableName, since: string, limit: number) {
    const rows = [...this.table(table).values()]
      .filter((r) => String(r.synced_at) > since)
      .sort((a, b) => String(a.synced_at).localeCompare(String(b.synced_at)))
      .slice(0, limit);
    return { data: rows, error: null };
  }
}

function session(id: string, extra: Partial<WorkoutSession> = {}): WorkoutSession {
  const ts = '2026-12-21T09:00:00.000Z';
  return {
    id, user_id: USER, created_at: ts, updated_at: ts, deleted_at: null, program_id: null,
    program_workout_id: null, name: 'Upper Body A', status: 'in_progress', started_at: ts,
    ended_at: null, duration_seconds: null, notes: null, ...extra
  };
}

function set(id: string, sessionId: string, n: number, extra: Partial<SessionSet> = {}): SessionSet {
  const ts = '2026-12-21T09:05:00.000Z';
  return {
    id, user_id: USER, created_at: ts, updated_at: ts, deleted_at: null, session_id: sessionId,
    exercise_id: BENCH, exercise_position: 0, set_number: n, weight_kg: 40, reps: 8, completed_at: ts, ...extra
  };
}

let db: FormeDB;
let remote: FakeRemote;
let engine: SyncEngine;

beforeEach(async () => {
  db = new FormeDB(`test-${crypto.randomUUID()}`);
  await db.open();
  remote = new FakeRemote();
  engine = new SyncEngine(remote, db);
});

describe('saving locally', () => {
  it('stores the row and queues it for upload in one step', async () => {
    await saveRows('workout_sessions', [session('s1')], db);
    expect(await db.workout_sessions.get('s1')).toBeTruthy();
    expect(await db.outbox.count()).toBe(1);
  });

  it('tells listeners about writes outside the writer\'s transaction', async () => {
    let read: unknown = 'not called';
    const done = new Promise<void>((resolve) => {
      const off = onLocalWrite(() => {
        // Reads a table the batch transaction does not cover.
        db.meta.get('x').then((v) => { read = v; off(); resolve(); }, (e) => { read = e; off(); resolve(); });
      });
    });
    await saveBatch({ workout_sessions: [session('s1')] }, db);
    await done;
    expect(read).toBeUndefined();
  });

  it('keeps only the latest edit of a row in the queue', async () => {
    await saveRows('session_sets', [set('x1', 's1', 1, { reps: 8 })], db);
    await saveRows('session_sets', [set('x1', 's1', 1, { reps: 10 })], db);
    const entries = await db.outbox.toArray();
    expect(entries).toHaveLength(1);
    expect(entries[0]!.payload.reps).toBe(10);
  });
});

describe('uploading', () => {
  it('uploads parents before children and empties the queue', async () => {
    await saveRows('session_sets', [set('x1', 's1', 1)], db);
    await saveRows('workout_sessions', [session('s1')], db);
    const result = await engine.flush();
    expect(result.error).toBeNull();
    expect(remote.calls.map((c) => c.table)).toEqual(['workout_sessions', 'session_sets']);
    expect(await db.outbox.count()).toBe(0);
  });

  it('never sends the server-owned synced_at column', async () => {
    await saveRows('workout_sessions', [{ ...session('s1'), synced_at: 'x' } as WorkoutSession], db);
    let sent: Record<string, unknown> | undefined;
    remote.upsert = async (_t, rows) => { sent = rows[0]; return { error: null }; };
    await engine.flush();
    expect(sent).toBeDefined();
    expect('synced_at' in sent!).toBe(false);
  });

  it('keeps an edit made while the upload was in flight', async () => {
    await saveRows('session_sets', [set('x1', 's1', 1, { reps: 8 })], db);
    remote.beforeUpsert = async () => {
      remote.beforeUpsert = undefined;
      await saveRows('session_sets', [set('x1', 's1', 1, { reps: 9 })], db);
    };
    await engine.flush();
    // The server got reps 8; the queue still holds the newer 9.
    expect(remote.table('session_sets').get('x1')!.reps).toBe(8);
    const pending = await db.outbox.toArray();
    expect(pending.map((p) => p.payload.reps)).toEqual([9]);
    await engine.flush();
    expect(remote.table('session_sets').get('x1')!.reps).toBe(9);
    expect(await db.outbox.count()).toBe(0);
  });

  it('keeps everything queued when the network fails, and retries later', async () => {
    await saveRows('workout_sessions', [session('s1')], db);
    remote.failNext = { message: 'TypeError: Failed to fetch' };
    const first = await engine.flush();
    expect(first.error?.message).toMatch(/fetch/);
    expect(await db.outbox.count()).toBe(1);
    const second = await engine.flush();
    expect(second.error).toBeNull();
    expect(await db.outbox.count()).toBe(0);
  });

  it('sets aside a row the server rejects without blocking the others', async () => {
    await saveRows('workout_sessions', [session('s1')], db);
    await saveRows('session_sets', [set('good', 's1', 1), set('bad', 's1', 2)], db);
    remote.rejectIds.add('bad');
    const result = await engine.flush();
    expect(result.error).toBeNull();
    expect(result.failedRows).toBe(1);
    expect(remote.table('session_sets').has('good')).toBe(true);
    const left = await db.outbox.toArray();
    expect(left.map((e) => e.row_id)).toEqual(['bad']);
    expect(left[0]!.failed?.code).toBe('23514');
  });

  it('uploads the same rows twice without creating duplicates', async () => {
    await saveRows('workout_sessions', [session('s1')], db);
    await engine.flush();
    await saveRows('workout_sessions', [session('s1', { status: 'completed' })], db);
    await engine.flush();
    expect(remote.table('workout_sessions').size).toBe(1);
    expect(remote.table('workout_sessions').get('s1')!.status).toBe('completed');
  });

  it('syncs deletions as soft deletes', async () => {
    await saveRows('workout_sessions', [session('s1')], db);
    await softDelete('workout_sessions', ['s1'], db);
    await engine.flush();
    expect(remote.table('workout_sessions').get('s1')!.deleted_at).toBeTruthy();
  });
});

describe('downloading', () => {
  it('brings down rows from another device', async () => {
    await remote.upsert('workout_sessions', [{ ...session('remote1') }]);
    const result = await engine.pull();
    expect(result.downloaded).toBe(1);
    expect(await db.workout_sessions.get('remote1')).toBeTruthy();
  });

  it('never overwrites a local edit that has not uploaded yet', async () => {
    await remote.upsert('workout_sessions', [{ ...session('s1', { name: 'Server', updated_at: '2026-12-21T12:00:00Z' }) }]);
    await saveRows('workout_sessions', [session('s1', { name: 'Local' })], db);
    await engine.pull();
    expect((await db.workout_sessions.get('s1'))!.name).toBe('Local');
  });

  it('keeps the newer version when both changed', async () => {
    await db.workout_sessions.put(session('s1', { name: 'Old', updated_at: '2026-12-21T09:00:00Z' }));
    await remote.upsert('workout_sessions', [{ ...session('s1', { name: 'New', updated_at: '2026-12-21T11:00:00Z' }) }]);
    await engine.pull();
    expect((await db.workout_sessions.get('s1'))!.name).toBe('New');

    await db.workout_sessions.put(session('s2', { name: 'Newer local', updated_at: '2026-12-21T13:00:00Z' }));
    await remote.upsert('workout_sessions', [{ ...session('s2', { name: 'Older server', updated_at: '2026-12-21T10:00:00Z' }) }]);
    await engine.pull();
    expect((await db.workout_sessions.get('s2'))!.name).toBe('Newer local');
  });

  it('pages through large downloads without missing rows', async () => {
    const many = Array.from({ length: 1203 }, (_, i) => set(`x${i}`, 's1', 1 + (i % 20)));
    await remote.upsert('session_sets', many as unknown as Record<string, unknown>[]);
    await engine.pull();
    expect(await db.session_sets.count()).toBe(1203);
  });

  it('turns numeric strings from the server into numbers', async () => {
    await remote.upsert('session_sets', [{ ...set('x1', 's1', 1), weight_kg: '42.50' }]);
    await engine.pull();
    expect((await db.session_sets.get('x1'))!.weight_kg).toBe(42.5);
  });
});
