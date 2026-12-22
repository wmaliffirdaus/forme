# Architecture

## Shape

- **Vite + React 19 + TypeScript + Tailwind 4**, a single-page PWA (`vite-plugin-pwa`, Workbox). No server of our own; Supabase provides auth and Postgres.
- **Local-first data.** Every screen reads from IndexedDB (Dexie, via `useLiveQuery`). Nothing waits for the network, so the gym works with no signal.
- **Supabase** stores the same rows, protected by Row Level Security. The browser uses only the publishable key.

```
screens ──read──▶ IndexedDB (Dexie) ◀──merge── SyncEngine ──pull──▶ Supabase
   │                    ▲                          │
   └──write (repo.ts)───┴── row + outbox entry ────┴──upsert──▶ Supabase
```

## Writing data (`src/lib/repo.ts`)

`saveRows` stores the row **and** an outbox entry in one IndexedDB transaction, so a change is never saved without being queued (or the reverse). The outbox is keyed by `table:id`: only the latest edit of a row is kept. Each edit gets a fresh `rev`, so an upload only clears the entry if no newer edit replaced it meanwhile.

Deletes are soft (`deleted_at`), so they sync like any other edit.

## Sync (`src/lib/sync.ts`, `src/lib/syncStatus.ts`)

- **Upload:** tables in parent → child order (`SYNC_ORDER`), batches of 200, `upsert` on `id`. Ids are UUIDs made on the device, so a retried upload updates the same row: **no duplicates**. Errors that a retry cannot fix (constraint violations, RLS refusals) are retried row by row; rejected rows are set aside and shown on the Profile screen, and the rest continue. Network errors stop the run, and it retries later.
- **Download:** per table, rows with `synced_at` after a saved cursor, in pages of 500. `synced_at` is set by a database trigger with `clock_timestamp()` (the client never sends it), and each pull starts 5 minutes before the cursor to catch slow transactions. Merge rule: a row with a pending local edit is skipped (the local edit uploads and wins); otherwise the newer `updated_at` wins.
- **When:** at start, when the device comes online, 1.5 s after a local write, every minute, and when the app is hidden. One run at a time.
- **First sign-in on a device:** the app downloads before showing anything, so it can tell a new account from an existing one and never builds a second plan. If that first download fails, it asks the user to connect once.
- **Account switch / sign-out:** local data belongs to one user (`meta.owner`). Signing in as someone else, or signing out, clears the device. Sign-out warns when changes have not uploaded yet.

## Database (`supabase/migrations`)

- Every user table has `user_id` defaulting to `auth.uid()`, RLS enabled, and four policies `to authenticated` using `(select auth.uid()) = user_id` (update has both `using` and `with check`).
- Table privileges are explicit: revoked from `anon` and `authenticated`, then granted to `authenticated` only.
- Children reference parents with composite `(id, user_id)` foreign keys, so a row cannot be attached to another user's data even with a guessed id.
- `session_sets` has a partial unique index on `(session_id, exercise_position, set_number)` for live rows.
- The exercise library is read-only for users; its rows are generated from `src/data/exercises.ts` (`npm run gen:seed`) so ids always match the app.

## Live gym mode (`src/screens/LiveGym.tsx`, `src/lib/session.ts`)

- Starting a workout writes a `workout_sessions` row (`in_progress`) and a plan snapshot (kept on the device), so swaps, skips and added exercises survive reloads without changing the saved plan. Only one session can be in progress; starting again resumes it.
- Each **Log set** is one `saveRows` call: saved instantly, synced later.
- The rest timer is stored as an end time, so it survives reloads and backgrounding.
- Starting weights: the plan's weight, else the last weight used, else empty. A Comeback plan uses at most 2 sets per exercise in weeks 1–2 and never raises volume automatically.
- A personal record means beating the previous best (more weight, or the same weight for more reps). The first time an exercise is logged is not called a record.

## Progress, recovery and journal (Phase 2)

- **Analytics** (`src/domain/analytics.ts`) are pure functions over logged sets of completed sessions: weekly workouts / sets / volume (empty weeks count as zero), top-set trend per exercise, sets per muscle (last 4 weeks), and a records board dated by when each record was first reached. Estimated one-rep max is only computed for 1–12 reps. Bodyweight exercises trend by reps.
- **Charts** use Recharts, one series in lime, hairline grid, bars ≤ 24 px with rounded ends, a hover tooltip and a "Show as table" view on every chart. The chart library loads only with the Progress and Recovery screens.
- **Recovery check-ins:** one per day. The row id is derived from the user and the date (SHA-256 → UUID), so two devices checking in offline write the same row instead of breaking the one-per-day rule. Advice is conservative and rule-based: very sore or exhausted → recovery day; moderately sore, low energy or under 6 h sleep → go lighter; otherwise ready. It never suggests training through pain, and it says to get sharp or joint pain checked.
- **Journal:** free text, energy 1–5, tags, and an optional link to a workout from the same day.
- Consistency is shown as "weeks trained out of 8", never as a broken streak.

