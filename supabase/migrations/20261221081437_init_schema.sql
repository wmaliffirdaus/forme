-- FORME initial schema.
--
-- Security model
--   * Every table lives in the exposed `public` schema, so every table has RLS
--     enabled AND explicit grants. Default grants are revoked first so the
--     schema is safe whether or not "Automatically expose new tables" is on.
--   * Ownership is a `user_id` column checked with (select auth.uid()).
--     Policies use `to authenticated` plus an ownership predicate; never
--     auth.role() or user_metadata.
--   * Child rows reference their parent through a composite (id, user_id)
--     foreign key, so a row can never be attached to another user's parent.
--   * Helper functions live in the unexposed `private` schema and are
--     SECURITY INVOKER.
--
-- Sync model
--   * Row ids are generated on the device (uuid), so retried uploads are
--     idempotent upserts and can never create duplicate records.
--   * `updated_at` is set by the client (last-write-wins). `synced_at` is set
--     by the server on every write and is the cursor devices pull from.
--   * Rows are soft-deleted with `deleted_at` so deletions sync too.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.touch_synced_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- clock_timestamp(), not now(): rows written in one transaction get distinct
  -- values, so a paged pull can never stop in the middle of a tie.
  new.synced_at := clock_timestamp();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Exercise library (read-only reference data, seeded by a later migration)
-- ---------------------------------------------------------------------------
create table public.exercises (
  id           uuid primary key,
  slug         text not null unique,
  name         text not null check (char_length(name) between 1 and 80),
  muscle       text not null check (muscle in ('chest','back','shoulders','biceps','triceps','legs','glutes','core')),
  secondary    text[] not null default '{}',
  equipment    text not null check (equipment in ('dumbbells','barbells','machines','cables','bodyweight')),
  steps        text[] not null default '{}',
  cues         text[] not null default '{}',
  mistakes     text[] not null default '{}',
  alternatives text[] not null default '{}',
  beginner     boolean not null default true,
  media_url    text,
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Profiles (one row per user; id = auth user id)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  display_name  text not null default '' check (char_length(display_name) <= 60),
  experience    text not null default 'returning' check (experience in ('new','returning','experienced')),
  goals         text[] not null default '{}',
  equipment     text[] not null default '{dumbbells,barbells,machines,cables,bodyweight}',
  training_days smallint[] not null default '{1,4,6}',
  units         text not null default 'kg' check (units in ('kg','lb')),
  theme         text not null default 'dark' check (theme in ('dark','system')),
  reminders     boolean not null default true,
  onboarded     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  synced_at     timestamptz not null default now(),
  constraint profiles_id_is_user check (id = user_id)
);

-- ---------------------------------------------------------------------------
-- Programmes and their planned workouts
-- ---------------------------------------------------------------------------
create table public.programs (
  id            uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 60),
  kind          text not null default 'custom' check (kind in ('comeback','custom')),
  goal          text,
  days_per_week smallint not null check (days_per_week between 1 and 7),
  total_weeks   smallint not null default 8 check (total_weeks between 1 and 52),
  start_date    date not null,
  is_active     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  synced_at     timestamptz not null default now(),
  unique (id, user_id)
);

create table public.program_workouts (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id uuid not null,
  name       text not null check (char_length(name) between 1 and 60),
  category   text not null check (category in ('push','pull','legs','upper','lower','full')),
  weekday    smallint check (weekday between 0 and 6),
  position   smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at  timestamptz not null default now(),
  unique (id, user_id),
  foreign key (program_id, user_id) references public.programs (id, user_id) on delete cascade
);

