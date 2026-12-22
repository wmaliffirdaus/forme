# FORME

**Simple training. Meaningful progress.** A minimalist, offline-first fitness PWA: plan your week, log every set in the gym, and come back to training at your own pace.

## Status

| Phase | Scope | Status |
|---|---|---|
| 1 | Auth, dashboard, planner, live gym mode, exercise library, workout history | **Built and tested** (see "What is tested") |
| 2 | Analytics and charts, personal-record board, journal, recovery check-ins | **Built and tested** |
| 3 | Smart Coach, Gym Comeback Mode, weekly reports, achievements, comeback timeline | **Built and tested** (the coach is rule-based, see below) |
| 4 | Offline, performance, mobile layouts, PWA install, security testing, full functionality testing | **Built and tested** (see "Phase 4" below) |
| 5 | Nutrition & body metrics, AI food scanner | **Built and tested**, except the built-in food list (see "Nutrition" below) |

There is no fake data anywhere: every number on screen comes from what you log.

## Run it

You need Node 22.22+ and a Supabase project (the free plan is enough).

1. **Create the database.** In a terminal:
   ```bash
   npx supabase@3.7.0 login
   npx supabase@3.7.0 link <your-project-ref>
   npx supabase@3.7.0 db push --remote
   ```
   This creates the tables, Row Level Security policies and the 40-exercise library. Already set up an earlier version? Run `db push --remote` again: it applies only the new migrations (Phase 3 adds one column, `programs.assessment`).
2. **Configure the app.** Copy `.env.example` to `.env.local` and fill in:
   - `VITE_SUPABASE_URL`: Project Settings → API → Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: the **publishable** key (`sb_publishable_…`). Never use the secret / `service_role` key in the app.
3. **Auth settings** (Supabase dashboard → Authentication):
   - URL Configuration: set *Site URL* to where the app runs (e.g. `http://localhost:5173`) and add `<site>/reset-password` to *Redirect URLs*.
   - Email confirmation can stay on: the app shows a "check your email" step.
   - Google sign-in is optional: enable the Google provider, then set `VITE_ENABLE_GOOGLE=true`.
4. **Start:** `npm install` then `npm run dev`.

5. **Account deletion (one-off).** Deploy the Edge Function that lets users delete their own account:
   ```bash
   npx supabase@3.7.0 functions deploy delete-account
   npx supabase@3.7.0 secrets set ALLOWED_ORIGINS=https://your-app-domain   # optional but recommended
   ```
   Supabase gives the function its secret key at runtime; it is never in this repository or in the app. Until it is deployed, "Delete account" in the app says so and deletes nothing.

6. **AI food scanner (optional).** Deploy the scan function and give it an Anthropic API key:
   ```bash
   npx supabase@3.7.0 functions deploy scan-food
   npx supabase@3.7.0 secrets set ANTHROPIC_API_KEY=...        # from platform.claude.com → API keys
   npx supabase@3.7.0 secrets set SCAN_DAILY_LIMIT=20          # optional, scans per user per 24 h
   ```
   The key lives only in Supabase's function secrets, never in the app or this repository. Without it the scanner says it isn't available and everything else works.

**Deploy:** run `npm run build` and upload `dist/` to Netlify, Vercel or Cloudflare Pages. The security headers and the single-page-app fallback ship with the build (`public/_headers`, `public/_redirects`, `vercel.json`). HTTPS is required for installation and the service worker. If you use a Supabase custom domain, add it to `connect-src` in `security-headers.mjs` and run `npm run gen:headers`.

## Deploy with only a phone

No terminal needed: GitHub runs the Supabase commands, and Vercel builds the app.

