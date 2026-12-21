import { db } from './db';
import { newId, nowIso } from './ids';
import { saveRows, softDelete } from './repo';
import type { JournalEntry, RecoveryCheckin } from '../domain/types';

/**
 * The daily check-in's id is derived from the user and the day, so two
 * devices that both record today offline write the same row (and the
 * server's one-per-day rule is never broken by a second id).
 */
export function dailyCheckinId(userId: string, day: string): Promise<string> {
  return derivedId(`forme:daily-checkin:${userId}:${day}`);
}

/** A stable UUID from a name (SHA-256, version-5 style), the same on every device. */
export async function derivedId(name: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name))).slice(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50; // version 5 style (name-based)
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // RFC 4122 variant
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export type CheckinFields = Pick<RecoveryCheckin, 'energy' | 'soreness' | 'mood' | 'sleep_minutes' | 'water_glasses' | 'note'>;

export async function saveDailyCheckin(userId: string, day: string, fields: CheckinFields): Promise<RecoveryCheckin> {
  const id = await dailyCheckinId(userId, day);
  const existing = await db.recovery_checkins.get(id);
  const ts = nowIso();
  const row: RecoveryCheckin = {
    id, user_id: userId, created_at: existing?.created_at ?? ts, updated_at: ts, deleted_at: null,
    day, kind: 'daily', session_id: null,
    ...fields,
    note: fields.note?.trim() ? fields.note.trim().slice(0, 1000) : null
  };
  const [saved] = await saveRows('recovery_checkins', [row]);
  return saved!;
}

export async function saveJournalEntry(
  userId: string,
  entry: Pick<JournalEntry, 'entry_date' | 'body' | 'energy' | 'tags' | 'session_id'> & { id?: string }
): Promise<JournalEntry> {
  const existing = entry.id ? await db.journal_entries.get(entry.id) : undefined;
  const ts = nowIso();
  const row: JournalEntry = {
    id: entry.id ?? newId(), user_id: userId, created_at: existing?.created_at ?? ts, updated_at: ts, deleted_at: null,
    entry_date: entry.entry_date, body: entry.body.trim().slice(0, 5000), energy: entry.energy,
    tags: [...new Set(entry.tags)].slice(0, 10), session_id: entry.session_id
  };
  const [saved] = await saveRows('journal_entries', [row]);
  return saved!;
}

export async function deleteJournalEntry(id: string): Promise<void> {
  await softDelete('journal_entries', [id]);
}