create table public.program_exercises (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_workout_id uuid not null,
  exercise_id        uuid not null references public.exercises (id),
  position           smallint not null default 0,
  sets               smallint not null check (sets between 1 and 10),
  reps               smallint not null check (reps between 1 and 50),
  weight_kg          numeric(6,2) check (weight_kg >= 0),
  rest_seconds       smallint not null default 90 check (rest_seconds between 0 and 600),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  synced_at          timestamptz not null default now(),
  foreign key (program_workout_id, user_id) references public.program_workouts (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Logged workouts
-- ---------------------------------------------------------------------------
create table public.workout_sessions (
  id                 uuid primary key,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id         uuid,
  program_workout_id uuid,
  name               text not null check (char_length(name) between 1 and 60),
  status             text not null default 'in_progress' check (status in ('in_progress','completed','discarded')),
  started_at         timestamptz not null,
  ended_at           timestamptz,
  duration_seconds   integer check (duration_seconds >= 0),
  notes              text check (char_length(notes) <= 2000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  synced_at          timestamptz not null default now(),
  unique (id, user_id),
  check (ended_at is null or ended_at >= started_at),
  foreign key (program_id, user_id) references public.programs (id, user_id) on delete set null (program_id),
  foreign key (program_workout_id, user_id) references public.program_workouts (id, user_id) on delete set null (program_workout_id)
);

create table public.session_sets (
  id                uuid primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id        uuid not null,
  exercise_id       uuid not null references public.exercises (id),
  exercise_position smallint not null check (exercise_position >= 0),
  set_number        smallint not null check (set_number between 1 and 20),
  weight_kg         numeric(6,2) not null default 0 check (weight_kg >= 0),
  reps              smallint not null default 0 check (reps between 0 and 100),
  completed_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  synced_at         timestamptz not null default now(),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);

-- One live row per set slot: a set can be edited, never duplicated.
create unique index session_sets_one_per_slot
  on public.session_sets (session_id, exercise_position, set_number)
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Wellness, journal and achievements (used from Phase 2 and 3)
-- ---------------------------------------------------------------------------
create table public.recovery_checkins (
  id            uuid primary key,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day           date not null,
  kind          text not null default 'daily' check (kind in ('daily','pre_workout','post_workout')),
  session_id    uuid,
  energy        smallint check (energy between 1 and 5),
  soreness      smallint check (soreness between 1 and 5),
  mood          smallint check (mood between 1 and 5),
  sleep_minutes smallint check (sleep_minutes between 0 and 1440),
  water_glasses smallint check (water_glasses between 0 and 30),
  note          text check (char_length(note) <= 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  synced_at     timestamptz not null default now(),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete set null (session_id)
);

create unique index recovery_checkins_one_daily
  on public.recovery_checkins (user_id, day)
  where kind = 'daily' and deleted_at is null;

create table public.journal_entries (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  body       text not null check (char_length(body) between 1 and 5000),
  energy     smallint check (energy between 1 and 5),
  tags       text[] not null default '{}',
  session_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at  timestamptz not null default now(),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete set null (session_id)
);

create table public.user_achievements (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key        text not null check (char_length(key) between 1 and 60),
  earned_at  timestamptz not null,
  meta       jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at  timestamptz not null default now(),
  unique (user_id, key)
);

-- ---------------------------------------------------------------------------
-- Indexes for foreign keys and for the sync pull cursor
-- ---------------------------------------------------------------------------
create index program_workouts_program_idx  on public.program_workouts (program_id);
create index program_exercises_workout_idx on public.program_exercises (program_workout_id);
create index program_exercises_ex_idx      on public.program_exercises (exercise_id);
create index workout_sessions_program_idx  on public.workout_sessions (program_id);
create index workout_sessions_pw_idx       on public.workout_sessions (program_workout_id);
create index session_sets_session_idx      on public.session_sets (session_id);
create index session_sets_exercise_idx     on public.session_sets (user_id, exercise_id);
create index recovery_checkins_session_idx on public.recovery_checkins (session_id);
create index journal_entries_session_idx   on public.journal_entries (session_id);

-- ---------------------------------------------------------------------------
-- Triggers, RLS, policies and grants for every user-owned table
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles','programs','program_workouts','program_exercises',
    'workout_sessions','session_sets','recovery_checkins',
    'journal_entries','user_achievements'
  ]
  loop
    execute format('create index %1$s_sync_idx on public.%1$I (user_id, synced_at)', t);
    execute format(
      'create trigger touch_synced_at before insert or update on public.%I
         for each row execute function private.touch_synced_at()', t);

    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy "Owners read their rows" on public.%I for select to authenticated
         using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "Owners insert their rows" on public.%I for insert to authenticated
         with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "Owners update their rows" on public.%I for update to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "Owners delete their rows" on public.%I for delete to authenticated
         using ((select auth.uid()) = user_id)', t);

    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end;
$$;

-- The exercise library: any signed-in user may read it; nobody may change it
-- through the Data API.
alter table public.exercises enable row level security;
create policy "Signed-in users read the exercise library" on public.exercises
  for select to authenticated using (true);
revoke all on table public.exercises from anon, authenticated;
grant select on table public.exercises to authenticated;
grant select, insert, update, delete on table public.exercises to service_role;