1. **Supabase** (supabase.com in your phone's browser): create a project and note its database password. Copy the **Project ID** (Project Settings → General), the **Project URL** and the **publishable key** (Project Settings → API). Create a **personal access token** (Account → Access Tokens).
2. **GitHub secrets** (github.com in the browser → this repo → Settings → Secrets and variables → Actions → New repository secret): add `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_ID` and `SUPABASE_DB_PASSWORD`.
3. **Run the setup:** Actions tab → *Supabase deploy* → *Run workflow*. When it shows a green tick, the database and the delete-account and scan-food functions are ready.
4. **Vercel** (vercel.com, sign in with GitHub): Add New → Project → pick this repo → add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` → Deploy.
5. **Supabase → Authentication → URL Configuration:** set Site URL to your Vercel address and add `<address>/reset-password` to Redirect URLs. Optionally add the address as the `ALLOWED_ORIGINS` secret in GitHub and run the workflow again.

6. **Food scanner key (optional):** Supabase → Edge Functions → Secrets → add `ANTHROPIC_API_KEY` with a key from platform.claude.com (API keys). Never paste it anywhere else.

After that, every push redeploys the app, and changes under `supabase/` update the database.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and production build (with service worker) |
| `npm test` | Unit tests (sync, plans, coach, reports, achievements, security headers, account deletion) |
| `npm run test:db` | Applies the migrations to a throwaway local PostgreSQL and checks every RLS rule |
| `npm run test:e2e` | Builds the app and runs it in Chromium against an in-memory Supabase mock |
| `npm run gen:seed` | Regenerates the exercise seed migration from `src/data/exercises.ts` |
| `npm run gen:icons` | Renders the PWA icons from `public/favicon.svg` |
| `npm run gen:headers` | Regenerates the deploy header files from `security-headers.mjs` |

## Phase 3 features

- **Gym Comeback Mode** (`/comeback`): a 3-question fitness check (time away, daily activity, areas to take care of) sets a 1–3 week easy start and leaves out exercises that load a protected area. The 8 weeks run in three phases: Return (2 sets, find comfortable weights), Rebuild (full plan, same weights), Build (small increases, only when earned). Weeks off are fine; nothing resets.
- **Smart Coach** (`/coach`, top tip on Home): **rule-based, not AI.** It runs on the device, costs nothing per use, works offline and is predictable. It reads your own workouts and check-ins and suggests one small step at a time: a slightly heavier weight or 2 more reps after two complete sessions (only in the Build phase, and never while recovery looks poor), a lighter weight after two sessions well short of target, an alternative for an exercise skipped twice, fewer planned days when the plan is not fitting your week, and a tip for a muscle group you haven't trained. Every tip has a "Why?" explanation. **Nothing changes until you tap the button.** It is not medical advice.
- **Weekly report** (`/report`): workouts vs plan, sets, exercises, strength changes, recovery averages and suggestions for next week; browse earlier weeks.
- **Achievements** (`/achievements`): 19 badges (workout milestones, training in different weeks, personal records, comeback, check-ins and journal) and a rotating weekly challenge. Badges are never taken away, missed days never cost anything, and there are no streaks to break.
- **Timeline** (`/timeline`): programme start, first workout, badges, personal records and completed challenges, by month.

## Phase 4: quality, security and offline

- **Offline:** every screen is precached by the service worker and opens without a connection, even one never visited before; workouts, check-ins and journal entries save locally and upload once when back online. The browser is asked to keep storage persistent.
- **Updates:** a new version downloads in the background and waits. A banner offers "Update"; the app never reloads by itself, so nothing interrupts a set.
- **Install:** Profile offers "Install FORME" when the browser supports it (Chrome, Edge, Android), and shows the Share → Add to Home Screen steps on iPhone and iPad Safari. Hidden once installed.
- **Errors:** a screen that fails shows a plain message with Reload / Go home; no technical details are shown, and saved data is untouched.
- **Privacy:** "Download my data" (JSON of everything on the device) and "Delete account" (type DELETE; removes the account and all rows on the server, then clears the device).
- **Security:** strict Content-Security-Policy (no inline or eval script, only Supabase as an API, no framing), HSTS, nosniff, referrer and permissions policies; the build fails if a secret key or a source map would ship (`scripts/check-bundle.mjs`); row-level security tests; `npm audit --omit=dev` reports 0 vulnerabilities.
- **Performance** (Lighthouse 13.9, simulated mid-range phone on slow 4G, first visit): Performance 96–97, Accessibility 100, Best Practices 100, SEO 100; first paint 0.8 s, largest paint 2.7 s, no layout shift. The first download is about 122 KB gzipped; the Home screen, charts and other screens load on demand and are precached.

## Nutrition

The **Nutrition** tab replaces the Exercises tab; the exercise library is now a button on the Workout screen.

- **Today:** energy eaten against a personal range, protein / carbs / fat bars with ranges, water (+250 / +500 ml, +0.5 L on training days), meals with planned items, and a recovery tip after training.
- **Personal ranges** (`src/domain/nutrition.ts`): Mifflin-St Jeor resting energy × activity; build +250 kcal; lose fat gently at most −400 kcal (15%) and never below resting energy; protein 1.4–2.0 g/kg (1.6–2.2 when losing); fat 20–35%; carbs fill the rest. Water follows EFSA (2.0 / 2.5 L a day from all sources; about 80% from drinks). Sources are linked in the app (Progress → Body & goals).
- **No numbers mode:** choosing "Eat for energy", ticking "Hide calorie numbers", being under 18 or skipping the details shows balanced-plate guidance instead of calories.
- **AI food scanner:** photo → resized to 1280 px JPEG on the phone → `scan-food` Edge Function → Claude Opus 5.5 with a strict JSON schema. Results show low–high ranges and confidence per item, can be edited or removed, and adjusted by portion (½× to 2×). Unclear photos give guesses and manual entry, never invented numbers. Server-side fallbacks are on, so a safety-classifier false positive is retried on Anthropic's recommended fallback model. The photo isn't stored; only the time of each scan is kept, for the daily limit (default 20 per 24 hours).
- **Save as my meal:** a scanned meal can be saved and logged again in one tap (My meals, Recent), with no new scan.
- **Meal plan, weekly report, Body & goals:** plan the next 7 days and tap "Eaten"; weekly averages count only logged days; weight log with a 7-entry trend in kg or lb.

**Not finished:** the built-in food list (Malaysian dishes and basics). It will be filled only from the Malaysian Food Composition Database (MyFCD) and USDA FoodData Central with a source on each food; MyFCD was down for maintenance when this was built, so the list is empty and its food-group filters are hidden. Search covers your Recent foods and My meals meanwhile.

## Exercise demonstrations

Every one of the 40 exercises has an interactive 3D demonstration (`src/demo3d/`, see `docs/FIGURES.md`):

- **Movement:** a male or female figure does one rep at a real tempo with the equipment. Drag to turn, pinch to zoom, pick a camera, scrub, or stop at the start or finish.
- **Muscles:** main and helping muscles light up on the body. Tap one to see only that muscle.
- **Set-up:** each step moves the camera and marks the hands, feet or machine part it is about.
- **Mistakes:** the figure shows each common mistake next to the correct form, with the reason and the fix.

It is on the exercise screen, the live workout card and the (i) sheet. The 3D code and one figure (about 0.45 MB) download the first time and then work offline.

Phones that cannot show 3D get the 2D version:

- **A muscle map:** one line-art anatomical figure (front, side, back). Main muscles are solid lime, helping muscles light lime, the rest plain line art. Tap a muscle to see its name. The mapping is in `src/demo/muscles.ts` (main and helping muscles follow ExRx / NASM conventions).
- **An animated demonstration:** a 2D figure in the same style performing one rep at a real tempo, with the equipment (bench, cable, machine), the path of the movement, play/pause, replay, start and finish positions, a scrubber and half speed. Poses are solved with inverse kinematics so hands and feet stay on handles, floor and platforms (`src/demo/rig.ts`, `src/demo/specs.ts`, `src/demo/more.ts`).
- **Set-up notes:** position, hands, feet, movement and range, plus the existing cues and common mistakes.

The 2D version is drawn in SVG, so it works offline. A standalone design preview builds with `npx vite build -c vite.preview.config.ts`.

**Still not built:** workout reminders / push notifications (they need a push server and scheduled jobs); a light theme.

## What is tested

- **Unit (247 tests):** all 40 3D demonstrations on both figures (contact with the floor and equipment, reach, joint limits, mistakes that differ from the correct form); nutrition ranges, plate mode, totals, balance, weight trend and weekly report; the scan function (sign-in required, image type and size checked, daily limit without calling the model, failed scans given back, refusals shown as "not recognised", origin allowlist, model output clamped, schema closed); every exercise has a demonstration and a muscle mapping, no muscle is both main and helping, planted hands and feet never slide and limbs never stretch during a rep; sync upload order, retries, rejected rows, edits made during an upload, paging, last-write-wins, no duplicates; the Comeback plan (max 4 days, equipment, eased-in sets); records; units; dates; weekly analytics, exercise trends, records board, sets per muscle; recovery trends and advice; one check-in per day across devices; the comeback assessment, protected areas and phases; every coach rule (including: no increases while recovery is poor or before the Build phase, and no "skipped" verdict from workouts ended early); the weekly report; achievements, records and challenges; badges saved once; the account-deletion function (user taken from the verified token only, typed confirmation, POST only, origin allowlist, no internal errors leaked); security headers (no inline or eval script, no framing, deploy files in sync).
- **Database (50 checks):** nutrition rows are private to each user and range-checked (height, weight, meal, energy, scan detail size); nobody but the server can read or write the scan log; each user sees and changes only their own rows; anonymous access is refused; rows cannot be attached to another user's data; duplicate set slots are refused; the comeback assessment must be a small JSON object; one badge per user per key; deleting an account empties all 14 user tables.
- **End to end (47 checks):** the 3D demonstration (turning, cameras, muscles, set-up, mistakes, offline use, 2D version without 3D); nutrition setup in lb → personal ranges; water and quick add; scanning a meal (mocked function) with ranges, confidence, editing and Save as my meal; logging a saved meal again without a scan; an unclear photo; Body & goals weight log; meal plan and weekly report; plus the earlier flow: security headers served → sign-up → onboarding with the fitness check (assessment saved, protected-shoulder exercises left out) → plan uploads → exercise screen (muscle map, tap a muscle for its name, demonstration player) → start a workout → the (i) sheet shows the demonstration and muscles → log sets → reload → offline logging and offline reload → finish offline, first badges shown → back online, everything uploads exactly once → history → units → a second workout prefilled from last time sets a record → charts, table view and records board → recovery check-in and advice (one row per day) → journal entry linked to a workout → Smart Coach (explains itself, changes nothing on its own, no increases in the Return phase) → Gym Comeback screen → weekly report and week navigation → achievements (earned, locked, weekly challenge, no duplicates) → timeline → a second device downloads everything without duplicating badges → every screen at 390 px (axe accessibility scan: no serious or critical issues), 320 px, tablet and landscape (no sideways scrolling) with every internal link resolving → data export → install card → a second device, which also opens never-visited screens offline → sign-out clears the device → a screen that fails to load shows a recovery message → account deletion when the server function is missing (nothing deleted) and when it is deployed (server and device emptied) → a new version waits for the user's tap, then updates. The whole run is under the production Content-Security-Policy; any violation fails it.

**Not tested here:** a real Supabase project. Auth was exercised against a mock that mirrors Supabase's API. After step 3 above, sign up once by hand to confirm email delivery and redirect URLs.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how storage and sync work.
