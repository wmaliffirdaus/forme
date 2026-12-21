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

## Known limits

- The main bundle is about 190 KB gzipped, mostly `supabase-js`. It could be split later.
- `npm audit` reports 4 moderate advisories in `workbox-build` → `minimatch`. They affect the build tool only, not the shipped app. The suggested fix downgrades the PWA plugin, so it was not applied.
- Self-service account deletion is not built (it needs a server-side function with the secret key).
