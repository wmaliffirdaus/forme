// Pure request handler for the AI food scanner, free of Deno APIs so the
// rules can be unit-tested in Node. index.ts wires it to Supabase and Claude.
//
// Rules:
// - The user comes from the verified access token, never from the body.
// - Only POST with a JPEG/PNG/WebP image under MAX_IMAGE_CHARS is accepted.
// - A rolling 24-hour limit per user keeps costs predictable.
// - The photo is passed to the model and dropped; nothing about it is stored
//   except the time of the scan (for the limit).
// - Model output is treated as untrusted: every field is checked and clamped.
// - Errors are generic; details stay in the function logs.

export type Confidence = 'high' | 'medium' | 'low';
export interface Est { low: number; mid: number; high: number }
export interface ScanItem {
  name: string;
  ingredients: string[];
  portion: string;
  grams: number;
  confidence: Confidence;
  kcal: Est;
  protein_g: Est;
  carbs_g: Est;
  fat_g: Est;
}
export interface ScanResult {
  recognised: boolean;
  confidence: Confidence;
  meal_name: string;
  items: ScanItem[];
  balance: string;
  suggestion: string;
  guesses: string[];
  note: string;
}

export interface AnalyseInput { data: string; mediaType: MediaType; hint: string }
export type AnalyseOutcome = { kind: 'ok'; raw: unknown } | { kind: 'refused' } | { kind: 'error'; message: string };

export interface ScanDeps {
  verify(token: string): Promise<string | null>;
  /** Scans by this user in the last 24 hours. */
  countRecent(userId: string): Promise<number>;
  /** Records a scan; returns its id so a failed scan can be released. */
  record(userId: string): Promise<number | null>;
  release(id: number): Promise<void>;
  analyse(input: AnalyseInput): Promise<AnalyseOutcome>;
  allowedOrigins: string[];
  dailyLimit: number;
  log?(message: string): void;
}

export type MediaType = 'image/jpeg' | 'image/png' | 'image/webp';
const MEDIA: MediaType[] = ['image/jpeg', 'image/png', 'image/webp'];
/** About 1.9 MB of image data once decoded; the app sends ~1280 px JPEGs (~200–400 KB). */
export const MAX_IMAGE_CHARS = 2_600_000;

export function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> {
  const allow = allowed.length === 0 ? '*' : origin && allowed.includes(origin) ? origin : allowed[0]!;
  return {
    'access-control-allow-origin': allow,
    'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin'
  };
}

const CONF: Confidence[] = ['high', 'medium', 'low'];
/** Cleans text and shortens it at a word boundary, with an ellipsis, so it never stops mid-word. */
function str(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  const t = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, '')}…`;
}
const num = (v: unknown, max: number) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return Math.min(max, Math.max(0, Math.round(n * 10) / 10));
};
const conf = (v: unknown): Confidence => (CONF.includes(v as Confidence) ? (v as Confidence) : 'low');
function est(v: unknown, max: number): Est {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const [low, mid, high] = [num(o.low, max), num(o.mid, max), num(o.high, max)].sort((a, b) => a - b) as [number, number, number];
  return { low, mid, high };
}

/** Checks and clamps model output into a safe ScanResult. */
export function sanitiseScan(raw: unknown): ScanResult {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 8).map((it): ScanItem => {
    const i = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
    return {
      name: str(i.name, 80) || 'Food',
      ingredients: (Array.isArray(i.ingredients) ? i.ingredients : []).map((x) => str(x, 40)).filter(Boolean).slice(0, 12),
      portion: str(i.portion, 60),
      grams: num(i.grams, 3000),
      confidence: conf(i.confidence),
      kcal: est(i.kcal, 5000),
      protein_g: est(i.protein_g, 400),
      carbs_g: est(i.carbs_g, 600),
      fat_g: est(i.fat_g, 400)
    };
  });
  const recognised = o.recognised === true && items.length > 0;
  return {
    recognised,
    confidence: recognised ? conf(o.confidence) : 'low',
    meal_name: str(o.meal_name, 80) || items[0]?.name || 'Meal',
    items: recognised ? items : [],
    balance: str(o.balance, 320),
    suggestion: str(o.suggestion, 320),
    guesses: (Array.isArray(o.guesses) ? o.guesses : []).map((x) => str(x, 60)).filter(Boolean).slice(0, 4),
    note: str(o.note, 240)
  };
}

export function createHandler(deps: ScanDeps) {
  return async function handle(req: Request): Promise<Response> {
    const origin = req.headers.get('origin');
    const headers = { ...corsHeaders(origin, deps.allowedOrigins), 'content-type': 'application/json' };
    const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' });
    if (deps.allowedOrigins.length && origin && !deps.allowedOrigins.includes(origin)) return reply(403, { error: 'Origin not allowed' });

    const auth = req.headers.get('authorization') ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return reply(401, { error: 'Sign in again to scan food.' });

    const length = Number(req.headers.get('content-length') ?? '0');
    if (length > MAX_IMAGE_CHARS + 2000) return reply(413, { error: 'That photo is too large. Try again.' });

    let body: Record<string, unknown> = {};
    try {
      const text = await req.text();
      if (text.length > MAX_IMAGE_CHARS + 2000) return reply(413, { error: 'That photo is too large. Try again.' });
      const parsed: unknown = JSON.parse(text);
      if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
    } catch {
      return reply(400, { error: 'Could not read the photo.' });
    }
    const data = typeof body.image === 'string' ? body.image : '';
    const mediaType = body.mediaType as MediaType;
    if (!data || !MEDIA.includes(mediaType) || data.length > MAX_IMAGE_CHARS || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
      return reply(400, { error: 'Could not read the photo.' });
    }
    const hint = str(body.hint, 120);

    const userId = await deps.verify(token).catch(() => null);
    if (!userId) return reply(401, { error: 'Sign in again to scan food.' });

    const used = await deps.countRecent(userId).catch(() => null);
    if (used === null) return reply(503, { error: 'Scanning is unavailable right now. Add the food yourself.' });
    if (used >= deps.dailyLimit) {
      return reply(429, { error: `You've used today's ${deps.dailyLimit} scans. Add food from the list or My meals, and scanning comes back within 24 hours.`, remaining: 0 });
    }
    const scanId = await deps.record(userId).catch(() => null);
    if (scanId === null) return reply(503, { error: 'Scanning is unavailable right now. Add the food yourself.' });

    const outcome = await deps.analyse({ data, mediaType, hint }).catch((e: unknown) => ({ kind: 'error' as const, message: String(e) }));
    if (outcome.kind === 'error') {
      deps.log?.(`scan-food analyse failed: ${outcome.message}`);
      await deps.release(scanId).catch(() => undefined);
      return reply(502, { error: "Couldn't analyse the photo. Try again, or add the food yourself." });
    }
    const remaining = Math.max(0, deps.dailyLimit - used - 1);
    if (outcome.kind === 'refused') return reply(200, { result: sanitiseScan({ recognised: false }), remaining });
    return reply(200, { result: sanitiseScan(outcome.raw), remaining });
  };
}
