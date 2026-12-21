// Supabase Edge Function: AI food scanner (photo -> estimated foods and nutrients).
// Deploy: npx supabase@3.7.0 functions deploy scan-food
//
// Secrets (Supabase dashboard -> Edge Functions -> Secrets), never in this repo or the app:
//   ANTHROPIC_API_KEY   from platform.claude.com -> API keys
//   SCAN_DAILY_LIMIT    optional, scans per user per 24 hours (default 20)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase at runtime.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import Anthropic from 'npm:@anthropic-ai/sdk@1.23.0';
import { createHandler } from './handler.ts';
import { MODEL, SCHEMA, SYSTEM, userText } from './prompt.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false }
});
const apiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const claude = apiKey ? new Anthropic({ apiKey, maxRetries: 2, timeout: 60_000 }) : null;
const allowedOrigins = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const dailyLimit = Math.max(1, Number(Deno.env.get('SCAN_DAILY_LIMIT') ?? '20') || 20);

Deno.serve(
  createHandler({
    allowedOrigins,
    dailyLimit,
    async verify(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async countRecent(userId) {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { count, error } = await admin.from('food_scans').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since);
      if (error) throw new Error(error.message);
      return count ?? 0;
    },
    async record(userId) {
      // Keep only what the limit needs: drop this user's rows older than 2 days.
      await admin.from('food_scans').delete().eq('user_id', userId).lt('created_at', new Date(Date.now() - 48 * 3600 * 1000).toISOString());
      const { data, error } = await admin.from('food_scans').insert({ user_id: userId }).select('id').single();
      if (error) throw new Error(error.message);
      return (data as { id: number }).id;
    },
    async release(id) {
      await admin.from('food_scans').delete().eq('id', id);
    },
    async analyse({ data, mediaType, hint }) {
      if (!claude) return { kind: 'error', message: 'ANTHROPIC_API_KEY is not set' };
      try {
        const res = await claude.beta.messages.create({
          model: MODEL,
          max_tokens: 6000,
          betas: ['server-side-fallback-2026-07-01'],
          // If a safety classifier declines, the API retries on Anthropic's recommended fallback model.
          fallbacks: 'default',
          output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA as unknown as Record<string, unknown> } },
          system: SYSTEM,
          messages: [{
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: mediaType, data } },
              { type: 'text', text: userText(hint) }
            ]
          }]
        });
        console.log(`scan-food usage model=${res.model} in=${res.usage.input_tokens} out=${res.usage.output_tokens} stop=${res.stop_reason}`);
        if (res.stop_reason === 'refusal') return { kind: 'refused' };
        if (res.stop_reason === 'max_tokens') return { kind: 'error', message: 'max_tokens reached' };
        const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
        return { kind: 'ok', raw: JSON.parse(text) };
      } catch (e) {
        if (e instanceof Anthropic.APIError) return { kind: 'error', message: `Claude API ${e.status ?? ''} ${e.name}` };
        return { kind: 'error', message: e instanceof Error ? e.message : String(e) };
      }
    },
    log: (m) => console.error(m)
  })
);
