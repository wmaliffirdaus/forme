import { FunctionsHttpError } from '@supabase/supabase-js';
import { db } from './db';
import { supabase } from './supabase';
import { SYNC_ORDER } from '../domain/types';
import { localDate } from './dates';

/** Everything this account has on this device, as one JSON document. */
export async function buildExport(): Promise<{ filename: string; json: string }> {
  const data: Record<string, unknown[]> = {};
  for (const t of SYNC_ORDER) data[t] = await db.table(t).toArray();
  const pending = await db.outbox.count();
  const doc = {
    app: 'FORME',
    exported_at: new Date().toISOString(),
    note: pending ? `${pending} change(s) on this device had not synced yet; they are included here.` : 'All changes were synced.',
    data
  };
  return { filename: `forme-export-${localDate()}.json`, json: JSON.stringify(doc, null, 2) };
}

export function downloadText(filename: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type DeleteResult = { ok: true } | { ok: false; message: string };

/** Asks the server to delete this account. The caller clears the device after. */
export async function deleteAccountOnServer(): Promise<DeleteResult> {
  if (!supabase) return { ok: false, message: 'The app is not connected to a server.' };
  if (!navigator.onLine) return { ok: false, message: 'You are offline. Connect to the internet to delete your account.' };
  const { error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
  if (!error) return { ok: true };
  if (error instanceof FunctionsHttpError) {
    const status = (error.context as Response | undefined)?.status;
    if (status === 404) return { ok: false, message: 'Account deletion is not set up on the server yet. Nothing was deleted.' };
    if (status === 401) return { ok: false, message: 'Your sign-in has expired. Sign in again, then try once more.' };
  }
  return { ok: false, message: 'Could not delete the account. Nothing was deleted. Please try again.' };
}
