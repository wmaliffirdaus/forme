# FORME

**Simple training. Meaningful progress.** A minimalist, offline-first fitness PWA: plan your week, log every set in the gym, and come back to training at your own pace.

## Status

| Phase | Scope | Status |
|---|---|---|
| 1 | Auth, dashboard, planner, live gym mode, exercise library, workout history | **Built and tested** (see "What is tested") |
| 2 | Analytics and charts, personal-record board, journal, recovery check-ins | **Built and tested** |
| 3 | Smart Coach, Gym Comeback Mode, weekly reports, achievements, comeback timeline | **Built and tested** (the coach is rule-based, see below) |
| 4 | Offline hardening, performance, install prompt, security and full testing | Partly done: offline logging and sync, PWA install, RLS tests |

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

To deploy, run `npm run build` and serve `dist/` from any static host with a single-page-app fallback to `index.html` (Netlify, Vercel, Cloudflare Pages). HTTPS is required for installation and the service worker.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and production build (with service worker) |
| `npm test` | Unit tests (programme builder, units, history, sync engine) |
| `npm run test:db` | Applies the migrations to a throwaway local PostgreSQL and checks every RLS rule |
| `npm run test:e2e` | Builds the app and runs it in Chromium against an in-memory Supabase mock |
| `npm run gen:seed` | Regenerates the exercise seed migration from `src/data/exercises.ts` |
| `npm run gen:icons` | Renders the PWA icons from `public/favicon.svg` |

## Phase 3 features

- **Gym Comeback Mode** (`/comeback`): a 3-question fitness check (time away, daily activity, areas to take care of) sets a 1–3 week easy start and leaves out exercises that load a protected area. The 8 weeks run in three phases: Return (2 sets, find comfortable weights), Rebuild (full plan, same weights), Build (small increases, only when earned). Weeks off are fine; nothing resets.
- **Smart Coach** (`/coach`, top tip on Home): **rule-based, not AI.** It runs on the device, costs nothing per use, works offline and is predictable. It reads your own workouts and check-ins and suggests one small step at a time: a slightly heavier weight or 2 more reps after two complete sessions (only in the Build phase, and never while recovery looks poor), a lighter weight after two sessions well short of target, an alternative for an exercise skipped twice, fewer planned days when the plan is not fitting your week, and a tip for a muscle group you haven't trained. Every tip has a "Why?" explanation. **Nothing changes until you tap the button.** It is not medical advice.
- **Weekly report** (`/report`): workouts vs plan, sets, exercises, strength changes, recovery averages and suggestions for next week; browse earlier weeks.
- **Achievements** (`/achievements`): 19 badges (workout milestones, training in different weeks, personal records, comeback, check-ins and journal) and a rotating weekly challenge. Badges are never taken away, missed days never cost anything, and there are no streaks to break.
- **Timeline** (`/timeline`): programme start, first workout, badges, personal records and completed challenges, by month.

## What is tested

- **Unit (64 tests):** sync upload order, retries, rejected rows, edits made during an upload, paging, last-write-wins, no duplicates; the Comeback plan (max 4 days, equipment, eased-in sets); records; units; dates; weekly analytics, exercise trends, records board, sets per muscle; recovery trends and advice; one check-in per day across devices; the comeback assessment, protected areas and phases; every coach rule (including: no increases while recovery is poor or before the Build phase, and no "skipped" verdict from workouts ended early); the weekly report; achievements, records and challenges; badges saved once.
- **Database (32 checks):** each user sees and changes only their own rows; anonymous access is refused; rows cannot be attached to another user's data; duplicate set slots are refused; the comeback assessment must be a small JSON object; one badge per user per key; account deletion removes everything.
- **End to end (25 checks):** sign-up → onboarding with the fitness check (assessment saved, protected-shoulder exercises left out) → plan uploads → start a workout → log sets → reload → offline logging and offline reload → finish offline, first badges shown → back online, everything uploads exactly once → history → units → a second workout prefilled from last time sets a record → charts, table view and records board → recovery check-in and advice (one row per day) → journal entry linked to a workout → Smart Coach (explains itself, changes nothing on its own, no increases in the Return phase) → Gym Comeback screen → weekly report and week navigation → achievements (earned, locked, weekly challenge, no duplicates) → timeline → a second device downloads everything without duplicating badges → sign-out clears the device.

**Not tested here:** a real Supabase project. Auth was exercised against a mock that mirrors Supabase's API. After step 3 above, sign up once by hand to confirm email delivery and redirect URLs.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how storage and sync work.
