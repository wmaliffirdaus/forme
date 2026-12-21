// End-to-end check in real Chromium against a production build.
// Supabase (auth + REST) is replaced by an in-memory mock, so this proves the
// app's own behaviour: sign-up, onboarding, logging, reload, offline, sync.
// It does NOT prove the real Supabase project: test that by hand (README).
//
// Run: npm run test:e2e
import { createRequire } from 'node:module';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const MOCK = 'http://127.0.0.1:54399';
const PORT = 4179;
const APP = `http://localhost:${PORT}`;
const OUT = new URL('./artifacts/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- build + serve
execSync('npx vite build --outDir dist-e2e --emptyOutDir --minify false', {
  stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: MOCK, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e_mock', VITE_ENABLE_GOOGLE: 'false' }
});
const server = spawn('npx', ['vite', 'preview', '--outDir', 'dist-e2e', '--port', String(PORT), '--strictPort'], { stdio: 'pipe', detached: true });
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
await context.route(`${MOCK}/**`, mock);
const page = await context.newPage();
const errors = [];
await context.addInitScript(() => {
  const show = (r) => { try { return r instanceof Error ? `${r.name}: ${r.message}\n${r.stack}` : `${typeof r} ${JSON.stringify(r)} ${String(r)}`; } catch { return String(r); } };
  window.addEventListener('unhandledrejection', (e) => console.error('[unhandledrejection]', show(e.reason)));
  window.addEventListener('error', (e) => console.error('[error]', e.message, show(e.error)));
});
page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
page.on('console', (m) => m.type() === 'error' && !/internetdisconnected|Failed to fetch|ERR_INTERNET/i.test(m.text()) && errors.push(`${m.text()} @ ${JSON.stringify(m.location())} ${m.args().length}`));

let step = 0;
async function check(name, fn) {
  step += 1;
  process.stdout.write(`${String(step).padStart(2)}. ${name} … `);
  await fn();
  console.log('ok');
}
const shot = (name) => page.screenshot({ path: `${OUT}${name}.png` });
const waitFor = async (pred, ms = 10000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await pred()) return;
    await page.waitForTimeout(100);
  }
  throw new Error('timed out waiting for condition');
};

try {
  await check('signed-out visitor lands on Welcome', async () => {
    await page.goto(APP);
    await page.getByRole('heading', { name: /Simple training/ }).waitFor();
    await shot('01-welcome');
  });

  await check('register validates input, then creates the account', async () => {
    await page.getByRole('link', { name: 'Create account' }).click();
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByText('Enter your name.').waitFor();
    await page.getByLabel('Name').fill('Sam');
    await page.getByLabel('Email').fill('e2e@example.com');
    await page.getByLabel('Password').fill('correct-horse-battery');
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
    await page.getByRole('link', { name: 'Exercises' }).click();
    await page.getByPlaceholder('Search exercises').fill('goblet');
    await page.getByRole('button', { name: /Goblet squat/ }).click();
    await page.getByRole('heading', { name: 'Goblet squat' }).waitFor();
    await page.getByText('How to do it').waitFor();
    await shot('06-exercise');
    await page.getByRole('button', { name: 'Back' }).click();
  });

  let sessionUrl = '';
  await check('start a workout and log a set', async () => {
    await page.getByRole('link', { name: 'Workout' }).click();
    await page.getByRole('button', { name: /^Start / }).first().click();
    await page.waitForURL(/\/live\//);
    sessionUrl = page.url();
    await page.getByText('Set 1 of 2').waitFor(); // week 1 of a comeback plan: 2 sets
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
    await page.getByRole('heading', { name: 'Your journey' }).waitFor();
    await page.getByText('Started the Gym Comeback').waitFor();
    await page.getByRole('link', { name: /First workout/ }).waitFor();
    await page.getByText('Personal record: Goblet squat').waitFor();
    const titles = await page.locator('ol li p.font-semibold').allTextContents();
    assert.equal(titles.at(-1), 'Started the Gym Comeback', 'oldest event last');
    await shot('23-timeline');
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
