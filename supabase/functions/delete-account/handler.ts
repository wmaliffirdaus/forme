// Pure request handler for account deletion, kept free of Deno APIs so the
// rules can be unit-tested in Node. index.ts wires it to Supabase.
//
// Security rules:
// - The user is taken from the verified access token, never from the body.
// - Only POST with a confirmation body is accepted.
// - Errors are generic; details stay in the function logs.

export interface DeleteDeps {
  /** Verifies the access token with Supabase Auth and returns its user id. */
  verify(token: string): Promise<string | null>;
  /** Deletes the auth user. Every FORME table cascades from auth.users. */
  deleteUser(userId: string): Promise<{ error: string | null }>;
  /** Origins allowed to call the function. Empty means any origin. */
  allowedOrigins: string[];
  log?(message: string): void;
}

const CONFIRM = 'DELETE';

export function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> {
  const allow = allowed.length === 0 ? '*' : origin && allowed.includes(origin) ? origin : allowed[0]!;
  return {
    'access-control-allow-origin': allow,
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin'
  };
}

export function createHandler(deps: DeleteDeps) {
  return async function handle(req: Request): Promise<Response> {
    const origin = req.headers.get('origin');
    const headers = { ...corsHeaders(origin, deps.allowedOrigins), 'content-type': 'application/json' };
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' });
    if (deps.allowedOrigins.length && origin && !deps.allowedOrigins.includes(origin)) return reply(403, { error: 'Origin not allowed' });

    const auth = req.headers.get('authorization') ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return reply(401, { error: 'Sign in again to delete your account.' });

    let body: unknown = null;
    try {
      body = await req.json();
    } catch {
      body = null;
    }
    if (!body || typeof body !== 'object' || (body as { confirm?: unknown }).confirm !== CONFIRM) {
      return reply(400, { error: 'Confirmation missing.' });
    }

    const userId = await deps.verify(token).catch(() => null);
    if (!userId) return reply(401, { error: 'Sign in again to delete your account.' });

    const { error } = await deps.deleteUser(userId);
    if (error) {
      deps.log?.(`delete-account failed for a user: ${error}`);
      return reply(500, { error: 'Could not delete the account. Please try again.' });
    }
    return reply(200, { deleted: true });
  };
}
