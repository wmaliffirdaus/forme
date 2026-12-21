import { describe, expect, it } from 'vitest';
import { EXERCISES, EXERCISE_BY_ID, exerciseBySlug } from '../src/data/exercises';
import {
  TEMPLATES, availableAlternatives, buildComebackProgram, chooseExercise, programWeek, setsForWeek
} from '../src/domain/program';
import { bestSet, isPersonalRecord, previousPerformance, sessionsThisWeek, summariseSets } from '../src/domain/history';
import { formatWeight, fromDisplay, stepWeight, toDisplay } from '../src/lib/units';
import { daysBetween, formatClock, parseLocalDate, startOfWeek } from '../src/lib/dates';
import type { Profile, SessionSet, WorkoutSession } from '../src/domain/types';

const USER = '11111111-1111-1111-1111-111111111111';
const TS = '2026-12-01T00:00:00.000Z';

function profile(extra: Partial<Profile> = {}): Profile {
  return {
    id: USER, user_id: USER, created_at: TS, updated_at: TS, deleted_at: null, display_name: 'Test',
    experience: 'returning', goals: ['strength'], equipment: ['dumbbells', 'machines', 'cables'],
    training_days: [1, 4, 6], units: 'kg', theme: 'dark', reminders: false, onboarded: true, ...extra
  };
}

describe('exercise library', () => {
  it('has unique ids and slugs, and every alternative exists', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
    expect(new Set(EXERCISES.map((e) => e.slug)).size).toBe(EXERCISES.length);
    for (const e of EXERCISES) for (const a of e.alternatives) expect(() => exerciseBySlug(a)).not.toThrow();
  });

  it('every template uses library exercises', () => {
    for (const t of Object.values(TEMPLATES)) for (const s of t.slugs) expect(() => exerciseBySlug(s)).not.toThrow();
  });
});

describe('equipment substitution', () => {
  it('keeps an exercise the user can do', () => {
    expect(chooseExercise('lat-pulldown', ['machines', 'cables']).slug).toBe('lat-pulldown');
  });

  it('swaps to something the user can do with bodyweight only', () => {
    const e = chooseExercise('lat-pulldown', []);
    expect(e.equipment).toBe('bodyweight');
  });

  it('only offers alternatives the user has equipment for', () => {
    const alts = availableAlternatives(exerciseBySlug('dumbbell-bench-press'), ['dumbbells']);
    expect(alts.length).toBeGreaterThan(0);
    for (const a of alts) expect(['dumbbells', 'bodyweight']).toContain(a.equipment);
  });
});

describe('Gym Comeback programme', () => {
  it('builds one workout per training day with empty weights', () => {
    const built = buildComebackProgram(profile(), '2026-12-21');
    expect(built.program.kind).toBe('comeback');
    expect(built.program.total_weeks).toBe(8);
    expect(built.workouts.map((w) => w.weekday)).toEqual([1, 4, 6]);
    expect(built.exercises.every((x) => x.weight_kg === null)).toBe(true);
    const ids = new Set(built.workouts.map((w) => w.id));
    expect(built.exercises.every((x) => ids.has(x.program_workout_id))).toBe(true);
  });

  it('never schedules more than four gym days', () => {
    const built = buildComebackProgram(profile({ training_days: [0, 1, 2, 3, 4, 5, 6] }), '2026-12-21');
    expect(built.workouts).toHaveLength(4);
    expect(built.program.days_per_week).toBe(4);
  });

  it('only uses equipment the user has', () => {
    const built = buildComebackProgram(profile({ equipment: ['dumbbells'] }), '2026-12-21');
    for (const x of built.exercises) {
      expect(['dumbbells', 'bodyweight']).toContain(EXERCISE_BY_ID.get(x.exercise_id)!.equipment);
    }
  });

  it('eases in with two sets for two weeks and never adds sets', () => {
    expect(setsForWeek(3, { kind: 'comeback' }, 1)).toBe(2);
    expect(setsForWeek(3, { kind: 'comeback' }, 2)).toBe(2);
    expect(setsForWeek(3, { kind: 'comeback' }, 3)).toBe(3);
    expect(setsForWeek(3, { kind: 'custom' }, 1)).toBe(3);
    expect(setsForWeek(1, { kind: 'comeback' }, 1)).toBe(1);
  });

  it('counts programme weeks from the start date, within 1–8', () => {
    const p = { start_date: '2026-12-21', total_weeks: 8 };
    expect(programWeek(p, parseLocalDate('2026-12-21'))).toBe(1);
    expect(programWeek(p, parseLocalDate('2026-12-27'))).toBe(1);
    expect(programWeek(p, parseLocalDate('2026-12-28'))).toBe(2);
    expect(programWeek(p, parseLocalDate('2027-06-01'))).toBe(8);
    expect(programWeek(p, parseLocalDate('2026-12-01'))).toBe(1);
  });
});

