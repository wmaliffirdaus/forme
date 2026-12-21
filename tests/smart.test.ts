import { beforeEach, describe, expect, it } from 'vitest';
import { assessComeback, buildComebackProgram, comebackPhases, currentPhase, PROTECT_AVOID, setsForWeek } from '../src/domain/program';
import { coachRecommendations, type CoachInput } from '../src/domain/coach';
import { weeklyReport } from '../src/domain/report';
import { evaluateAchievements, recordEvents, weeklyChallenge, type AchievementData } from '../src/domain/achievements';
import { EXERCISE_BY_ID, exerciseBySlug } from '../src/data/exercises';
import { recordAchievements } from '../src/lib/smart';
import { clearLocalData, db } from '../src/lib/db';
import { parseLocalDate } from '../src/lib/dates';
import type { Profile, ProgramExercise, RecoveryCheckin, SessionSet, WorkoutSession } from '../src/domain/types';

const USER = '44444444-4444-4444-4444-444444444444';
const TS = '2026-11-01T00:00:00.000Z';
const profile: Profile = {
  id: USER, user_id: USER, created_at: TS, updated_at: TS, deleted_at: null, display_name: 'T',
  experience: 'returning', goals: [], equipment: ['dumbbells', 'machines', 'cables', 'barbells'],
  training_days: [1, 4], units: 'kg', theme: 'dark', reminders: false, onboarded: true
};

let n = 0;
const sess = (started: string, workoutId: string | null, programId: string | null, status: WorkoutSession['status'] = 'completed'): WorkoutSession => ({
  id: `s${++n}`, user_id: USER, created_at: started, updated_at: started, deleted_at: null, program_id: programId,
  program_workout_id: workoutId, name: 'W', status, started_at: started, ended_at: null, duration_seconds: 3000, notes: null
});
const sets = (s: WorkoutSession, exerciseId: string, w: number, reps: number[]): SessionSet[] =>
  reps.map((r, i) => ({
    id: `${s.id}-${exerciseId}-${i}`, user_id: USER, created_at: s.started_at, updated_at: s.started_at, deleted_at: null,
    session_id: s.id, exercise_id: exerciseId, exercise_position: 0, set_number: i + 1, weight_kg: w, reps: r, completed_at: s.started_at
  }));
const checkin = (day: string, energy: number, soreness: number, sleep = 480): RecoveryCheckin => ({
  id: day, user_id: USER, created_at: `${day}T08:00:00.000Z`, updated_at: TS, deleted_at: null, day, kind: 'daily', session_id: null,
  energy, soreness, mood: null, sleep_minutes: sleep, water_glasses: null, note: null
});

