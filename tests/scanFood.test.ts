import { describe, expect, it, vi } from 'vitest';
import { createHandler, sanitiseScan, type AnalyseOutcome } from '../supabase/functions/scan-food/handler';
import { SCHEMA } from '../supabase/functions/scan-food/prompt';

const USER = '11111111-1111-1111-1111-111111111111';
const IMG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const good = {
  recognised: true, confidence: 'medium', meal_name: 'Nasi lemak',
  items: [{ name: 'Nasi lemak', ingredients: ['coconut rice', 'sambal', 'egg'], portion: '1 plate', grams: 350, confidence: 'medium',
    kcal: { low: 550, mid: 650, high: 800 }, protein_g: { low: 15, mid: 20, high: 25 }, carbs_g: { low: 70, mid: 85, high: 100 }, fat_g: { low: 22, mid: 30, high: 40 } }],
  balance: 'Mostly carbohydrate and fat.', suggestion: 'Add a side of vegetables.', guesses: [], note: 'Sambal oil varies.'
};

function setup(o: { used?: number; outcome?: AnalyseOutcome; origins?: string[] } = {}) {
  const deps = {
    verify: vi.fn(async (t: string) => (t === 'good' ? USER : null)),
    countRecent: vi.fn(async () => o.used ?? 0),
    record: vi.fn(async () => 7),
    release: vi.fn(async () => undefined),
    analyse: vi.fn(async (): Promise<AnalyseOutcome> => o.outcome ?? { kind: 'ok', raw: good }),
    allowedOrigins: o.origins ?? [],
    dailyLimit: 20
  };
  return { deps, handle: createHandler(deps) };
}
const req = (body: unknown, token: string | null = 'good', extra: Record<string, string> = {}) =>
  new Request('https://x.supabase.co/functions/v1/scan-food', {
    method: 'POST',
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json', ...extra },
    body: JSON.stringify(body)
  });

describe('scan-food function', () => {
  it('returns a checked result and the scans left', async () => {
    const { handle, deps } = setup({ used: 3 });
    const res = await handle(req({ image: IMG, mediaType: 'image/png' }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.result.items[0].name).toBe('Nasi lemak');
    expect(json.remaining).toBe(16);
    expect(deps.countRecent).toHaveBeenCalledWith(USER);
  });

  it('requires a valid sign-in before spending a scan', async () => {
    const { handle, deps } = setup();
    expect((await handle(req({ image: IMG, mediaType: 'image/png' }, null))).status).toBe(401);
    expect((await handle(req({ image: IMG, mediaType: 'image/png' }, 'bad'))).status).toBe(401);
    expect(deps.analyse).not.toHaveBeenCalled();
  });

  it('rejects missing, oddly typed or non-base64 images', async () => {
    const { handle, deps } = setup();
    expect((await handle(req({ mediaType: 'image/png' }))).status).toBe(400);
    expect((await handle(req({ image: IMG, mediaType: 'image/gif' }))).status).toBe(400);
    expect((await handle(req({ image: '<script>', mediaType: 'image/png' }))).status).toBe(400);
    expect(deps.analyse).not.toHaveBeenCalled();
  });

  it('rejects oversized photos', async () => {
    const { handle } = setup();
    const res = await handle(req({ image: 'A'.repeat(2_700_000), mediaType: 'image/jpeg' }));
    expect(res.status).toBe(413);
  });

  it('stops at the daily limit without calling the model', async () => {
    const { handle, deps } = setup({ used: 20 });
    const res = await handle(req({ image: IMG, mediaType: 'image/png' }));
    expect(res.status).toBe(429);
    expect(deps.record).not.toHaveBeenCalled();
    expect(deps.analyse).not.toHaveBeenCalled();
  });

  it('gives the scan back when the model call fails', async () => {
    const { handle, deps } = setup({ outcome: { kind: 'error', message: 'boom' } });
    const res = await handle(req({ image: IMG, mediaType: 'image/png' }));
    expect(res.status).toBe(502);
    expect(deps.release).toHaveBeenCalledWith(7);
    expect(JSON.stringify(await res.json())).not.toContain('boom');
  });

  it('turns a refusal into "not recognised" so the person can add food themselves', async () => {
    const { handle } = setup({ outcome: { kind: 'refused' } });
    const json = await (await handle(req({ image: IMG, mediaType: 'image/png' }))).json();
    expect(json.result.recognised).toBe(false);
    expect(json.result.items).toEqual([]);
  });

  it('blocks other origins when origins are set', async () => {
    const { handle } = setup({ origins: ['https://forme.app'] });
    const res = await handle(req({ image: IMG, mediaType: 'image/png' }, 'good', { origin: 'https://evil.example' }));
    expect(res.status).toBe(403);
  });
});

describe('sanitiseScan', () => {
  it('clamps numbers, orders ranges and trims text', () => {
    const r = sanitiseScan({ ...good, items: [{ ...good.items[0], name: 'x'.repeat(300), kcal: { low: 900, mid: -5, high: 1e9 } }] });
    expect(r.items[0]!.name.length).toBe(80);
    expect(r.items[0]!.kcal).toEqual({ low: 0, mid: 900, high: 5000 });
  });

  it('shortens long text at a word, never mid-word', () => {
    const long = 'A nicely balanced plate with good protein from the chicken, plenty of rice for energy, fresh ulam for vegetables, and moderate fat from the coconut gravy and crackers. '.repeat(3);
    const r = sanitiseScan({ ...good, balance: long });
    expect(r.balance.length).toBeLessThanOrEqual(320);
    expect(r.balance.endsWith('…')).toBe(true);
    expect(r.balance).not.toMatch(/\s\S{1,2}…$/);
    expect(sanitiseScan({ ...good, balance: 'Short and kind.' }).balance).toBe('Short and kind.');
  });

  it('treats junk as not recognised', () => {
    expect(sanitiseScan('nope').recognised).toBe(false);
    expect(sanitiseScan({ recognised: true, items: [] }).recognised).toBe(false);
    expect(sanitiseScan({ ...good, confidence: 'certain' }).confidence).toBe('low');
  });
});

describe('scan schema', () => {
  it('meets structured-output rules: every object closed and fully required', () => {
    const walk = (s: Record<string, unknown>) => {
      if (s.type === 'object') {
        expect(s.additionalProperties).toBe(false);
        expect([...(s.required as string[])].sort()).toEqual(Object.keys(s.properties as object).sort());
        Object.values(s.properties as Record<string, Record<string, unknown>>).forEach(walk);
      }
      if (s.type === 'array') walk(s.items as Record<string, unknown>);
      expect(s).not.toHaveProperty('minimum');
      expect(s).not.toHaveProperty('maximum');
    };
    walk(SCHEMA as unknown as Record<string, unknown>);
  });
});