describe('workout history', () => {
  const BENCH = exerciseBySlug('dumbbell-bench-press').id;
  const sess = (id: string, started: string, status: WorkoutSession['status'] = 'completed'): WorkoutSession => ({
    id, user_id: USER, created_at: TS, updated_at: TS, deleted_at: null, program_id: null, program_workout_id: null,
    name: 'W', status, started_at: started, ended_at: null, duration_seconds: null, notes: null
  });
  const set = (id: string, sessionId: string, n: number, w: number, reps: number, extra: Partial<SessionSet> = {}): SessionSet => ({
    id, user_id: USER, created_at: TS, updated_at: TS, deleted_at: null, session_id: sessionId, exercise_id: BENCH,
    exercise_position: 0, set_number: n, weight_kg: w, reps, completed_at: TS, ...extra
  });
  const sessions = [sess('a', '2026-12-14T10:00:00Z'), sess('b', '2026-12-17T10:00:00Z'), sess('live', '2026-12-21T10:00:00Z', 'in_progress')];
  const sets = [
    set('1', 'a', 1, 40, 8), set('2', 'a', 2, 40, 8),
    set('3', 'b', 1, 42.5, 6), set('4', 'b', 2, 40, 7), set('5', 'b', 3, 45, 3, { deleted_at: TS }),
    set('6', 'live', 1, 50, 5)
  ];

  it('finds the most recent completed session, ignoring the live one and deleted sets', () => {
    const prev = previousPerformance(BENCH, sets, sessions, 'live');
    expect(prev?.sessionId).toBe('b');
    expect(prev?.sets).toEqual([{ weight_kg: 42.5, reps: 6 }, { weight_kg: 40, reps: 7 }]);
  });

  it('finds the best set and detects records', () => {
    const best = bestSet(BENCH, sets, sessions, 'live');
    expect(best).toEqual({ weight_kg: 42.5, reps: 6 });
    expect(isPersonalRecord(45, 1, best)).toBe(true);
    expect(isPersonalRecord(42.5, 7, best)).toBe(true);
    expect(isPersonalRecord(42.5, 6, best)).toBe(false);
    expect(isPersonalRecord(40, 12, best)).toBe(false);
    expect(isPersonalRecord(20, 10, null)).toBe(false);
  });

  it('summarises sets', () => {
    const f = (kg: number) => formatWeight(kg, 'kg');
    expect(summariseSets([{ weight_kg: 40, reps: 8 }, { weight_kg: 40, reps: 8 }], f)).toBe('2 × 8 at 40 kg');
    expect(summariseSets([{ weight_kg: 42.5, reps: 6 }, { weight_kg: 40, reps: 7 }], f)).toBe('42.5 kg × 6, 40 kg × 7');
  });

  it('counts completed sessions this week only', () => {
    const week = sessionsThisWeek(sessions, new Date('2026-12-18T12:00:00Z'));
    expect(week.map((s) => s.id)).toEqual(['a', 'b']);
  });
});

describe('units', () => {
  it('stores kilograms and converts only for display', () => {
    expect(toDisplay(40, 'kg')).toBe(40);
    expect(toDisplay(40, 'lb')).toBe(88.2);
    expect(fromDisplay(100, 'lb')).toBe(45.36);
    expect(formatWeight(42.5, 'kg')).toBe('42.5 kg');
  });

  it('steps by 2.5 kg or 5 lb and snaps to the grid', () => {
    expect(stepWeight(40, 1, 'kg')).toBe(42.5);
    expect(stepWeight(41, 1, 'kg')).toBe(42.5);
    expect(stepWeight(41, -1, 'kg')).toBe(40);
    expect(stepWeight(0, -1, 'kg')).toBe(0);
    expect(toDisplay(stepWeight(40, 1, 'lb'), 'lb')).toBe(90);
    expect(toDisplay(stepWeight(fromDisplay(90, 'lb'), 1, 'lb'), 'lb')).toBe(95);
  });
});

describe('dates', () => {
  it('starts weeks on Monday', () => {
    expect(startOfWeek(parseLocalDate('2026-12-27')).getDate()).toBe(21);
    expect(startOfWeek(parseLocalDate('2026-12-21')).getDate()).toBe(21);
    expect(daysBetween(parseLocalDate('2026-12-21'), parseLocalDate('2027-01-04'))).toBe(14);
  });

  it('formats the timer', () => {
    expect(formatClock(75)).toBe('1:15');
    expect(formatClock(3725)).toBe('1:02:05');
  });
});