describe('comeback assessment', () => {
  it('sets a longer ease-in for longer breaks and low activity', () => {
    expect(assessComeback({ away: 'over_year', activity: 'some', protect: [] }).ease_weeks).toBe(3);
    expect(assessComeback({ away: '3_to_12_months', activity: 'low', protect: [] }).ease_weeks).toBe(3);
    expect(assessComeback({ away: '3_to_12_months', activity: 'some', protect: [] }).ease_weeks).toBe(2);
    expect(assessComeback({ away: 'under_3_months', activity: 'active', protect: [] }).ease_weeks).toBe(1);
  });

  it('leaves out exercises for protected areas, with no repeats in a workout', () => {
    const a = assessComeback({ away: 'over_year', activity: 'low', protect: ['knees', 'lower_back', 'shoulders'] });
    const built = buildComebackProgram({ ...profile, experience: 'experienced', training_days: [1, 2, 4, 6] }, '2026-12-21', a);
    const banned = new Set([...PROTECT_AVOID.knees, ...PROTECT_AVOID.lower_back, ...PROTECT_AVOID.shoulders]);
    expect(built.program.assessment?.ease_weeks).toBe(3);
    for (const w of built.workouts) {
      const slugs = built.exercises.filter((e) => e.program_workout_id === w.id).map((e) => EXERCISE_BY_ID.get(e.exercise_id)!.slug);
      for (const s of slugs) expect(banned.has(s)).toBe(false);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });

  it('eases in for as many weeks as the assessment says', () => {
    const program = { kind: 'comeback' as const, assessment: assessComeback({ away: 'over_year', activity: 'low', protect: [] }) };
    expect([1, 2, 3, 4].map((w) => setsForWeek(3, program, w))).toEqual([2, 2, 2, 3]);
  });

  it('splits 8 weeks into Return, Rebuild and Build', () => {
    const p = { total_weeks: 8, start_date: '2026-12-21', assessment: assessComeback({ away: 'over_year', activity: 'low', protect: [] }) };
    expect(comebackPhases(p).map((x) => x.weeks)).toEqual([[1, 3], [4, 4], [5, 8]]);
    expect(currentPhase(p, parseLocalDate('2027-01-18')).name).toBe('Build');
    const d = { ...p, assessment: null };
    expect(comebackPhases(d).map((x) => x.weeks)).toEqual([[1, 2], [3, 4], [5, 8]]);
  });
});

describe('smart coach', () => {
  const built = buildComebackProgram(profile, '2026-11-02'); // Monday; week 8 starts 21 Dec
  const workout = built.workouts[0]!;
  const rows = built.exercises.filter((e) => e.program_workout_id === workout.id);
  const first = rows[0]!;
  const exercisesByWorkout = new Map<string, ProgramExercise[]>(built.workouts.map((w) => [w.id, built.exercises.filter((e) => e.program_workout_id === w.id)]));
  const base = (over: Partial<CoachInput>): CoachInput => ({
    profile, program: built.program, workouts: built.workouts, exercisesByWorkout, sessions: [], sets: [], checkins: [], today: new Date('2026-12-22T12:00:00Z'), ...over
  });
  const twoGood = () => {
    const a = sess('2026-12-14T10:00:00Z', workout.id, built.program.id);
    const b = sess('2026-12-17T10:00:00Z', workout.id, built.program.id);
    const allEx = (s: WorkoutSession, w: number, reps: number) => rows.flatMap((r) => sets(s, r.exercise_id, w, Array(r.sets).fill(reps)));
    return { sessions: [a, b], sets: [...allEx(a, 20, first.reps), ...allEx(b, 20, first.reps)] };
  };

  it('starts new users gently', () => {
    expect(coachRecommendations(base({})).map((r) => r.kind)).toEqual(['start']);
  });

  it('suggests one small step after two complete sessions, and never applies it itself', () => {
    const recs = coachRecommendations(base(twoGood()));
    const p = recs.filter((r) => r.kind === 'progress');
    expect(p.length).toBeGreaterThan(0);
    expect(p.length).toBeLessThanOrEqual(3);
    expect(p[0]!.action).toMatchObject({ type: 'set_weight', weightKg: 22.5 });
    expect(rows[0]!.weight_kg).toBeNull(); // the plan is untouched
  });

  it('does not suggest increases while recovery is poor', () => {
    const recs = coachRecommendations(base({ ...twoGood(), checkins: [checkin('2026-12-22', 2, 4)] }));
    expect(recs.some((r) => r.kind === 'progress')).toBe(false);
    expect(recs[0]!.kind).toBe('recovery');
    expect(recs[0]!.why.toLowerCase()).toContain('pain');
  });

  it('does not suggest increases before the Build phase of a comeback', () => {
    const recs = coachRecommendations(base({ ...twoGood(), today: new Date('2026-11-18T12:00:00Z') }));
    expect(recs.some((r) => r.kind === 'progress')).toBe(false);
  });

  it('suggests going lighter when reps fall well short twice', () => {
    const a = sess('2026-12-14T10:00:00Z', workout.id, built.program.id);
    const b = sess('2026-12-17T10:00:00Z', workout.id, built.program.id);
    const data = { sessions: [a, b], sets: [...sets(a, first.exercise_id, 30, [5, 4, 4]), ...sets(b, first.exercise_id, 30, [5, 4, 3])] };
    const ease = coachRecommendations(base(data)).find((r) => r.kind === 'ease')!;
    expect(ease.action).toMatchObject({ type: 'set_weight', weightKg: 27.5 });
  });

  it('offers an alternative for an exercise skipped twice', () => {
    const a = sess('2026-12-14T10:00:00Z', workout.id, built.program.id);
    const b = sess('2026-12-17T10:00:00Z', workout.id, built.program.id);
    const others = rows.slice(1);
    const data = { sessions: [a, b], sets: [a, b].flatMap((s) => others.flatMap((r) => sets(s, r.exercise_id, 10, [10]))) };
    const alt = coachRecommendations(base(data)).find((r) => r.kind === 'alternative')!;
    expect(alt.action).toMatchObject({ type: 'swap', programExerciseId: first.id });
  });

  it('does not call exercises skipped when workouts were ended early', () => {
    const a = sess('2026-12-14T10:00:00Z', workout.id, built.program.id);
    const b = sess('2026-12-17T10:00:00Z', workout.id, built.program.id);
    const only = rows[1]!;
    const data = { sessions: [a, b], sets: [a, b].flatMap((s) => sets(s, only.exercise_id, 10, [10])) };
    expect(coachRecommendations(base(data)).filter((r) => r.kind === 'alternative')).toEqual([]);
  });

  it('welcomes users back after a break, without pressure', () => {
    const a = sess('2026-12-01T10:00:00Z', workout.id, built.program.id);
    const r = coachRecommendations(base({ sessions: [a], sets: sets(a, first.exercise_id, 20, [10]) })).find((x) => x.kind === 'return')!;
    expect(r.body).toContain('2 sets');
  });

  it('suggests a smaller plan when two weeks fall short of it, kindly', () => {
    const fourDays = { ...built, workouts: built.workouts.map((w, i) => ({ ...w, weekday: [1, 2, 4, 6][i] ?? 5 })) };
    const extra = [...fourDays.workouts, { ...fourDays.workouts[0]!, id: 'w-extra', weekday: 3 }];
    const a = sess('2026-12-08T10:00:00Z', workout.id, built.program.id);
    const b = sess('2026-12-15T10:00:00Z', workout.id, built.program.id);
    const recs = coachRecommendations(base({ workouts: extra, sessions: [a, b], sets: [...sets(a, first.exercise_id, 20, [10]), ...sets(b, first.exercise_id, 20, [10])] }));
    const c = recs.find((r) => r.kind === 'consistency')!;
    expect(c.title).toBe('Plan 2 days a week for now');
    expect(c.body).not.toMatch(/fail|miss/i);
  });
});

describe('weekly report', () => {
  it('summarises the week from the records', () => {
    const bench = exerciseBySlug('dumbbell-bench-press').id;
    const a = sess('2026-12-08T10:00:00Z', null, null);
    const b = sess('2026-12-15T10:00:00Z', null, null);
    const c = sess('2026-12-17T10:00:00Z', null, null);
    const r = weeklyReport(new Date('2026-12-16T12:00:00Z'), {
      sessions: [a, b, c],
      sets: [...sets(a, bench, 20, [10]), ...sets(b, bench, 22.5, [8, 8]), ...sets(c, exerciseBySlug('plank').id, 0, [30])],
      checkins: [checkin('2026-12-15', 4, 2, 400), checkin('2026-12-16', 3, 4, 380)],
      workouts: [], program: null
    });
    expect(r.workouts).toBe(2);
    expect(r.totalSets).toBe(3);
    expect(r.improvements).toEqual([{ exerciseId: bench, beforeKg: 20, afterKg: 22.5 }]);
    expect(r.firsts).toEqual([exerciseBySlug('plank').id]);
    expect(r.activeWeeksOf4).toBe(2);
    expect(r.recovery).toMatchObject({ days: 2, energy: 3.5, soreness: 3, sleepHours: 6.5 });
    expect(r.suggestions.some((s) => s.includes('6.5 hours'))).toBe(true);
  });
});

describe('achievements', () => {
  const bench = exerciseBySlug('dumbbell-bench-press').id;
  const data = (sessions: WorkoutSession[], ss: SessionSet[], extra: Partial<AchievementData> = {}): AchievementData =>
    ({ sessions, sets: ss, checkins: [], journal: [], program: null, workouts: [], ...extra });

  it('counts weeks trained without requiring a streak', () => {
    const s = ['2026-11-02', '2026-11-23', '2026-12-14', '2026-12-15'].map((d) => sess(`${d}T10:00:00Z`, null, null));
    const res = evaluateAchievements(data(s, []));
    expect(res.find((a) => a.key === 'weeks_2')!.earnedAt).toBe('2026-11-23T10:00:00Z');
    expect(res.find((a) => a.key === 'weeks_4')!.current).toBe(3);
    expect(res.find((a) => a.key === 'workouts_1')!.earnedAt).toBe('2026-11-02T10:00:00Z');
  });

  it('counts a record only when a previous best is beaten', () => {
    const a = sess('2026-12-01T10:00:00Z', null, null);
    const b = sess('2026-12-04T10:00:00Z', null, null);
    const ev = recordEvents([a, b], [...sets(a, bench, 20, [10, 10]), ...sets(b, bench, 20, [11]), ...sets(b, bench, 22.5, [8])]);
    expect(ev.map((e) => [Number(e.set.weight_kg), e.set.reps])).toEqual([[20, 11], [22.5, 8]]);
  });

  it('sets a weekly challenge no bigger than the plan', () => {
    const workouts = [{ weekday: 1, deleted_at: null }, { weekday: 4, deleted_at: null }] as never[];
    for (const day of ['2026-12-21', '2026-12-28', '2027-01-04']) {
      const c = weeklyChallenge(parseLocalDate(day), data([], [], { workouts }));
      expect(c.target).toBeLessThanOrEqual(3);
      if (c.key.endsWith(':train')) expect(c.target).toBe(2);
    }
  });

  describe('saving', () => {
    beforeEach(() => clearLocalData());
    it('stores each badge once, with the same id on every device', async () => {
      const s = sess('2026-12-01T10:00:00Z', null, null);
      await db.workout_sessions.put(s);
      const first = await recordAchievements(USER, new Date('2026-12-02T10:00:00Z'));
      expect(first.map((a) => a.key)).toContain('workouts_1');
      expect(await recordAchievements(USER, new Date('2026-12-02T10:00:00Z'))).toEqual([]);
      const rows = await db.user_achievements.toArray();
      expect(rows.filter((r) => r.key === 'workouts_1')).toHaveLength(1);
      // Deleting the workout later does not take the badge away.
      await db.workout_sessions.update(s.id, { deleted_at: TS });
      await recordAchievements(USER, new Date('2026-12-02T10:00:00Z'));
      expect((await db.user_achievements.toArray()).some((r) => r.key === 'workouts_1')).toBe(true);
    });
  });
});
