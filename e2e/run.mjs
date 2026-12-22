// End-to-end check in real Chromium against a production build.
// Supabase (auth + REST) is replaced by an in-memory mock, so this proves the
// app's own behaviour: sign-up, onboarding, logging, reload, offline, sync.
// It does NOT prove the real Supabase project: test that by hand (README).
//
// Run: npm run test:e2e
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const MOCK = 'http://127.0.0.1:54399';
const PORT = 4179;
const APP = `http://localhost:${PORT}`;
const OUT = new URL('./artifacts/', import.meta.url).pathname;
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- build + serve
execSync('npx vite build --outDir dist-e2e --emptyOutDir --minify false', {
  stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: MOCK, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e_mock', VITE_ENABLE_GOOGLE: 'false' }
});
const server = spawn('npx', ['vite', 'preview', '--outDir', 'dist-e2e', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', detached: true, env: { ...process.env, VITE_SUPABASE_URL: MOCK } });
const stopServer = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch {} };
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && resolve());
  server.on('exit', (c) => reject(new Error(`preview exited ${c}`)));
  setTimeout(() => reject(new Error('preview did not start')), 20000);
});

// ---------------------------------------------------------------- mock Supabase
const USER_ID = '7f0c2f3e-0d7e-4b8e-9a43-3f3b2c1d0e99';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 3600;
const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER_ID, role: 'authenticated', aud: 'authenticated', exp, email: 'e2e@example.com' })}.c2ln`;
const user = {
  id: USER_ID, aud: 'authenticated', role: 'authenticated', email: 'e2e@example.com',
  user_metadata: { display_name: 'Sam' }, app_metadata: { provider: 'email' }, created_at: new Date().toISOString()
};
const session = { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'refresh-e2e', user };

const store = new Map(); // table -> Map(id -> row)
let clock = Date.now();
let offline = false;
let upserts = 0;
let deleteDeployed = false;
const scanCalls = [];
let scanRecognises = true;
const SCAN_RESULT = {
  recognised: true, confidence: 'medium', meal_name: 'Nasi lemak set',
  items: [
    { name: 'Nasi lemak', ingredients: ['coconut rice', 'sambal', 'anchovies', 'peanuts'], portion: '1 plate', grams: 300, confidence: 'medium',
      kcal: { low: 500, mid: 600, high: 750 }, protein_g: { low: 12, mid: 15, high: 18 }, carbs_g: { low: 70, mid: 80, high: 90 }, fat_g: { low: 20, mid: 25, high: 32 } },
    { name: 'Fried egg', ingredients: ['egg', 'oil'], portion: '1 egg', grams: 50, confidence: 'high',
      kcal: { low: 80, mid: 90, high: 110 }, protein_g: { low: 6, mid: 6, high: 7 }, carbs_g: { low: 0, mid: 0, high: 1 }, fat_g: { low: 6, mid: 7, high: 9 } }
  ],
  balance: 'Mostly carbohydrate and fat, with some protein.', suggestion: 'Add cucumber or a side of vegetables, and a glass of water.', guesses: [], note: 'Sambal and coconut rice vary a lot.'
};
const table = (t) => store.get(t) ?? store.set(t, new Map()).get(t);

async function mock(route) {
  if (offline) return route.abort('internetdisconnected');
  const req = route.request();
  const url = new URL(req.url());
  const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: body === undefined ? '' : JSON.stringify(body), headers: { 'access-control-allow-origin': '*' } });
  if (req.method() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  }
  if (url.pathname === '/auth/v1/signup' || url.pathname === '/auth/v1/token') return json(200, session);
  if (url.pathname === '/auth/v1/user') return json(200, user);
  if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 });
  if (url.pathname === '/functions/v1/delete-account') {
    if (!deleteDeployed) return json(404, { message: 'Function not found' });
    assert.equal(req.headers().authorization, `Bearer ${token}`, 'delete is called with the user token');
    assert.deepEqual(req.postDataJSON(), { confirm: 'DELETE' });
    for (const t of store.values()) for (const [id, row] of t) if (row.user_id === USER_ID) t.delete(id);
    return json(200, { deleted: true });
  }
  if (url.pathname === '/functions/v1/scan-food') {
    assert.equal(req.headers().authorization, `Bearer ${token}`, 'scan is called with the user token');
    const body = req.postDataJSON();
    scanCalls.push(body);
    const result = scanRecognises ? SCAN_RESULT : { ...SCAN_RESULT, recognised: false, confidence: 'low', items: [], guesses: ['Mee goreng', 'Kuey teow goreng'] };
    return json(200, { result, remaining: 20 - scanCalls.length });
  }
  const m = url.pathname.match(/^\/rest\/v1\/(\w+)$/);
  if (m) {
    const t = table(m[1]);
    if (req.method() === 'POST') {
      upserts += 1;
      for (const row of req.postDataJSON()) {
        assert.equal(row.user_id, USER_ID, 'rows are uploaded for the signed-in user');
        assert.ok(!('synced_at' in row), 'client never sends synced_at');
        clock += 1;
        t.set(row.id, { ...row, synced_at: new Date(clock).toISOString() });
      }
      return json(201);
    }
    if (req.method() === 'GET') {
      const since = (url.searchParams.get('synced_at') ?? 'gt.1970').slice(3);
      const limit = Number(url.searchParams.get('limit') ?? 1000);
      const rows = [...t.values()].filter((r) => r.synced_at > since).sort((a, b) => a.synced_at.localeCompare(b.synced_at)).slice(0, limit);
      return json(200, rows);
    }
  }
  return json(404, { message: `mock: no route for ${req.method()} ${url.pathname}` });
}

// ---------------------------------------------------------------- helpers
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
let firstDeviceOffline = false;
await context.route(`${MOCK}/**`, (r) => (firstDeviceOffline ? r.abort('internetdisconnected') : mock(r)));
const page = await context.newPage();
const errors = [];
await context.addInitScript(() => {
  const show = (r) => { try { return r instanceof Error ? `${r.name}: ${r.message}\n${r.stack}` : `${typeof r} ${JSON.stringify(r)} ${String(r)}`; } catch { return String(r); } };
  window.addEventListener('unhandledrejection', (e) => console.error('[unhandledrejection]', show(e.reason)));
  window.addEventListener('error', (e) => console.error('[error]', e.message, show(e.error)));
  document.addEventListener('securitypolicyviolation', (e) => console.error('[csp]', e.violatedDirective, e.blockedURI));
});
page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
const logConsole = (m) => m.type() === 'error' && !/internetdisconnected|Failed to fetch|ERR_INTERNET/i.test(m.text()) && !(/status of 404/.test(m.text()) && /delete-account/.test(m.location().url ?? '')) && errors.push(`check ${step}: ${m.text()} @ ${JSON.stringify(m.location())} ${m.args().length}`);
page.on('console', logConsole);

let step = 0;
async function check(name, fn) {
  step += 1;
  process.stdout.write(`${String(step).padStart(2)}. ${name} … `);
  await fn();
  console.log('ok');
}
const shot = (name, p = page) => p.screenshot({ path: `${OUT}${name}.png` });
const waitFor = async (pred, ms = 10000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await pred()) return;
    await page.waitForTimeout(100);
  }
  throw new Error('timed out waiting for condition');
};

// Every app route pattern; any internal link must match one of these.
const ROUTES = [
  /^\/$/, /^\/(welcome|login|register|forgot-password|reset-password|onboarding)$/,
  /^\/(workout|exercises|progress|profile|recovery|journal|coach|comeback|report|achievements|timeline|nutrition)$/,
  /^\/nutrition\/(setup|plan|week|scan)$/, /^\/progress\/(body|goal|goal\/estimate)$/,
  /^\/live\/[\w-]+$/, /^\/workout\/[\w-]+$/, /^\/exercises\/[\w-]+$/, /^\/progress\/session\/[\w-]+$/, /^\/journal\/[\w-]+$/
];
const linkProblems = new Set();
/** Waits until no loading spinner is showing; fails if a screen never finishes loading. */
async function settled(p, label) {
  await p.waitForLoadState('networkidle');
  await p.locator('[role="status"]', { hasText: /^Loading$/ }).first().waitFor({ state: 'detached', timeout: 10000 })
    .catch(() => { throw new Error(`${label} is stuck on Loading`); });
  await p.waitForTimeout(100);
}
async function auditPage(p, label) {
  // Accessibility: no serious or critical axe violations.
  await p.evaluate(AXE);
  const result = await p.evaluate(() => window.axe.run(document, { resultTypes: ['violations'] }));
  const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  assert.deepEqual(bad.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), [], `axe on ${label}`);
  // Layout: nothing wider than the screen.
  const overflow = await p.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const out = [];
    if (document.documentElement.scrollWidth > w + 1) out.push(`page scrollWidth ${document.documentElement.scrollWidth} > ${w}`);
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > w + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('[data-scroll-x], .overflow-x-auto, .overflow-hidden')) {
        out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} right=${Math.round(r.right)}`);
      }
    }
    return out.slice(0, 5);
  });
  assert.deepEqual(overflow, [], `no horizontal overflow on ${label}`);
  // Links: every internal link goes to a real screen.
  for (const href of await p.$$eval('a[href^="/"]', (as) => as.map((a) => a.getAttribute('href')))) {
    const path = href.split(/[?#]/)[0];
    if (!ROUTES.some((r) => r.test(path))) linkProblems.add(`${label} → ${href}`);
  }
}

try {
  await check('security headers are served and the CSP allows nothing inline', async () => {
    const res = await page.goto(APP);
    const h = res.headers();
    assert.match(h['content-security-policy'], /script-src 'self'/);
    assert.match(h['content-security-policy'], /frame-ancestors 'none'/);
    assert.match(h['content-security-policy'], new RegExp(`connect-src 'self' ${MOCK.replace(/[./]/g, '\\$&')}`));
    assert.equal(h['x-content-type-options'], 'nosniff');
    assert.equal(h['x-frame-options'], 'DENY');
    assert.equal(h['referrer-policy'], 'strict-origin-when-cross-origin');
  });

  await check('signed-out visitor lands on Welcome', async () => {
    await page.goto(APP);
    await page.getByRole('heading', { name: /Simple training/ }).waitFor();
    await shot('01-welcome');
    await auditPage(page, 'welcome');
  });

  await check('register validates input, then creates the account', async () => {
    await page.getByRole('link', { name: 'Create account' }).click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByText('Enter your name.').waitFor();
    await page.getByLabel('Name').fill('Sam');
    await page.getByLabel('Email').fill('e2e@example.com');
    await page.getByLabel('Password').fill('correct-horse-battery');
    await auditPage(page, 'register');
    await shot('02-register');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByRole('heading', { name: "Let's set up your training" }).waitFor();
  });

  await check('onboarding builds a Gym Comeback plan', async () => {
    assert.equal(await page.getByLabel('What should we call you?').inputValue(), 'Sam');
    await page.getByRole('radio', { name: /Coming back after a break/ }).click();
    await shot('03-onboarding');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('heading', { name: 'Which days can you train?' }).waitFor();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('heading', { name: 'Your starting point' }).waitFor();
    await page.getByRole('radio', { name: 'More than a year' }).click();
    await page.getByRole('button', { name: 'Shoulders' }).click();
    await shot('03b-assessment');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByText(/first 3 weeks use fewer sets/).waitFor();
    await page.getByRole('button', { name: 'Build my plan' }).click();
    await page.getByText('Your plan is ready.').waitFor();
    await page.getByText(/Gym Comeback · Week 1 of 8/).waitFor();
    const workouts = await page.getByRole('button', { name: /^Start / }).count();
    assert.equal(workouts, 3, 'three default training days → three workouts');
    await shot('04-planner');
  });

  await check('the comeback plan keeps the assessment and avoids protected areas', async () => {
    await waitFor(() => table('programs').size === 1, 15000);
    const prog = [...table('programs').values()][0];
    assert.deepEqual(prog.assessment, { away: 'over_year', activity: 'some', protect: ['shoulders'], ease_weeks: 3 });
    await waitFor(() => table('program_exercises').size > 0, 15000);
    const slugs = await page.evaluate(async () => {
      const req = indexedDB.open('forme');
      const dbh = await new Promise((r) => (req.onsuccess = () => r(req.result)));
      const all = (n) => new Promise((r) => (dbh.transaction(n, 'readonly').objectStore(n).getAll().onsuccess = (e) => r(e.target.result)));
      return (await all('program_exercises')).map((e) => e.exercise_id);
    });
    assert.ok(slugs.length >= 9, 'plan has exercises');
    for (const banned of ['overhead-press', 'seated-dumbbell-press', 'machine-shoulder-press', 'bench-dip', 'barbell-bench-press']) {
      assert.ok(!slugs.some((id) => id.endsWith(banned)), `no ${banned} when shoulders are protected`);
    }
  });

  await check('plan uploads to the server in parent → child order', async () => {
    await waitFor(() => table('program_exercises').size > 0 && table('profiles').size === 1);
    assert.equal(table('programs').size, 1);
    assert.equal(table('program_workouts').size, 3);
    assert.equal([...table('profiles').values()][0].onboarded, true);
  });

  await check('Home shows the week and quick actions', async () => {
    await page.getByRole('link', { name: 'Home' }).click();
    await page.getByRole('heading', { name: /Sam/ }).waitFor();
    await page.getByText('This week', { exact: true }).waitFor();
    await shot('05-home');
  });

  await check('exercise library search and detail', async () => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Workout' }).click();
    await page.getByRole('link', { name: 'Exercises', exact: true }).click();
    await page.getByPlaceholder('Search exercises').fill('goblet');
    await page.getByRole('button', { name: /Goblet squat/ }).click();
    await page.getByRole('heading', { name: 'Goblet squat' }).waitFor();
    // The 3D demonstration plays, turns, and stops where asked.
    const figure = page.getByRole('img', { name: /Animated 3D demonstration of Goblet squat/ });
    await figure.waitFor();
    const slider = page.getByRole('slider', { name: 'Move through the exercise' });
    const place = await slider.inputValue();
    await waitFor(async () => (await slider.inputValue()) !== place);
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await page.getByRole('img', { name: /Finish position/ }).waitFor();
    assert.equal(await slider.inputValue(), '1000');
    const look = async () => { await page.waitForTimeout(1300); return (await figure.screenshot()).toString('base64'); };
    const seen = [await look()];
    const changed = async (what) => { const now = await look(); assert.ok(!seen.includes(now), `${what} changes the figure`); seen.push(now); };
    await figure.press('ArrowRight');
    await changed('arrow key');
    await page.getByRole('group', { name: 'Camera angle' }).getByRole('button', { name: 'Side' }).click();
    await changed('Side camera');
    await page.getByRole('button', { name: 'Female figure' }).click();
    await changed('female figure');
    await page.getByRole('button', { name: 'Male figure', exact: true }).click();
    await page.getByRole('button', { name: 'Muscles', exact: true }).click();
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await changed('muscle colours');
    await page.getByRole('button', { name: /^Glutes/ }).click();
    await changed('one muscle');
    await auditPage(page, 'exercise muscles');
    await page.getByRole('button', { name: 'Set-up', exact: true }).click();
    await page.getByRole('button', { name: /^Hands/ }).click();
    await changed('set-up step');
    await auditPage(page, 'exercise set-up');
    await page.getByRole('button', { name: 'Mistakes', exact: true }).click();
    await page.getByText('Push your knees out over your toes.').waitFor();
    await page.getByRole('button', { name: 'Finish', exact: true }).click();
    await changed('mistake');
    await page.getByRole('button', { name: 'Correct form' }).click();
    await changed('correct form');
    await auditPage(page, 'exercise mistakes');
    await page.getByRole('button', { name: 'Movement', exact: true }).click();
    await page.getByRole('button', { name: 'Pause' }).waitFor();
    await shot('06-exercise');
    await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  });

  let sessionUrl = '';
  await check('start a workout and log a set', async () => {
    await page.getByRole('link', { name: 'Workout' }).click();
    await page.getByRole('button', { name: /^Start / }).first().click();
    await page.waitForURL(/\/live\//);
    sessionUrl = page.url();
    await page.getByText('Set 1 of 2').waitFor(); // week 1 of a comeback plan: 2 sets
    // The card itself plays the movement while you log; it can be hidden and brought back.
    const card = page.getByRole('region', { name: 'Current exercise' });
    await card.getByRole('img', { name: /Animated 3D demonstration/ }).waitFor();
    await card.getByRole('button', { name: 'Pause demonstration' }).click();
    await card.getByRole('button', { name: 'Play demonstration' }).waitFor();
    await card.getByRole('button', { name: 'Hide', exact: true }).click();
    await card.getByRole('button', { name: 'Show demo' }).click();
    await card.getByRole('img', { name: /Animated 3D demonstration/ }).waitFor();
    // The (i) button shows the demonstration, muscles and steps mid-workout.
    await page.getByRole('button', { name: 'How to do this exercise' }).click();
    const info = page.getByRole('dialog');
    await info.getByRole('img', { name: /Animated 3D demonstration/ }).waitFor();
    await info.getByRole('button', { name: 'Set-up', exact: true }).click();
    await info.getByText('Set up in this order').waitFor();
    await info.getByText('Key cues').waitFor();
    await shot('07-live-info');
    await info.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Increase Weight' }).click();
    await page.getByRole('button', { name: 'Increase Weight' }).click();
    await page.getByRole('button', { name: 'Increase Weight' }).click();
    assert.equal(await page.getByLabel('Weight (kg)').inputValue(), '7.5');
    await page.getByRole('button', { name: 'Log set 1' }).click();
    await page.getByRole('timer', { name: 'Rest timer' }).waitFor();
    await page.getByRole('list', { name: 'Logged sets' }).getByText('7.5 kg × 10').waitFor();
    await shot('07-live');
  });

  await check('a reload keeps the session and the set', async () => {
    await page.reload();
    await page.getByRole('list', { name: 'Logged sets' }).getByText('7.5 kg × 10').waitFor();
    assert.equal(page.url(), sessionUrl);
  });

  await check('logging works offline', async () => {
    await page.getByRole('button', { name: 'Skip' }).last().click().catch(() => {});
    offline = true;
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Log set 2' }).click();
    // Both planned sets done: the app moves on to the next exercise.
    await page.getByText('Set 1 of 2').waitFor();
    await page.getByText(/2\/10 sets/).waitFor();
    await page.reload().catch(() => {}); // app shell comes from the service worker
    await page.getByText(/2\/10 sets/).waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /Goblet squat 2\/2/ }).waitFor();
    await page.getByRole('img', { name: /Animated 3D demonstration/ }).waitFor(); // the figure is kept from the first visit
    await page.getByRole('timer', { name: 'Rest timer' }).waitFor(); // the rest timer survives a reload
    await shot('08-offline');
  });

  await check('finish the workout while offline', async () => {
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.getByRole('dialog', { name: 'Finish workout?' }).waitFor();
    await page.getByLabel('How did it feel? (optional)').fill('Felt good, easy start.');
    await shot('09-finish');
    await page.getByRole('button', { name: 'Save workout' }).click();
    await page.getByText('Workout saved').waitFor();
    await page.getByRole('link', { name: 'New achievements' }).getByText('First step').waitFor();
    await page.getByText('The comeback begins').waitFor();
    await shot('10-summary');
    assert.ok(![...table('workout_sessions').values()].some((s) => s.status === 'completed'), 'nothing reached the server while offline');
  });

  await check('back online: everything uploads exactly once', async () => {
    offline = false;
    await context.setOffline(false);
    await waitFor(() => [...table('workout_sessions').values()].some((s) => s.status === 'completed'), 15000);
    await waitFor(() => table('session_sets').size === 2);
    const before = upserts;
    // A second sync must not create anything new.
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(2500);
    assert.equal(table('session_sets').size, 2, 'no duplicate sets');
    assert.equal(table('workout_sessions').size, 1, 'no duplicate sessions');
    assert.equal(upserts, before, 'nothing left to upload');
    const s = [...table('workout_sessions').values()][0];
    assert.equal(s.notes, 'Felt good, easy start.');
    await waitFor(() => table('user_achievements').size >= 2, 15000);
    const keys = [...table('user_achievements').values()].map((a) => a.key).sort();
    assert.deepEqual(keys, ['comeback_started', 'workouts_1'], 'first-workout badges saved once');
  });

  await check('history lists the workout', async () => {
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('link', { name: 'Progress' }).click();
    await page.getByRole('tab', { name: 'History' }).click();
    await page.getByText('2 sets').waitFor();
    await shot('11-progress');
  });

  await check('profile shows sync status and switches units', async () => {
    await page.getByRole('link', { name: 'Profile' }).click();
    await page.getByText('Everything saved').waitFor();
    await page.getByRole('button', { name: 'Pounds (lb)' }).click();
    await page.getByRole('button', { name: 'Pounds (lb)', pressed: true }).waitFor(); // saved
    await page.goto(`${APP}/progress?tab=history`);
    await page.getByRole('link', { name: /sets/ }).first().click();
    await page.getByText('16.5 lb × 10').first().waitFor();
    await shot('12-session-lb');
  });

  await check('a second workout starts from last weight and flags a record', async () => {
    await page.goto(`${APP}/workout`);
    await page.getByRole('button', { name: /^Start / }).first().click();
    await page.waitForURL(/\/live\//);
    assert.equal(await page.getByLabel('Weight (lb)').inputValue(), '16.5', 'prefilled from last time');
    await page.getByText(/Last time: 2 × 10 at 16.5 lb/).waitFor();
    await page.getByRole('button', { name: 'Increase Weight' }).click();
    assert.equal(await page.getByLabel('Weight (lb)').inputValue(), '20');
    await page.getByRole('button', { name: 'Log set 1' }).click();
    await page.getByText('Personal record.').waitFor();
    await shot('13-pr');
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.getByRole('button', { name: 'Save workout' }).click();
    await page.getByText('Workout saved').waitFor();
  });

  await check('progress shows charts and records from real sets', async () => {
    await page.goto(`${APP}/progress`);
    await page.getByRole('region', { name: 'Weekly training' }).waitFor();
    await page.getByText('Workouts, 8 wks').waitFor();
    const exercise = page.getByRole('region', { name: 'Exercise progress' });
    await exercise.getByRole('img').waitFor(); // two sessions → a trend line
    await exercise.getByRole('button', { name: 'Show as table' }).click();
    await exercise.getByRole('table').getByText('16.5 lb', { exact: true }).waitFor();
    await exercise.getByRole('table').getByText('20 lb', { exact: true }).waitFor();
    await page.getByRole('region', { name: 'Sets per muscle' }).getByText('Legs').waitFor();
    await shot('14-overview');
    await page.getByRole('tab', { name: 'Records' }).click();
    const row = page.getByRole('link', { name: /Goblet squat/ });
    await row.getByText('20 lb × 10').waitFor();
    await row.getByText('New').waitFor();
    await shot('15-records');
  });

  await check('recovery check-in gives safe advice and syncs once', async () => {
    await page.goto(APP);
    await page.getByRole('link', { name: /How are you feeling today/ }).click();
    await page.getByRole('button', { name: /^Energy 3 of 5/ }).click();
    await page.getByRole('button', { name: /^Muscle soreness 4 of 5/ }).click();
    await page.getByRole('button', { name: 'Increase Sleep' }).click();
    await page.getByRole('button', { name: 'Save check-in' }).click();
    await page.getByText('Recovery day').waitFor();
    await shot('16-recovery');
    // Changing it updates the same row.
    await page.getByRole('button', { name: /^Muscle soreness 2 of 5/ }).click();
    await page.getByRole('button', { name: 'Update check-in' }).click();
    await page.getByText('Ready to train').waitFor();
    await waitFor(() => [...table('recovery_checkins').values()].some((c) => c.soreness === 2), 15000);
    assert.equal(table('recovery_checkins').size, 1, 'one check-in per day');
    await page.goto(APP);
    await page.getByText('Ready to train').waitFor();
  });

  await check('journal entry links to the day\'s workout and syncs', async () => {
    await page.goto(`${APP}/journal`);
    await page.getByRole('link', { name: 'Write first entry' }).click();
    await page.getByLabel('How did it go?').fill('Squats felt solid. Add weight next time.');
    await page.getByRole('button', { name: 'Strong' }).click();
    await page.getByRole('button', { name: 'Energy 4 of 5' }).click();
    // Two workouts today, so none is linked until the user picks one.
    await page.getByRole('button', { name: 'None', pressed: true }).waitFor();
    await page.getByRole('button', { name: /^Full Body A · \d\d:\d\d$/ }).last().click();
    await shot('17-journal-edit');
    await page.getByRole('button', { name: 'Save entry' }).click();
    await page.getByText('Squats felt solid.').waitFor();
    await shot('18-journal');
    await waitFor(() => table('journal_entries').size === 1, 15000);
    const e = [...table('journal_entries').values()][0];
    assert.deepEqual(e.tags, ['Strong']);
    assert.ok(e.session_id && table('workout_sessions').has(e.session_id), 'linked to a workout from that day');
  });

  await check('Smart Coach explains itself and never applies changes on its own', async () => {
    await page.goto(APP);
    await page.getByText('Smart Coach', { exact: true }).waitFor();
    const before = JSON.stringify([...table('program_exercises').values()].map((e) => [e.id, e.target_weight_kg, e.target_reps]));
    await page.goto(`${APP}/coach`);
    await page.getByRole('heading', { name: 'Smart Coach' }).waitFor();
    await page.getByText(/rule-based/i).first().waitFor();
    await page.getByText(/not medical advice/i).waitFor();
    // Week 1 of a comeback (Return phase): the coach must never suggest a heavier weight or more reps.
    assert.equal(await page.getByRole('article').filter({ hasText: /: try |: aim for / }).count(), 0, 'no increases in the Return phase');
    await shot('19-coach');
    await page.waitForTimeout(500);
    const after = JSON.stringify([...table('program_exercises').values()].map((e) => [e.id, e.target_weight_kg, e.target_reps]));
    assert.equal(after, before, 'opening the coach changes nothing');
  });

  await check('Gym Comeback screen shows phases and the starting point', async () => {
    await page.goto(APP);
    await page.getByRole('link', { name: /Gym Comeback · Week 1 of 8/ }).click();
    await page.waitForURL(/\/comeback$/);
    await page.getByRole('heading', { name: 'Return phase' }).waitFor();
    await page.getByText('Week 1–3', { exact: true }).waitFor();
    await page.getByText(/Away over a year, somewhat active day to day\. Taking care of: shoulders\./).waitFor();
    await page.getByText(/first 3 weeks/).waitFor();
    await shot('20-comeback');
  });

  await check('weekly report counts real workouts', async () => {
    await page.goto(`${APP}/report`);
    await page.getByRole('heading', { name: 'Weekly report' }).waitFor();
    await page.getByText('This week so far').waitFor();
    await page.getByText('2/3', { exact: true }).waitFor();
    await page.getByText(/Goblet squat · 3 sets/).waitFor();
    await shot('21-report');
    await page.getByRole('button', { name: 'Previous week' }).click();
    await page.getByText('No workouts logged this week.').waitFor();
    await page.getByRole('button', { name: 'Next week' }).click();
    await page.getByText('This week so far').waitFor();
    await page.getByRole('button', { name: 'Next week', disabled: true }).waitFor(); // no future weeks
  });

  await check('achievements show earned and locked badges, saved once', async () => {
    await page.goto(`${APP}/achievements`);
    await page.getByRole('heading', { name: 'Achievements' }).waitFor();
    await page.getByLabel('First step: earned').waitFor();
    await page.getByLabel('New best: earned').waitFor();
    await page.getByLabel('Dear diary: earned').waitFor();
    await page.getByLabel('Finding the rhythm: 2 of 5').waitFor();
    await page.getByRole('progressbar', { name: 'Challenge progress' }).waitFor();
    await shot('22-achievements');
    await waitFor(() => [...table('user_achievements').values()].some((a) => a.key === 'journal_1'), 15000);
    const keys = [...table('user_achievements').values()].map((a) => a.key);
    assert.equal(new Set(keys).size, keys.length, 'no duplicate badges');
  });

  await check('timeline lists the journey newest first', async () => {
    await page.goto(`${APP}/timeline`);
    await page.getByRole('heading', { name: 'Your timeline' }).waitFor();
    await page.getByText('Started the Gym Comeback').waitFor();
    await page.getByRole('link', { name: /First workout/ }).waitFor();
    await page.getByText('Personal record: Goblet squat').waitFor();
    const titles = await page.locator('ol li p.font-semibold').allTextContents();
    assert.equal(titles.at(-1), 'Started the Gym Comeback', 'oldest event last');
    await shot('23-timeline');
  });

  await check('nutrition setup turns details into personal ranges', async () => {
    await page.goto(APP);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Nutrition' }).click();
    await page.getByRole('heading', { name: 'Nutrition' }).waitFor();
    await page.getByText('Build balanced meals').waitFor(); // no numbers before setup
    await page.getByRole('link', { name: /Set your goal/ }).click();
    await page.getByRole('radio', { name: /Maintain and perform/ }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Height').fill('175');
    await page.getByLabel('Weight').fill('165'); // lb, set earlier
    await page.getByLabel('Year of birth').fill('1994');
    await page.getByRole('radio', { name: 'Male', exact: true }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('radio', { name: /On my feet part of the day/ }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByText('Hide calorie numbers for me').waitFor();
    await page.getByRole('button', { name: 'Show my targets' }).click();
    await page.getByText("Today's energy").waitFor();
    await page.getByText(/^\d,\d{3}–\d,\d{3} kcal$/).waitFor();
    await page.getByRole('meter', { name: /Protein/ }).waitFor();
    await waitFor(() => [...table('profiles').values()][0].nutrition_goal === 'maintain' && table('body_weights').size === 1, 15000);
    const p = [...table('profiles').values()][0];
    assert.equal(p.height_cm, 175);
    assert.equal(p.activity, 'moderate');
    assert.ok(Math.abs([...table('body_weights').values()][0].kg - 74.84) < 0.01, 'lb converted to kg');
    await shot('27-nutrition-today');
  });

  await check('water and quick add log real food and sync', async () => {
    await page.getByRole('button', { name: '250 ml' }).click();
    await page.getByRole('button', { name: '250 ml' }).click();
    await page.getByText('0.5', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Add to lunch' }).click();
    const sheet = page.getByRole('dialog', { name: 'Add to lunch' });
    await sheet.getByRole('button', { name: 'Quick add' }).click();
    await sheet.getByLabel('Name (optional)').fill('Chicken rice');
    await sheet.getByLabel('Protein').fill('30');
    await sheet.getByLabel('Carbs').fill('60');
    await sheet.getByLabel('Fat').fill('10');
    await sheet.getByText('(450 kcal)').waitFor();
    await sheet.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByText('Chicken rice').waitFor();
    await waitFor(() => table('food_entries').size === 1 && table('water_logs').size === 2, 15000);
    const e = [...table('food_entries').values()][0];
    assert.equal(e.kcal, 450);
    assert.equal(e.meal, 'lunch');
    assert.equal(e.source, 'quick');
  });

  await check('scan a meal: ranges and confidence, save as my meal', async () => {
    await page.goto(`${APP}/nutrition/scan?meal=dinner`);
    await page.getByText(/FORME doesn't keep it/).waitFor();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4UaGBFTEMLQkAUtVaAV8W4QQAAAAASUVORK5CYII=', 'base64');
    await page.locator('input[type=file][capture]').setInputFiles({ name: 'meal.png', mimeType: 'image/png', buffer: png });
    await page.getByRole('heading', { name: 'Nasi lemak set' }).waitFor();
    assert.equal(scanCalls.length, 1);
    assert.equal(scanCalls[0].mediaType, 'image/jpeg', 'photo is re-encoded on the device');
    assert.match(scanCalls[0].image, /^[A-Za-z0-9+/]+=*$/);
    await page.getByText('580–860', { exact: false }).first().waitFor(); // total range, not a single exact number
    await page.getByText('Medium confidence').first().waitFor();
    await page.getByText('500–750 kcal', { exact: false }).waitFor();
    await page.getByText('Add cucumber or a side of vegetables', { exact: false }).waitFor();
    await shot('28-scan-result');
    await page.getByRole('button', { name: 'Edit Fried egg' }).click();
    const edit = page.getByRole('dialog', { name: 'Edit item' });
    await edit.getByLabel('Energy').fill('100');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('edited').waitFor();
    await page.getByText('Save as my meal').click();
    await page.getByRole('button', { name: 'Add to dinner' }).click();
    await page.getByRole('heading', { name: 'Nutrition' }).waitFor();
    await waitFor(() => table('food_entries').size === 2 && table('saved_meals').size === 1, 15000);
    const scan = [...table('food_entries').values()].find((e) => e.source === 'scan');
    assert.equal(scan.meal, 'dinner');
    assert.equal(scan.kcal, 700);
    assert.equal(scan.detail.items.length, 2);
    assert.equal(scan.detail.items[0].low.kcal, 500, 'ranges are kept with the entry');
    assert.equal([...table('saved_meals').values()][0].name, 'Nasi lemak set');
  });

  await check('a saved meal logs again in one tap, no scan', async () => {
    await page.getByRole('button', { name: 'Add to breakfast' }).click();
    const add = page.getByRole('dialog', { name: 'Add to breakfast' });
    await add.getByRole('button', { name: 'My meals' }).click();
    await add.getByRole('button', { name: /Nasi lemak set/ }).click();
    await add.getByRole('button', { name: '½×', exact: true }).click();
    await add.getByRole('button', { name: 'Add', exact: true }).click();
    await waitFor(() => table('food_entries').size === 3, 15000);
    const again = [...table('food_entries').values()].find((e) => e.source === 'meal');
    assert.equal(again.kcal, 350);
    assert.equal(again.meal, 'breakfast');
    assert.equal(scanCalls.length, 1, 'no extra scan');
  });

  await check('an unclear photo offers guesses and manual entry, no made-up numbers', async () => {
    scanRecognises = false;
    await page.goto(`${APP}/nutrition/scan`);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4UaGBFTEMLQkAUtVaAV8W4QQAAAAASUVORK5CYII=', 'base64');
    await page.locator('input[type=file]:not([capture])').setInputFiles({ name: 'meal.png', mimeType: 'image/png', buffer: png });
    await page.getByRole('heading', { name: 'Not sure about this one' }).waitFor();
    await page.getByRole('button', { name: 'Mee goreng' }).waitFor();
    await page.getByRole('button', { name: 'Add it myself' }).waitFor();
    assert.equal(await page.getByText(/kcal/).count(), 0);
    scanRecognises = true;
  });

  await check('body & goals logs weight once a day and explains targets with sources', async () => {
    await page.goto(`${APP}/progress`);
    await page.getByRole('link', { name: 'Body & goals' }).click();
    await page.getByText('165 lb', { exact: false }).first().waitFor();
    await page.getByRole('button', { name: 'Log weight' }).click();
    const log = page.getByRole('dialog', { name: "Log today's weight" });
    await log.getByLabel('Weight').fill('164');
    await log.getByRole('button', { name: 'Save' }).click();
    await waitFor(() => Math.abs([...table('body_weights').values()][0].kg - 74.39) < 0.01, 15000);
    assert.equal(table('body_weights').size, 1, 'same day replaces');
    await page.getByText('How your targets are worked out').click();
    await page.getByRole('link', { name: /Mifflin-St Jeor/ }).waitFor();
  });

  await check('weekly nutrition report and meal plan use real logs', async () => {
    await page.goto(`${APP}/nutrition/week`);
    await page.getByText('1 of 7').waitFor();
    await page.goto(`${APP}/nutrition/plan`);
    await page.getByRole('heading', { name: 'Meal plan' }).waitFor();
    await page.getByRole('list', { name: 'My meals' }).getByText('Nasi lemak set').waitFor();
    await shot('29-meal-plan');
  });

  await check('goal projection waits for enough data, and saves a goal', async () => {
    await page.goto(`${APP}/progress`);
    await page.getByRole('link', { name: /Goal projection/ }).click();
    await page.getByRole('heading', { name: 'Your direction' }).waitFor();
    await page.getByText('Your projection needs more workouts').waitFor();
    await page.getByText('2 of 4', { exact: true }).waitFor();
    assert.equal(await page.getByText('Estimate', { exact: true }).count(), 0, 'no estimate without a pattern');
    await page.getByRole('link', { name: 'See the full projection' }).click();
    await page.getByRole('button', { name: 'Strength', exact: true }).click();
    await page.getByText('Same weighted exercise').waitFor();
    await page.getByRole('link', { name: 'Back' }).or(page.getByRole('button', { name: 'Back' })).first().click();
    // The user's own goal, then a direction.
    await page.getByRole('button', { name: 'My own goal' }).click();
    assert.equal(await page.getByRole('button', { name: 'Save my goal' }).isDisabled(), true, 'an empty goal cannot be saved');
    await page.getByLabel('Your goal').fill('First pull-up');
    await page.getByRole('button', { name: 'Strength', exact: true }).click();
    await page.getByRole('button', { name: 'Save my goal' }).click();
    await page.getByText('This is your direction').waitFor();
    await waitFor(() => JSON.stringify([...table('profiles').values()][0].goals) === '["First pull-up","Build strength"]', 15000);
    await page.getByRole('button', { name: 'Muscular' }).click();
    await page.getByRole('button', { name: 'Choose muscular' }).click();
    await page.getByText('This is your direction').waitFor();
    await waitFor(() => JSON.stringify([...table('profiles').values()][0].goals) === '["Muscular"]', 15000);
    await page.goto(`${APP}/progress`);
    await page.getByText('Your direction: Muscular').waitFor();
    await page.goto(`${APP}/progress/goal`);
    await page.getByText('Drag to turn').waitFor();
    await page.waitForTimeout(1200);
    await shot('34-projection-waiting');
  });

  await check('3D figure turns, zooms, changes shape, lights muscles and works offline', async () => {
    const figure = page.getByRole('img', { name: /^3D figure/ });
    // What is on screen, so a figure that ignores input fails.
    const look = async () => { await page.waitForTimeout(1500); return (await figure.screenshot()).toString('base64'); };
    const cdp = await context.newCDPSession(page);
    const box = await figure.boundingBox();
    const touch = async (...paths) => {
      const pts = (k) => paths.map(([x0, y0, x1, y1], id) => ({ id, x: box.x + x0 + ((x1 - x0) * k) / 8, y: box.y + y0 + ((y1 - y0) * k) / 8 }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(0) });
      for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(k) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const seen = [await look()];
    const changed = async (what) => { const now = await look(); assert.ok(!seen.includes(now), `${what} changes the figure`); seen.push(now); };
    await touch([100, 250, 220, 250]);
    await changed('dragging');
    await touch([150, 250, 100, 250], [200, 250, 250, 250]);
    await changed('pinching');
    await touch([150, 400, 150, 150]);
    assert.ok((await page.evaluate(() => scrollY)) > 50, 'a vertical swipe on the figure still scrolls the page');
    await page.evaluate(() => scrollTo(0, 0));
    await figure.press('ArrowRight');
    await changed('arrow key');
    await page.getByRole('button', { name: 'Front', exact: true }).click();
    await changed('Front button');
    await page.getByRole('button', { name: 'Lean', exact: true }).click();
    await changed('Lean');
    await page.getByRole('button', { name: 'Female', exact: true }).click();
    await changed('Female');
    await page.getByRole('group', { name: 'Show muscles on the figure' }).getByRole('button', { name: 'Back' }).click();
    await page.evaluate(() => scrollTo(0, 0));
    await changed('muscle highlight');
    await shot('36-direction-muscle');
    // The viewer and figure stay on the device after the first visit.
    await page.reload();
    await page.getByText('Drag to turn').waitFor();
    offline = true;
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Female', exact: true, pressed: true }).waitFor(); // remembered
    await page.getByText('Drag to turn').waitFor();
    offline = false;
    await context.setOffline(false);
    await page.reload();
  });

  await check('without 3D support the direction screen shows labelled pictures', async () => {
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    await p.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? null : get.call(this, type, ...a); };
    });
    await p.goto(`${APP}/progress/goal?d=athletic`);
    await p.getByText('This device cannot show 3D, so these are pictures.').waitFor();
    await p.getByRole('group', { name: 'View' }).getByRole('button', { name: 'Back' }).click();
    const img = p.getByRole('img', { name: 'female figure, Athletic, back view' });
    await img.waitFor();
    await p.waitForFunction(() => [...document.images].some((i) => i.alt.includes('back view') && i.naturalWidth > 300));
    assert.equal(await p.getByRole('button', { name: 'Legs' }).count(), 0, 'no muscle buttons that do nothing');
    await auditPage(p, 'direction pictures');
    await p.screenshot({ path: `${OUT}37-direction-pictures.png` });
    await p.close();
  });

  await check('without 3D support the exercise page and workout info show the 2D version', async () => {
    const p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    await p.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? null : get.call(this, type, ...a); };
    });
    await p.goto(`${APP}/exercises/goblet-squat`);
    await p.getByText('How to set up and move').waitFor();
    // Muscle map: main muscles listed, tapping one names it.
    await p.getByRole('img', { name: /Muscle map, front view\. Main: Quadriceps, Glutes/ }).waitFor();
    await p.getByRole('button', { name: /^Glutes/ }).click();
    await p.getByText('Gluteus maximus · Main muscle').waitFor();
    // Demonstration player: jump to the finish position, replay.
    await p.getByRole('img', { name: /Animated demonstration, side view/ }).waitFor();
    await p.getByRole('button', { name: 'Finish', exact: true }).click();
    await p.getByRole('img', { name: /Finish position/ }).waitFor();
    await p.getByRole('button', { name: 'Replay from the start' }).click();
    await p.getByRole('button', { name: 'Pause' }).waitFor();
    await p.getByText('Common mistakes').waitFor();
    await auditPage(p, 'exercise without 3D');
    await p.close();
  });

  await check('a 3D demonstration works offline once it has been opened', async () => {
    await page.goto(`${APP}/exercises/lat-pulldown`);
    await page.getByRole('group', { name: 'Camera angle' }).waitFor();
    await page.reload();
    await page.getByRole('group', { name: 'Camera angle' }).waitFor();
    offline = true;
    await context.setOffline(true);
    await page.goto(`${APP}/exercises/hip-thrust`);
    await page.getByRole('group', { name: 'Camera angle' }).waitFor();
    offline = false;
    await context.setOffline(false);
    await page.reload();
  });

  await check('goal projection shows ranges from six weeks of real logs', async () => {
    // A separate device with a longer history; the server rows are restored afterwards.
    firstDeviceOffline = true; // the first device must not download these rows
    const before = new Map([...store].map(([k, v]) => [k, new Map(v)]));
    const old = [...table('session_sets').values()][0];
    const program = [...table('programs').values()][0];
    const squat = old.exercise_id;
    table('workout_sessions').clear();
    table('session_sets').clear();
    const bench = '32563aa6-2a4a-4322-a717-084cea2f3475';
    [40, 37, 33, 30, 26, 23, 19, 16, 12, 9, 5, 2].forEach((ago, k) => {
      const at = new Date(Date.now() - ago * 86400000).toISOString();
      const row = { user_id: USER_ID, created_at: at, updated_at: at, deleted_at: null };
      const sid = `00000000-0000-4000-8000-0000000000${String(k + 10)}`;
      clock += 1;
      table('workout_sessions').set(sid, { ...row, id: sid, program_id: program.id, program_workout_id: null, name: 'Full Body', status: 'completed', started_at: at, ended_at: at, duration_seconds: 2400, notes: null, synced_at: new Date(clock).toISOString() });
      [[squat, 14 + k * 0.5], [bench, 20 + k * 0.5]].forEach(([ex, kg], e) => [1, 2, 3].forEach((n) => {
        const id = `00000000-0000-4000-8000-${String(100000 + k * 100 + e * 10 + n).padStart(12, '0')}`;
        clock += 1;
        table('session_sets').set(id, { ...row, id, session_id: sid, exercise_id: ex, exercise_position: e, set_number: n, weight_kg: kg, reps: 8, completed_at: at, synced_at: new Date(clock).toISOString() });
      }));
    });
    const other = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await other.route(`${MOCK}/**`, mock);
    const p = await other.newPage();
    p.on('pageerror', (e) => errors.push(e.stack ?? e.message));
    p.on('console', (m) => m.type() === 'error' && errors.push(`projection: ${m.text()}`));
    await p.goto(`${APP}/login`);
    await p.getByLabel('Email').fill('e2e@example.com');
    await p.getByLabel('Password').fill('correct-horse-battery');
    await p.getByRole('button', { name: 'Sign in' }).click();
    await p.getByRole('heading', { name: /Sam/ }).waitFor();
    for (const goal of ['strength', 'muscle', 'fitness']) {
      await p.goto(`${APP}/progress/goal/estimate?goal=${goal}`);
      await p.getByText('Possible outcomes in 12 weeks').waitFor();
      await p.getByText('Same habits').waitFor();
      await p.getByText(/estimates, not guaranteed results/).waitFor();
      assert.equal(await p.getByRole('list', { name: 'Estimated timeline' }).getByRole('listitem').count(), 4);
      if (goal === 'strength') {
        await p.getByText('Estimate', { exact: true }).waitFor();
        await p.getByRole('button', { name: 'Goblet squat' }).click();
        await p.getByRole('img', { name: /^Goblet squat: now .* estimated .* in 12 weeks$/ }).waitFor();
      }
      await p.getByText('How this is worked out').click();
      await settled(p, goal);
      await auditPage(p, `projection ${goal}`);
      await p.getByText('How this is worked out').click();
      await p.setViewportSize({ width: 390, height: await p.evaluate(() => document.documentElement.scrollHeight) });
      await p.waitForTimeout(300);
      await p.screenshot({ path: `${OUT}35-projection-${goal}.png` });
      await p.setViewportSize({ width: 320, height: 568 });
      await p.waitForTimeout(500); // the chart follows the new width
      const wide = await p.evaluate(() => {
        const w = document.documentElement.clientWidth;
        const over = document.documentElement.scrollWidth - w;
        return over <= 1 ? '' : `${over}px: ` + [...document.querySelectorAll('main *, #root *')].filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 6).map((e) => `${e.tagName}.${String(e.getAttribute('class')).slice(0, 50)}`).join(' | ');
      });
      assert.equal(wide, '', `projection ${goal} fits 320px`);
      await p.setViewportSize({ width: 390, height: 844 });
    }
    for (const d of ['balanced', 'lean', 'athletic', 'muscular', 'bulky', 'own']) {
      await p.goto(`${APP}/progress/goal?d=${d}`);
      await p.getByText('Drag to turn').waitFor();
      await p.getByText('Estimate', { exact: true }).waitFor();
      await p.getByText(/not a prediction of your body/).waitFor();
      await p.getByText('About the 3D figures').click();
      await settled(p, d);
      await auditPage(p, `direction ${d}`);
      await p.getByText('About the 3D figures').click();
      await p.waitForTimeout(1200);
      await p.setViewportSize({ width: 390, height: await p.evaluate(() => document.documentElement.scrollHeight) });
      await p.waitForTimeout(300);
      await p.screenshot({ path: `${OUT}38-direction-${d}.png` });
      await p.setViewportSize({ width: 390, height: 844 });
    }
    await other.close();
    for (const k of [...store.keys()]) store.set(k, before.get(k) ?? new Map());
    firstDeviceOffline = false;
  });

  await check('tab headers clear the status bar, align, and keep 44 px actions', async () => {
    for (const [path, name] of [['/', 'h1'], ['/workout', 'h1'], ['/nutrition', 'h1'], ['/progress', 'h1'], ['/profile', 'h1']]) {
      await page.goto(`${APP}${path}`);
      await settled(page, path);
      const box = await page.locator(name).first().boundingBox();
      assert.ok(box && box.y >= 56, `${path}: title sits clear of the top (y=${box?.y})`);
    }
    await page.goto(`${APP}/nutrition`);
    await settled(page, 'nutrition');
    const scan = page.getByRole('link', { name: 'Scan' }).last();
    const sb = await scan.boundingBox();
    assert.ok(sb && sb.height >= 44, 'Scan action is at least 44 px tall');
    await shot('30-header-nutrition');
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(400);
    const bars = page.locator('div[aria-hidden="false"].fixed');
    await bars.first().waitFor();
    assert.equal(await bars.first().getByText('Nutrition').count(), 1, 'compact bar shows the title after scrolling');
    await shot('31-header-compact');
    await page.goto(`${APP}/workout`);
    await settled(page, 'workout');
    await shot('32-header-workout');
    await page.goto(APP);
    await settled(page, 'home');
    await shot('33-header-home');
  });

  await check('every screen: accessible, fits 320 px to tablet and landscape, links resolve', async () => {
    const paths = ['/', '/workout', '/exercises', '/nutrition', '/nutrition/setup', '/nutrition/plan', '/nutrition/week', '/nutrition/scan', '/progress/body', '/progress/goal', '/progress/goal/estimate', '/progress', '/profile', '/recovery', '/journal', '/coach', '/comeback', '/report', '/achievements', '/timeline'];
    await page.goto(`${APP}/workout`);
    paths.push(await page.locator('a[href^="/workout/"]').first().getAttribute('href'));
    paths.push('/exercises/goblet-squat');
    await page.goto(`${APP}/journal`);
    paths.push(await page.locator('a[href^="/journal/"]').first().getAttribute('href'));
    await page.goto(`${APP}/progress`);
    await page.getByRole('tab', { name: 'History' }).click();
    paths.push(await page.locator('a[href^="/progress/session/"]').first().getAttribute('href'));
    const sizes = [[390, 844], [320, 568], [768, 1024], [844, 390]];
    // One tab per size, side by side.
    const results = await Promise.allSettled(sizes.map(async ([width, height]) => {
      const p = await context.newPage();
      p.on('pageerror', (e) => errors.push(e.stack ?? e.message));
      p.on('console', logConsole);
      await p.setViewportSize({ width, height });
      for (const path of paths) {
        await p.goto(`${APP}${path}`);
        await settled(p, `${path} at ${width}px`);
        await p.locator('h1, h2, [role="heading"]').first().waitFor({ timeout: 10000 }).catch(() => { throw new Error(`${path} shows no content`); });
        assert.ok(!(await p.getByRole('alert').filter({ hasText: /Something went wrong|couldn't load/ }).count()), `${path} renders`);
        if (width === 390) await auditPage(p, path);
        else {
          const wide = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert.ok(wide <= 1, `${path} at ${width}px overflows by ${wide}px`);
        }
      }
      const extra = { 320: ['/', '24-home-320'], 768: ['/progress', '25-progress-768'], 844: ['/coach', '26-coach-landscape'] }[width];
      if (extra) { await p.goto(`${APP}${extra[0]}`); await settled(p, extra[0]); await shot(extra[1], p); }
      await p.close();
    }));
    for (const r of results) if (r.status === 'rejected') throw r.reason;
    await page.setViewportSize({ width: 390, height: 844 });
    assert.deepEqual([...linkProblems], [], 'internal links point at real screens');
  });

  await check('download my data exports everything as JSON', async () => {
    await page.goto(`${APP}/profile`);
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download my data' }).click()]);
    assert.match(download.suggestedFilename(), /^forme-export-\d{4}-\d{2}-\d{2}\.json$/);
    const doc = JSON.parse(readFileSync(await download.path(), 'utf8'));
    assert.equal(doc.app, 'FORME');
    assert.equal(doc.data.workout_sessions.length, 2);
    assert.equal(doc.data.session_sets.length, 3);
    assert.equal(doc.data.journal_entries.length, 1);
    assert.equal(doc.data.recovery_checkins.length, 1);
    assert.equal(doc.data.food_entries.length, 3);
    assert.equal(doc.data.saved_meals.length, 1);
    assert.equal(doc.data.body_weights.length, 1);
    assert.ok(doc.data.user_achievements.length >= 3);
    assert.ok(!('outbox' in doc.data) && !('meta' in doc.data), 'only user data, no internals');
  });

  await check('install card appears only when the browser offers installation', async () => {
    await page.goto(`${APP}/profile`);
    assert.equal(await page.getByLabel('Install FORME').count(), 0, 'hidden without an install prompt');
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = async () => { window.__prompted = true; };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    await page.getByLabel('Install FORME').waitFor();
    await shot('27-install');
    await page.getByLabel('Install FORME').getByRole('button', { name: 'Install' }).click();
    await page.getByLabel('Install FORME').waitFor({ state: 'detached' });
    assert.ok(await page.evaluate(() => window.__prompted), 'the browser prompt was shown');
  });

  await check('a second device downloads the same data', async () => {
    const other = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await other.route(`${MOCK}/**`, mock);
    const p2 = await other.newPage();
    await p2.goto(`${APP}/login`);
    await p2.getByLabel('Email').fill('e2e@example.com');
    await p2.getByLabel('Password').fill('correct-horse-battery');
    await p2.getByRole('button', { name: 'Sign in' }).click();
    await p2.getByRole('heading', { name: /Sam/ }).waitFor();
    await p2.getByText('Ready to train').waitFor(); // today's check-in came down
    await p2.getByRole('link', { name: 'Progress' }).click();
    await p2.getByRole('tab', { name: 'History' }).click();
    await p2.getByText('2 sets').waitFor();
    await p2.goto(`${APP}/journal`);
    await p2.getByText('Squats felt solid.').waitFor();
    // Offline: a screen this device never opened still loads from the service worker.
    await p2.evaluate(() => navigator.serviceWorker.ready);
    await p2.reload();
    await p2.waitForFunction(() => !!navigator.serviceWorker.controller);
    await other.setOffline(true);
    await p2.goto(`${APP}/report`);
    await p2.getByRole('heading', { name: 'Weekly report' }).waitFor();
    await p2.goto(`${APP}/timeline`);
    await p2.getByText('Started the Gym Comeback').waitFor();
    await other.setOffline(false);
    const badgeCount = table('user_achievements').size;
    await p2.goto(`${APP}/achievements`);
    await p2.getByLabel('First step: earned').waitFor();
    await p2.waitForTimeout(1500);
    assert.equal(table('user_achievements').size, badgeCount, 'a second device does not duplicate badges');
    assert.equal(table('programs').size, 1, 'signing in elsewhere does not create a second plan');
    await other.close();
  });

  await check('sign out clears this device', async () => {
    await page.goto(`${APP}/profile`);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('dialog', { name: 'Sign out?' }).getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('heading', { name: /Simple training/ }).waitFor();
    const left = await page.evaluate(async () => {
      const req = indexedDB.open('forme');
      const dbh = await new Promise((r) => (req.onsuccess = () => r(req.result)));
      const tx = dbh.transaction(['workout_sessions', 'session_sets'], 'readonly');
      const count = (n) => new Promise((r) => (tx.objectStore(n).count().onsuccess = (e) => r(e.target.result)));
      return (await count('workout_sessions')) + (await count('session_sets'));
    });
    assert.equal(left, 0);
  });

  await check('a screen that fails to load shows a calm recovery message', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.route(`${MOCK}/**`, mock);
    await ctx.route('**/assets/Timeline-*.js', (r) => r.abort('internetdisconnected'));
    const p3 = await ctx.newPage();
    await p3.goto(`${APP}/login`);
    await p3.getByLabel('Email').fill('e2e@example.com');
    await p3.getByLabel('Password').fill('correct-horse-battery');
    await p3.getByRole('button', { name: 'Sign in' }).click();
    await p3.getByRole('heading', { name: /Sam/ }).waitFor();
    await p3.goto(`${APP}/timeline`);
    await p3.getByRole('alert').getByText("This screen couldn't load").waitFor();
    assert.equal(await p3.getByText(/at \w+ \(|TypeError|stack/i).count(), 0, 'no technical details shown');
    await p3.screenshot({ path: `${OUT}28-error.png` });
    await p3.getByRole('button', { name: 'Go home' }).click();
    await p3.getByRole('heading', { name: /Sam/ }).waitFor();
    await ctx.close();
  });

  await check('account deletion says so when the server function is not deployed', async () => {
    await page.goto(`${APP}/login`);
    await page.getByLabel('Email').fill('e2e@example.com');
    await page.getByLabel('Password').fill('correct-horse-battery');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('heading', { name: /Sam/ }).waitFor();
    await page.goto(`${APP}/profile`);
    await page.getByRole('button', { name: 'Delete account' }).click();
    const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
    const confirmBtn = dialog.getByRole('button', { name: 'Delete account permanently' });
    assert.ok(await confirmBtn.isDisabled(), 'disabled until DELETE is typed');
    await dialog.getByLabel('Type DELETE to confirm').fill('delete');
    assert.ok(await confirmBtn.isDisabled(), 'must be exactly DELETE');
    await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
    await shot('29-delete');
    await confirmBtn.click();
    await dialog.getByText('Account deletion is not set up on the server yet. Nothing was deleted.').waitFor();
    assert.ok(table('workout_sessions').size === 2, 'nothing deleted');
  });

  await check('account deletion removes the account on the server and this device', async () => {
    deleteDeployed = true;
    const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
    await dialog.getByRole('button', { name: 'Delete account permanently' }).click();
    await page.getByRole('heading', { name: /Simple training/ }).waitFor();
    const left = [...store.values()].reduce((n, t) => n + [...t.values()].filter((r) => r.user_id === USER_ID).length, 0);
    assert.equal(left, 0, 'no rows left on the server');
    const local = await page.evaluate(async () => {
      const req = indexedDB.open('forme');
      const dbh = await new Promise((r) => (req.onsuccess = () => r(req.result)));
      const names = [...dbh.objectStoreNames];
      const tx = dbh.transaction(names, 'readonly');
      const counts = await Promise.all(names.map((n) => new Promise((r) => (tx.objectStore(n).count().onsuccess = (e) => r(e.target.result)))));
      return counts.reduce((a, b) => a + b, 0);
    });
    assert.equal(local, 0, 'nothing left on this device');
  });

  await check('a new version waits for the user, then updates on tap', async () => {
    await page.goto(APP);
    await page.getByRole('heading', { name: /Simple training/ }).waitFor();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    assert.equal(await page.getByText('A new version of FORME is ready.').count(), 0);
    // "Deploy" a new version: any change to sw.js makes the browser install it.
    appendFileSync(new URL('../dist-e2e/sw.js', import.meta.url), `\n// e2e update ${Date.now()}\n`);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.getByText('A new version of FORME is ready.').waitFor({ timeout: 15000 });
    await shot('30-update');
    const before = await page.evaluate(() => navigator.serviceWorker.controller.scriptURL + performance.timeOrigin);
    await page.getByRole('button', { name: 'Update' }).click();
    await page.waitForFunction((b) => navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL + performance.timeOrigin !== b, before, { timeout: 15000 });
    await page.getByRole('heading', { name: /Simple training/ }).waitFor();
    assert.equal(await page.getByText('A new version of FORME is ready.').count(), 0, 'banner gone after updating');
  });

  assert.deepEqual(errors, [], `no page errors: ${errors.join('\n')}`);
  console.log(`\nALL ${step} E2E CHECKS PASSED. Screenshots: e2e/artifacts/`);
} catch (e) {
  await shot('failure').catch(() => {});
  console.error('\nE2E FAILED:', e.message);
  if (errors.length) console.error('Page errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  stopServer();
}
