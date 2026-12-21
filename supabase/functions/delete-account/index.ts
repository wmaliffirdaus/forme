// Supabase Edge Function: lets a signed-in user delete their own account.
// Deploy: npx supabase@3.7.0 functions deploy delete-account
// The secret key used here is provided by Supabase to the function at
// runtime. It is never in this repository or in the app.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { createHandler } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
// Optional: comma-separated list of app origins, e.g. https://forme.example.com
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

Deno.serve(
  createHandler({
    allowedOrigins,
    async verify(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async deleteUser(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      return { error: error ? error.message : null };
    },
    log: (m) => console.error(m)
  })
);
