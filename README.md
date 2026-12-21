# FORME

**Simple training. Meaningful progress.** A minimalist, offline-first fitness PWA: plan your week, log every set in the gym, and come back to training at your own pace.

## Status

| Phase | Scope | Status |
|---|---|---|
| 1 | Auth, dashboard, planner, live gym mode, exercise library, workout history | **Built and tested** (see "What is tested") |
| 2 | Analytics and charts, personal-record board, journal, recovery check-ins | **Built and tested** |
| 3 | Smart Coach, full Comeback Mode coaching, weekly reports, achievements | Not started; the Comeback *plan* (8 weeks, eased-in sets) is built |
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
   This creates the tables, Row Level Security policies and the 40-exercise library.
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

## What is tested

- **Unit (46 tests):** sync upload order, retries, rejected rows, edits made during an upload, paging, last-write-wins, no duplicates; the Comeback plan (max 4 days, equipment, eased-in sets); records; units; dates; weekly analytics, exercise trends, records board, sets per muscle; recovery trends and advice; one check-in per day across devices.
- **Database (26 checks):** each user sees and changes only their own rows; anonymous access is refused; rows cannot be attached to another user's data; duplicate set slots are refused; account deletion removes everything.
- **End to end (19 checks):** sign-up → onboarding → plan uploads → start a workout → log sets → reload → offline logging and offline reload → finish offline → back online, everything uploads exactly once → history → units → a second workout prefilled from last time sets a record → charts, table view and records board → recovery check-in and advice (one row per day) → journal entry linked to a workout → a second device downloads everything → sign-out clears the device.

**Not tested here:** a real Supabase project. Auth was exercised against a mock that mirrors Supabase's API. After step 3 above, sign up once by hand to confirm email delivery and redirect URLs.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how storage and sync work.
