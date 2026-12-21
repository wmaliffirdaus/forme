import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Remote } from './sync';

// Only the publishable key belongs in the app. It is safe in a browser
// because Row Level Security decides what each signed-in user can reach.
// Never put the secret / service_role key in a VITE_ variable.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, key!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
    })
  : null;

export const googleEnabled = import.meta.env.VITE_ENABLE_GOOGLE === 'true';

/** The sync engine's view of Supabase. */
export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async upsert(table, rows) {
      // Client-made UUIDs + upsert on id: a retried upload updates the same
      // row instead of creating a duplicate.
      const { error } = await client.from(table).upsert(rows, { onConflict: 'id' });
      return { error: error ? { message: error.message, code: error.code } : null };
    },
    async pull(table, since, limit) {
      const { data, error } = await client
        .from(table)
        .select('*')
        .gt('synced_at', since)
        .order('synced_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(limit);
      return { data: data as Record<string, unknown>[] | null, error: error ? { message: error.message, code: error.code } : null };
    }
  };
}
