-- Nutrition & Body Metrics, and the AI food scanner.
--
-- Same security and sync model as the initial schema: RLS on every table,
-- owner-only policies with (select auth.uid()), explicit grants, client-made
-- uuids, client updated_at (last write wins), server synced_at cursor, soft
-- deletes. All new profile columns are nullable so rows written by older
-- app versions stay valid.

-- ---------------------------------------------------------------------------
-- Body details on the profile (used only to estimate energy and protein)
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column height_cm      real check (height_cm is null or height_cm between 100 and 250),
  add column birth_year     smallint check (birth_year is null or birth_year between 1900 and 2100),
  add column sex            text check (sex is null or sex in ('male','female')),
  add column activity       text check (activity is null or activity in ('low','moderate','high')),
  add column nutrition_goal text check (nutrition_goal is null or nutrition_goal in ('build','maintain','lose','energy')),
  -- Pregnant, breastfeeding, or told by a doctor to follow a specific diet:
  -- the app then shows no calorie targets, only balanced-plate guidance.
  add column nutrition_caution boolean not null default false;

comment on column public.profiles.nutrition_goal is
  'build = small surplus, maintain, lose = small gap never below resting energy, energy = no numbers. Null until set up.';

-- ---------------------------------------------------------------------------
-- Body weight: one row per day. id is derived from (user, day) on the
-- device, so two devices logging the same day offline write the same row.
-- ---------------------------------------------------------------------------
create table public.body_weights (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  kg         real not null check (kg between 20 and 400),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Food log and meal plan. planned = true is a meal planned for that day and
-- not eaten yet; logging it flips planned to false.
-- ---------------------------------------------------------------------------
create table public.food_entries (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  meal       text not null check (meal in ('breakfast','lunch','dinner','snack')),
  name       text not null check (char_length(name) between 1 and 120),
  amount     text not null default '' check (char_length(amount) <= 80),
  servings   real not null default 1 check (servings > 0 and servings <= 20),
  kcal       real not null check (kcal between 0 and 10000),
  protein_g  real not null default 0 check (protein_g between 0 and 1000),
  carbs_g    real not null default 0 check (carbs_g between 0 and 1000),
  fat_g      real not null default 0 check (fat_g between 0 and 1000),
  source     text not null check (source in ('food','quick','scan','meal')),
  food_key   text check (food_key is null or char_length(food_key) <= 60),
  planned    boolean not null default false,
  -- Scan details (foods seen, ranges, confidence): small JSON, no photo.
  detail     jsonb check (detail is null or (jsonb_typeof(detail) = 'object' and pg_column_size(detail) <= 8192)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Water: one row per drink, so two devices never overwrite each other.
-- ---------------------------------------------------------------------------
create table public.water_logs (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  ml         smallint not null check (ml between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Saved meals: a confirmed scan or a set of foods, re-logged in one tap.
-- ---------------------------------------------------------------------------
create table public.saved_meals (
  id           uuid primary key,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  meal         text check (meal is null or meal in ('breakfast','lunch','dinner','snack')),
  items        jsonb not null check (jsonb_typeof(items) = 'array' and pg_column_size(items) <= 8192),
  kcal         real not null check (kcal between 0 and 10000),
  protein_g    real not null default 0 check (protein_g between 0 and 1000),
  carbs_g      real not null default 0 check (carbs_g between 0 and 1000),
  fat_g        real not null default 0 check (fat_g between 0 and 1000),
  last_used_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  synced_at    timestamptz not null default now()
);

create index body_weights_day_idx  on public.body_weights (user_id, day);
create index food_entries_day_idx  on public.food_entries (user_id, day);
create index water_logs_day_idx    on public.water_logs (user_id, day);

do $$
declare
  t text;
begin
  foreach t in array array['body_weights','food_entries','water_logs','saved_meals']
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

-- ---------------------------------------------------------------------------
-- Food scanner usage, for the daily limit. Written only by the scan-food
-- function with the service role; users cannot read or write it. No photo
-- and no result is stored here, only the time of each scan.
-- ---------------------------------------------------------------------------
create table public.food_scans (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index food_scans_user_time_idx on public.food_scans (user_id, created_at);

alter table public.food_scans enable row level security;
revoke all on table public.food_scans from anon, authenticated;
grant select, insert, delete on table public.food_scans to service_role;
grant usage on sequence public.food_scans_id_seq to service_role;
