import { describe, expect, it, vi } from 'vitest';
import { createHandler } from '../supabase/functions/delete-account/handler';

const USER = '11111111-1111-1111-1111-111111111111';
function setup(allowedOrigins: string[] = []) {
  const deleteUser = vi.fn(async () => ({ error: null as string | null }));
  const verify = vi.fn(async (t: string) => (t === 'good-token' ? USER : null));
  return { deleteUser, verify, handle: createHandler({ verify, deleteUser, allowedOrigins }) };
}
const req = (init: { method?: string; token?: string; body?: unknown; origin?: string }) =>
  new Request('https://x.supabase.co/functions/v1/delete-account', {
    method: init.method ?? 'POST',
    headers: {
      ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
      ...(init.origin ? { origin: init.origin } : {}),
      'content-type': 'application/json'
    },
    body: init.method === 'GET' || init.method === 'OPTIONS' ? undefined : JSON.stringify(init.body ?? { confirm: 'DELETE' })
  });

describe('delete-account function', () => {
  it('deletes the user named by the verified token', async () => {
    const { handle, deleteUser } = setup();
    const res = await handle(req({ token: 'good-token' }));
    expect(res.status).toBe(200);
    expect(deleteUser).toHaveBeenCalledWith(USER);
  });

  it('ignores any user id in the body', async () => {
    const { handle, deleteUser } = setup();
    await handle(req({ token: 'good-token', body: { confirm: 'DELETE', user_id: 'someone-else' } }));
    expect(deleteUser).toHaveBeenCalledWith(USER);
  });

  it('refuses a missing or invalid token', async () => {
    const { handle, deleteUser } = setup();
    expect((await handle(req({}))).status).toBe(401);
    expect((await handle(req({ token: 'forged' }))).status).toBe(401);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('requires the typed confirmation', async () => {
    const { handle, deleteUser } = setup();
    expect((await handle(req({ token: 'good-token', body: { confirm: 'yes' } }))).status).toBe(400);
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('only accepts POST, and answers CORS preflight', async () => {
    const { handle } = setup();
    expect((await handle(req({ method: 'GET', token: 'good-token' }))).status).toBe(405);
    const pre = await handle(req({ method: 'OPTIONS' }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-methods')).toBe('POST, OPTIONS');
  });

  it('refuses other origins when an allowlist is set', async () => {
    const { handle, deleteUser } = setup(['https://forme.example.com']);
    expect((await handle(req({ token: 'good-token', origin: 'https://evil.example' }))).status).toBe(403);
    expect(deleteUser).not.toHaveBeenCalled();
    const ok = await handle(req({ token: 'good-token', origin: 'https://forme.example.com' }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://forme.example.com');
  });

  it('hides internal errors from the caller', async () => {
    const { handle, deleteUser } = setup();
    deleteUser.mockResolvedValueOnce({ error: 'pg: relation auth.users lock timeout' });
    const res = await handle(req({ token: 'good-token' }));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('auth.users');
  });
});