## Goal projection

`/progress/goal` is the direction screen: choose a fitness direction, see it as a 3D figure, and follow the logged habits it depends on. Rules are in `src/domain/direction.ts`; the figure is in `src/figure/` (see `docs/FIGURES.md`). The choice is stored in `profiles.goals` as `[direction]`, or `[own words, what to track]`. The viewer and figures (about 0.4 MB) are not precached: they download when the screen first opens and are then kept in the `figures` cache. `/progress/goal/estimate` is the full projection described below.

`src/domain/projection.ts` holds the rules and `src/screens/Projection.tsx` renders them. It needs 4 workouts in 3 different weeks, always shows a range, and never predicts muscle gain or body shape. Rules and sources: `docs/superpowers/specs/2026-12-22-goal-projection-design.md`.

## Coach, comeback, reports and achievements (Phase 3)

- All rules are pure functions in `src/domain/` (`coach.ts`, `report.ts`, `achievements.ts`, comeback parts of `program.ts`) with unit tests. Screens only render their output.
- **Assessment:** stored on the programme as `programs.assessment` (nullable JSON, ≤ 2 KB, checked in the database). Saving it later from `/comeback` swaps any plan exercise that loads a protected area and resets that exercise's weight; it never adds sets or weight.
- **Coach safety rules:** increases need two complete sessions at the same weight, good recovery (no soreness ≥ 4 or energy ≤ 2 in the last 3 days) and, in a comeback, the Build phase. A session where less than half the planned exercises were logged is not used as evidence that an exercise was skipped. Suggestions are applied only by a tap; dismissed ones are remembered on the device (`meta` table, last 200).
- **Achievements:** stored in `user_achievements` with a row id derived from user and key (SHA-256 → UUID), so two offline devices earning the same badge write the same row; the database also enforces one row per `(user_id, key)`. Badges are only added, never removed, even if the workout behind them is later deleted.

## Security, privacy and updates (Phase 4)

- **Headers** come from one file, `security-headers.mjs`. It generates `public/_headers` (Netlify, Cloudflare Pages) and `vercel.json`, and the local preview server uses it too, so the end-to-end tests run under the real Content-Security-Policy. A unit test fails if the deploy files drift.
- **Account deletion** is the Edge Function `supabase/functions/delete-account`. The handler (`handler.ts`) is plain TypeScript with its rules unit-tested; `index.ts` wires it to Supabase. It reads the user from the verified access token, never from the request body, needs `{"confirm":"DELETE"}`, accepts only POST, can restrict origins (`ALLOWED_ORIGINS`), and returns generic errors. Deleting the auth user cascades through every user table.
- **Export** writes every synced table from IndexedDB (not the outbox or internal metadata) to a JSON file in the browser; nothing is sent anywhere.
- **Service worker** uses `registerType: 'prompt'`: an update is downloaded, then waits for the user's tap (`UpdateBanner`). Open apps check for updates hourly.
- **Error boundary** around all screens; it resets when the user navigates elsewhere.

## Known limits

- The first download is about 122 KB gzipped, mostly `supabase-js`, React and React Router. Replacing `supabase-js` with its auth, database and functions sub-packages was measured and saved only 3 KB, so it was not kept. The chart chunk (about 125 KB gzipped) loads only on Progress and Recovery. Everything is precached for offline use.
- `npm audit` reports 4 moderate advisories in `workbox-build` → `minimatch`. They affect the build tool only (`npm audit --omit=dev` is clean). The suggested fix downgrades the PWA plugin, so it was not applied. `npm audit signatures` could not be run in the build environment (its network blocks Sigstore); run it locally.
- Session tokens are kept in `localStorage` by `supabase-js` (the standard for a browser-only app). The strict CSP is the main defence against a script reading them. Signing out or deleting the account clears them and all local data.
- Reminders / push notifications are not built.
- The Smart Coach is deliberately rule-based. An LLM-based coach would need a server-side function, a paid API key and care with health data; it is not built.
