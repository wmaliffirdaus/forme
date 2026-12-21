import { describe, expect, it } from 'vitest';
import {
  activeWeeks, estimatedOneRepMax, exerciseHistory, loggedExercises, personalRecords, recoveryAdvice, recoveryTrend, setsPerMuscle, weeklySummary
} from '../src/domain/analytics';
import { exerciseBySlug } from '../src/data/exercises';
import { dailyCheckinId, saveDailyCheckin } from '../src/lib/wellbeing';
import { db } from '../src/lib/db';
import type { RecoveryCheckin, SessionSet, WorkoutSession } from '../src/domain/types';

const USER = '33333333-3333-3333-3333-333333333333';
const TS = '2026-12-01T00:00:00.000Z';
const BENCH = exerciseBySlug('dumbbell-bench-press').id;
const SQUAT = exerciseBySlug('goblet-squat').id;

const sess = (id: string, started: string, status: WorkoutSession['status'] = 'completed', mins = 45): WorkoutSession => ({
  id, user_id: USER, created_at: TS, updated_at: TS, deleted_at: null, program_id: null, program_workout_id: null,
  name: 'W', status, started_at: started, ended_at: null, duration_seconds: mins * 60, notes: null
});
const set = (id: string, sessionId: string, ex: string, w: number, reps: number, n = 1): SessionSet => ({
  id, user_id: USER, created_at: TS, updated_at: TS, deleted_at: null, session_id: sessionId, exercise_id: ex,
  exercise_position: 0, set_number: n, weight_kg: w, reps, completed_at: TS
});

// Monday 7, Thursday 10, Monday 21 December 2026; one discarded session.
const sessions = [
  sess('a', '2026-12-07T10:00:00Z'), sess('b', '2026-12-10T10:00:00Z'), sess('c', '2026-12-21T09:00:00Z'), sess('x', '2026-12-20T10:00:00Z', 'discarded')
];
const sets = [
  set('1', 'a', BENCH, 20, 10), set('2', 'a', BENCH, 20, 10, 2), set('3', 'a', SQUAT, 16, 10),
  set('4', 'b', BENCH, 22.5, 8), set('5', 'b', BENCH, 22.5, 9, 2),
  set('6', 'c', BENCH, 22.5, 9), set('7', 'x', BENCH, 100, 5)
];
const today = new Date('2026-12-21T12:00:00Z');

describe('analytics', () => {
  it('estimates a one-rep max only where it is meaningful', () => {
    expect(estimatedOneRepMax(100, 1)).toBe(100);
    expect(estimatedOneRepMax(60, 10)).toBe(80);
    expect(estimatedOneRepMax(40, 15)).toBeNull();
    expect(estimatedOneRepMax(0, 8)).toBeNull();
  });

  it('summarises weeks, counting empty weeks as zero and ignoring discarded sessions', () => {
    const w = weeklySummary(sessions, sets, today, 4);
    expect(w.map((x) => x.workouts)).toEqual([0, 2, 0, 1]); // weeks of 30 Nov, 7, 14 and 21 Dec
  });

  it('puts sessions in the right calendar week', () => {
    const w = weeklySummary(sessions, sets, today, 3);
    // Weeks starting 7, 14 and 21 December.
    expect(w.map((x) => x.start.getDate())).toEqual([7, 14, 21]);
    expect(w.map((x) => x.workouts)).toEqual([2, 0, 1]);
    expect(w[0]!.sets).toBe(5);
    expect(w[0]!.volumeKg).toBe(Math.round(20 * 10 * 2 + 16 * 10 + 22.5 * 8 + 22.5 * 9)); // whole kg
    expect(activeWeeks(w)).toBe(2);
  });

  it('tracks one exercise across sessions', () => {
    const h = exerciseHistory(BENCH, sessions, sets);
    expect(h.map((p) => p.sessionId)).toEqual(['a', 'b', 'c']);
    expect(h[1]).toMatchObject({ topWeightKg: 22.5, topReps: 9, sets: 2 });
    expect(h[1]!.oneRepMax).toBe(29.3);
  });

  it('lists logged exercises, most recent first', () => {
    expect(loggedExercises(sessions, sets).map((e) => e.exerciseId)).toEqual([BENCH, SQUAT]);
  });

  it('dates a record by when it was first reached', () => {
    const prs = personalRecords(sessions, sets, today);
    const bench = prs.find((p) => p.exerciseId === BENCH)!;
    expect(bench).toMatchObject({ weightKg: 22.5, reps: 9, sessionId: 'b', recent: true });
    expect(prs.find((p) => p.exerciseId === SQUAT)!.recent).toBe(false);
  });

  it('counts sets per muscle since a date', () => {
    expect(setsPerMuscle(sessions, sets, new Date('2026-12-08T00:00:00Z'))).toEqual([{ muscle: 'chest', sets: 3 }]);
  });
});

describe('recovery', () => {
  const c = (day: string, energy: number | null, soreness: number | null, sleep: number | null): RecoveryCheckin => ({
    id: day, user_id: USER, created_at: TS, updated_at: TS, deleted_at: null, day, kind: 'daily', session_id: null,
    energy, soreness, mood: null, sleep_minutes: sleep, water_glasses: null, note: null
  });

  it('builds a day-by-day trend with gaps left empty', () => {
    const t = recoveryTrend([c('2026-12-20', 4, 2, 450), c('2026-12-21', 3, 3, null)], today, 3);
    expect(t.map((d) => d.day)).toEqual(['2026-12-19', '2026-12-20', '2026-12-21']);
    expect(t[0]!.energy).toBeNull();
    expect(t[1]!.sleepHours).toBe(7.5);
  });

  it('advises rest when very sore or exhausted, and never pushes', () => {
    expect(recoveryAdvice(c('d', 3, 4, 480))!.level).toBe('rest');
    expect(recoveryAdvice(c('d', 1, 1, 480))!.level).toBe('rest');
    expect(recoveryAdvice(c('d', 4, 3, 480))!.level).toBe('easy');
    expect(recoveryAdvice(c('d', 4, 1, 300))!.level).toBe('easy');
    expect(recoveryAdvice(c('d', 4, 1, 480))!.level).toBe('ready');
    expect(recoveryAdvice(null)).toBeNull();
    for (const a of [recoveryAdvice(c('d', 3, 4, 480)), recoveryAdvice(c('d', 4, 3, 480))]) {
      expect(a!.body.toLowerCase()).toMatch(/pain|hurt/);
    }
  });

  it('gives a day the same check-in id on every device', async () => {
    const a = await dailyCheckinId(USER, '2026-12-21');
    expect(a).toBe(await dailyCheckinId(USER, '2026-12-21'));
    expect(a).not.toBe(await dailyCheckinId(USER, '2026-12-22'));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('updates today\'s check-in instead of adding a second one', async () => {
    await saveDailyCheckin(USER, '2026-12-21', { energy: 3, soreness: 2, mood: null, sleep_minutes: 420, water_glasses: null, note: '' });
    await saveDailyCheckin(USER, '2026-12-21', { energy: 4, soreness: 2, mood: 4, sleep_minutes: 420, water_glasses: 6, note: ' ok ' });
    const all = await db.recovery_checkins.toArray();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ energy: 4, note: 'ok', kind: 'daily' });
  });
});
