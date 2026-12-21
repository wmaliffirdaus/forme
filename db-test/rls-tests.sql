-- Security and integrity tests for the FORME schema. Run by db-test/run.sh.
-- Every check raises an exception on failure, and psql stops at the first one.
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null

create schema tst;
grant usage on schema tst to anon, authenticated;

create function tst.expect_fail(q text, label text) returns void language plpgsql as $$
begin
  execute q;
  raise exception 'FAIL: "%" was allowed', label;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise notice 'ok   % (refused: %)', label, sqlerrm;
end $$;

create function tst.expect_count(q text, expected bigint, label text) returns void language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || q || ') s' into n;
  if n <> expected then raise exception 'FAIL: % expected % rows, got %', label, expected, n; end if;
  raise notice 'ok   % (% rows)', label, n;
end $$;

create function tst.expect_affected(q text, expected bigint, label text) returns void language plpgsql as $$
declare n bigint;
begin
  execute q;
  get diagnostics n = row_count;
  if n <> expected then raise exception 'FAIL: % expected % affected, got %', label, expected, n; end if;
  raise notice 'ok   % (% affected)', label, n;
end $$;

grant execute on all functions in schema tst to anon, authenticated;

insert into auth.users values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

-- ---------------------------------------------------------------- user A
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into public.profiles (id, display_name) values ('11111111-1111-1111-1111-111111111111', 'A');
insert into public.programs (id, name, days_per_week, start_date)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Gym Comeback', 3, '2026-12-14');
insert into public.program_workouts (id, program_id, name, category, weekday)
  values ('aaaaaaaa-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'Upper Body A', 'upper', 6);
insert into public.program_exercises (id, program_workout_id, exercise_id, sets, reps, weight_kg)
  values ('aaaaaaaa-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000002', '7566f035-c6c9-42df-859e-cd9350f6042a', 3, 8, 40);
insert into public.workout_sessions (id, program_id, program_workout_id, name, started_at)
  values ('aaaaaaaa-0000-0000-0000-000000000004', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 'Upper Body A', now());
insert into public.session_sets (id, session_id, exercise_id, exercise_position, set_number, weight_kg, reps, completed_at)
  values ('aaaaaaaa-0000-0000-0000-000000000005', 'aaaaaaaa-0000-0000-0000-000000000004', '7566f035-c6c9-42df-859e-cd9350f6042a', 0, 1, 40, 8, now());
select tst.expect_count('select 1 from public.session_sets', 1, 'A writes and reads their own workout');

select tst.expect_count('select 1 from public.exercises', 40, 'signed-in users read the exercise library');
select tst.expect_fail($q$insert into public.exercises (id, slug, name, muscle, equipment) values (gen_random_uuid(), 'x', 'x', 'chest', 'machines')$q$,
  'a user adding to the shared exercise library');
select tst.expect_fail($q$update public.exercises set name = 'hacked'$q$, 'a user editing the shared exercise library');

select tst.expect_fail($q$insert into public.programs (id, user_id, name, days_per_week, start_date)
  values (gen_random_uuid(), '22222222-2222-2222-2222-222222222222', 'x', 3, '2026-12-14')$q$,
  'A creating a row owned by B');

select tst.expect_fail($q$insert into public.session_sets (id, session_id, exercise_id, exercise_position, set_number)
  values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000004', '7566f035-c6c9-42df-859e-cd9350f6042a', 0, 1)$q$,
  'a duplicate of an existing set slot');

update public.session_sets set deleted_at = now() where id = 'aaaaaaaa-0000-0000-0000-000000000005';
insert into public.session_sets (id, session_id, exercise_id, exercise_position, set_number, weight_kg, reps)
  values ('aaaaaaaa-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000004', '7566f035-c6c9-42df-859e-cd9350f6042a', 0, 1, 42.5, 6);
select tst.expect_count('select 1 from public.session_sets where deleted_at is null', 1, 'a soft-deleted slot can be logged again');

-- Phase 3: comeback assessment and achievements
update public.programs set assessment = '{"away":"over_year","activity":"low","protect":["knees"],"ease_weeks":3}'
  where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select tst.expect_count($q$select 1 from public.programs where assessment->>'ease_weeks' = '3'$q$, 1, 'A stores a comeback assessment');
select tst.expect_fail($q$update public.programs set assessment = '[1,2]' where id = 'aaaaaaaa-0000-0000-0000-000000000001'$q$,
  'an assessment that is not an object');
select tst.expect_fail($q$update public.programs set assessment = jsonb_build_object('x', repeat('a', 5000)) where id = 'aaaaaaaa-0000-0000-0000-000000000001'$q$,
  'an oversized assessment');
insert into public.user_achievements (id, key, earned_at) values ('aaaaaaaa-0000-0000-0000-000000000010', 'first_workout', now());
insert into public.user_achievements (id, key, earned_at) values ('aaaaaaaa-0000-0000-0000-000000000010', 'first_workout', now())
  on conflict (id) do update set earned_at = excluded.earned_at;
select tst.expect_count('select 1 from public.user_achievements', 1, 'a re-uploaded achievement updates in place');
select tst.expect_fail($q$insert into public.user_achievements (id, key, earned_at) values (gen_random_uuid(), 'first_workout', now())$q$,
  'the same achievement twice under another id');

-- Phase 5: nutrition and body metrics
update public.profiles set height_cm = 175, sex = 'male', activity = 'moderate', nutrition_goal = 'maintain', birth_year = 1994;
select tst.expect_fail($q$update public.profiles set height_cm = 20$q$, 'an impossible height');
select tst.expect_fail($q$update public.profiles set nutrition_goal = 'starve'$q$, 'an unknown nutrition goal');
insert into public.body_weights (id, day, kg) values ('aaaaaaaa-0000-0000-0000-000000000020', '2026-12-21', 74.84);
select tst.expect_fail($q$insert into public.body_weights (id, day, kg) values (gen_random_uuid(), '2026-12-22', 5)$q$, 'an impossible body weight');
insert into public.food_entries (id, day, meal, name, amount, servings, kcal, protein_g, carbs_g, fat_g, source, planned, detail)
  values ('aaaaaaaa-0000-0000-0000-000000000021', '2026-12-21', 'lunch', 'Nasi lemak', '1 plate', 1, 650, 20, 85, 30, 'scan', false,
          '{"confidence":"medium","items":[]}');
select tst.expect_fail($q$insert into public.food_entries (id, day, meal, name, amount, servings, kcal, protein_g, carbs_g, fat_g, source, planned)
  values (gen_random_uuid(), '2026-12-21', 'brunch', 'x', '', 1, 1, 0, 0, 0, 'quick', false)$q$, 'an unknown meal');
select tst.expect_fail($q$insert into public.food_entries (id, day, meal, name, amount, servings, kcal, protein_g, carbs_g, fat_g, source, planned)
  values (gen_random_uuid(), '2026-12-21', 'lunch', 'x', '', 1, -5, 0, 0, 0, 'quick', false)$q$, 'negative energy');
select tst.expect_fail($q$update public.food_entries set detail = jsonb_build_object('x', repeat('a', 9000))$q$, 'an oversized scan detail');
insert into public.water_logs (id, day, ml) values ('aaaaaaaa-0000-0000-0000-000000000022', '2026-12-21', 250);
insert into public.saved_meals (id, name, meal, items, kcal, protein_g, carbs_g, fat_g, last_used_at)
  values ('aaaaaaaa-0000-0000-0000-000000000023', 'Nasi lemak set', 'lunch', '[]', 690, 21, 80, 32, now());
select tst.expect_fail($q$update public.saved_meals set items = '{"a":1}'$q$, 'saved meal items that are not a list');
select tst.expect_count('select 1 from public.food_entries', 1, 'A reads their own food log');
select tst.expect_fail('select * from public.food_scans', 'a user reading the scan log');
select tst.expect_fail($q$insert into public.food_scans (user_id) values ('11111111-1111-1111-1111-111111111111')$q$, 'a user writing the scan log');

-- Upsert of the same id (a retried sync) changes the row instead of duplicating it.
insert into public.session_sets (id, session_id, exercise_id, exercise_position, set_number, weight_kg, reps)
  values ('aaaaaaaa-0000-0000-0000-000000000006', 'aaaaaaaa-0000-0000-0000-000000000004', '7566f035-c6c9-42df-859e-cd9350f6042a', 0, 1, 45, 6)
  on conflict (id) do update set weight_kg = excluded.weight_kg;
select tst.expect_count($q$select 1 from public.session_sets where id = 'aaaaaaaa-0000-0000-0000-000000000006' and weight_kg = 45$q$, 1,
  'a retried upload updates in place');

-- synced_at moves forward on every write (the pull cursor).
create temp table t_before as select synced_at from public.programs;
select pg_sleep(0.01);
update public.programs set name = 'Gym Comeback 2';
select tst.expect_count('select 1 from public.programs p, t_before b where p.synced_at > b.synced_at', 1, 'synced_at advances on update');

-- ---------------------------------------------------------------- user B
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select tst.expect_count('select 1 from public.profiles', 0, 'B cannot see A''s profile');
select tst.expect_count('select 1 from public.programs', 0, 'B cannot see A''s programmes');
select tst.expect_count('select 1 from public.program_workouts', 0, 'B cannot see A''s planned workouts');
select tst.expect_count('select 1 from public.program_exercises', 0, 'B cannot see A''s planned exercises');
select tst.expect_count('select 1 from public.workout_sessions', 0, 'B cannot see A''s sessions');
select tst.expect_count('select 1 from public.session_sets', 0, 'B cannot see A''s sets');

select tst.expect_affected($q$update public.programs set name = 'mine now'$q$, 0, 'B updating A''s programme');
select tst.expect_affected($q$delete from public.workout_sessions$q$, 0, 'B deleting A''s sessions');

select tst.expect_fail($q$insert into public.session_sets (id, session_id, exercise_id, exercise_position, set_number)
  values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000004', '7566f035-c6c9-42df-859e-cd9350f6042a', 3, 1)$q$,
  'B attaching a set to A''s session');
select tst.expect_fail($q$insert into public.program_workouts (id, program_id, name, category)
  values (gen_random_uuid(), 'aaaaaaaa-0000-0000-0000-000000000001', 'x', 'full')$q$,
  'B attaching a workout to A''s programme');
select tst.expect_fail($q$insert into public.profiles (id) values ('11111111-1111-1111-1111-111111111111')$q$,
  'B creating a profile with A''s id');

insert into public.programs (id, name, days_per_week, start_date)
  values ('bbbbbbbb-0000-0000-0000-000000000001', 'B plan', 2, '2026-12-14');
select tst.expect_fail($q$update public.programs set user_id = '11111111-1111-1111-1111-111111111111'$q$,
  'B handing a row over to A');
select tst.expect_count('select 1 from public.user_achievements', 0, 'B cannot see A''s achievements');
select tst.expect_count('select 1 from public.body_weights', 0, 'B cannot see A''s weight');
select tst.expect_count('select 1 from public.food_entries', 0, 'B cannot see A''s food log');
select tst.expect_count('select 1 from public.water_logs', 0, 'B cannot see A''s water');
select tst.expect_count('select 1 from public.saved_meals', 0, 'B cannot see A''s saved meals');
select tst.expect_affected($q$update public.food_entries set kcal = 1$q$, 0, 'B editing A''s food log');

-- ---------------------------------------------------------------- anon
reset role;
set role anon;
select tst.expect_fail('select * from public.programs', 'anonymous read of programmes');
select tst.expect_fail('select * from public.session_sets', 'anonymous read of sets');
select tst.expect_fail('select * from public.exercises', 'anonymous read of the exercise library');
select tst.expect_fail('select * from public.food_entries', 'anonymous read of food logs');
select tst.expect_fail('select * from public.body_weights', 'anonymous read of body weights');
select tst.expect_fail($q$insert into public.profiles (id, user_id) values (gen_random_uuid(), gen_random_uuid())$q$, 'anonymous insert');

-- ---------------------------------------------------------------- deletion
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select tst.expect_count($q$select 1 from public.session_sets where user_id = '11111111-1111-1111-1111-111111111111'$q$, 0,
  'deleting an account removes all its data');
do $$
declare t text; n bigint; total bigint := 0; tables int := 0;
begin
  for t in select c.table_name from information_schema.columns c
           join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
           where c.table_schema = 'public' and c.column_name = 'user_id'
  loop
    execute format('select count(*) from public.%I where user_id = %L', t, '11111111-1111-1111-1111-111111111111') into n;
    total := total + n; tables := tables + 1;
  end loop;
  if tables < 9 or total <> 0 then
    raise exception 'account deletion left % rows across % user tables', total, tables;
  end if;
  raise notice 'ok   deleting an account empties all % user tables', tables;
end $$;

\o
\echo 'ALL DATABASE TESTS PASSED'
