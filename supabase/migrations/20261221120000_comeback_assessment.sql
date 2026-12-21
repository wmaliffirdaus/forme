-- Phase 3: the Gym Comeback initial assessment, stored with the programme it
-- shaped. Nullable, so rows written by older app versions stay valid.
alter table public.programs
  add column assessment jsonb
  check (assessment is null or (jsonb_typeof(assessment) = 'object' and pg_column_size(assessment) <= 2048));

comment on column public.programs.assessment is
  'Comeback assessment answers (time away, activity level, areas to protect, ease-in weeks).';

-- Achievements are written by the app with an id derived from (user, key),
-- so two devices unlocking the same badge offline write the same row.
comment on table public.user_achievements is
  'Badges earned by a user. id is derived from user_id + key on the client; unique (user_id, key) backs it up.';
