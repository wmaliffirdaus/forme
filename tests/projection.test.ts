import { describe, expect, it } from 'vitest';
import { focusOf, habitsOf, projectGoals, projectionSuggestions, type ProjectionInput } from '../src/domain/projection';
import { exerciseBySlug } from '../src/data/exercises';
import { addDays, localDate } from '../src/lib/dates';
import type { FoodEntry, RecoveryCheckin, SessionSet, WorkoutSession } from '../src/domain/types';

const today = new Date(2026, 11, 22, 18);
const U = 'u';
const base = { user_id: U, created_at: '', updated_at: '', deleted_at: null };
const at = (ago: number) => { const d = addDays(today, -ago); d.setHours(9); return d.toISOString(); };
const session = (ago: number, status: WorkoutSession['status'] = 'completed'): WorkoutSession => ({
  ...base, id: `s${ago}`, program_id: null, program_workout_id: null, name: 'W', status, started_at: at(ago), ended_at: null, duration_seconds: 1800, notes: null
});
const sets = (ago: number, slug: string, kg: number, reps = 8, n = 3): SessionSet[] => Array.from({ length: n }, (_, k) => ({
  ...base, id: `${ago}-${slug}-${k}`, session_id: `s${ago}`, exercise_id: exerciseBySlug(slug).id, exercise_position: 0, set_number: k + 1, weight_kg: kg, reps, completed_at: at(ago)
}));
const food = (ago: number, protein: number): FoodEntry => ({ ...base, id: `f${ago}`, day: localDate(addDays(today, -ago)), meal: 'lunch', name: 'x', amount: '', kcal: 1800, protein_g: protein, carbs_g: 0, fat_g: 0, source: 'quick', planned: false } as unknown as FoodEntry);
const check = (ago: number, sleep: number, soreness = 2): RecoveryCheckin => ({ ...base, id: `c${ago}`, day: localDate(addDays(today, -ago)), kind: 'daily', session_id: null, energy: 3, soreness, mood: null, sleep_minutes: sleep, water_glasses: null, note: null });

const DAYS = [40, 37, 33, 30, 26, 23, 19, 16, 12, 9, 5, 2];
const input = (over: Partial<ProjectionInput> = {}, days = DAYS, kg = (k: number) => 30 + k * 0.5): ProjectionInput => ({
  today, experience: 'returning', checkins: [], food: [], targets: { mode: 'plate', waterMl: 2000 }, plannedPerWeek: 3,
  sessions: days.map((d) => session(d)), sets: days.flatMap((d, k) => sets(d, 'dumbbell-bench-press', kg(k))), ...over
});

describe('goal projection', () => {
  it('waits for a real pattern', () => {
    const none = projectGoals(input({ sessions: [], sets: [] }));
    expect(none.readiness).toMatchObject({ workouts: 0, weeks: 0, sameExercise: 0, ready: false, strengthReady: false });
    expect(projectGoals(input({}, [3, 2, 1, 0])).readiness.ready).toBe(false); // too few weeks
    expect(projectGoals(input({}, [16, 9, 5, 1])).readiness).toMatchObject({ workouts: 4, ready: true, strengthReady: true });
    // Unfinished workouts never count, and an old pattern is not a current habit.
    expect(projectGoals(input({ sessions: DAYS.map((d) => session(d, 'discarded')) })).readiness.workouts).toBe(0);
    const old = projectGoals(input({}, [60, 55, 50, 45, 40])).readiness;
    expect(old).toMatchObject({ recent: false, ready: false });
  });

  it('gives a modest strength range that widens, and slows with training age', () => {
    const l = projectGoals(input()).lifts[0]!;
    expect(l.nowKg).toBeCloseTo(45, 0);
    expect(l.flat).toBe(false);
    for (const o of l.same) expect(l.nowKg <= o.low && o.low < o.high).toBe(true);
    expect(l.same[2]!.high).toBeGreaterThan(l.same[0]!.high);
    expect(l.same[2]!.high / l.nowKg).toBeLessThan(1.15);
    const early = projectGoals(input({}, [16, 9, 5, 1])).lifts[0]!;
    expect(early.same[2]!.high / early.nowKg).toBeGreaterThan(l.same[2]!.high / l.nowKg);
    const exp = projectGoals(input({ experience: 'experienced' })).lifts[0]!;
    expect(exp.same[2]!.high).toBeLessThan(l.same[2]!.high);
  });

  it('gives the full plan a higher range, and no second outcome when the plan is done', () => {
    const l = projectGoals(input()).lifts[0]!;
    expect(l.full![2]!.high).toBeGreaterThan(l.same[2]!.high);
    expect(projectGoals(input({ plannedPerWeek: 2 })).lifts[0]!.full).toBeNull();
    expect(projectGoals(input({ plannedPerWeek: 0 })).lifts[0]!.full).toBeNull();
  });

  it('does not promise gains when lifts are flat or training is rare', () => {
    const flat = projectGoals(input({}, DAYS, () => 30)).lifts[0]!;
    expect(flat.flat).toBe(true);
    expect(flat.same[2]!.low).toBe(flat.nowKg);
    const rare = projectGoals(input({}, [50, 40, 30, 20, 3])).lifts[0]!;
    expect(rare.same[2]!.low).toBe(rare.nowKg);
  });

  it('low protein and short sleep lower only the high end', () => {
    const targets = { mode: 'numbers' as const, waterMl: 2000, protein: [100, 140] as [number, number], kcal: [2000, 2300] as [number, number] };
    const days = [1, 2, 3, 4, 5, 6, 7, 8];
    const good = projectGoals(input({ targets, food: days.map((d) => food(d, 120)), checkins: days.map((d) => check(d, 470)) })).lifts[0]!;
    const poor = projectGoals(input({ targets, food: days.map((d) => food(d, 60)), checkins: days.map((d) => check(d, 360)) })).lifts[0]!;
    expect(poor.same[2]!.low).toBe(good.same[2]!.low);
    expect(poor.same[2]!.high).toBeLessThan(good.same[2]!.high);
  });

  it('leaves out assisted exercises, high-rep sets and bodyweight', () => {
    for (const s of [DAYS.flatMap((d) => sets(d, 'assisted-pull-up', 30)), DAYS.flatMap((d) => sets(d, 'dumbbell-bench-press', 20, 15)), DAYS.flatMap((d) => sets(d, 'push-up', 0))]) {
      const p = projectGoals(input({ sets: s }));
      expect(p.lifts).toEqual([]);
      expect(p.readiness).toMatchObject({ ready: true, strengthReady: false, sameExercise: 0 });
    }
  });

  it('counts habits from real logs only', () => {
    const targets = { mode: 'numbers' as const, waterMl: 2000, protein: [100, 140] as [number, number] };
    const h = habitsOf(input({ targets, food: [food(0, 5), food(1, 120), food(2, 60), food(40, 120)], checkins: [check(1, 400), check(2, 420)] }));
    expect(h).toMatchObject({ windowDays: 28, workouts: 8, planned: 12, perWeek: 2, weekly: [2, 2, 2, 2], foodDays: 2, proteinDays: 1, sleepHours: 6.8, sleepDays: 2 });
    expect(habitsOf(input({ food: [food(1, 120)] })).proteinDays).toBeNull(); // numbers hidden
  });

  it('projects workouts and sets at the current pace', () => {
    const p = projectGoals(input());
    expect(p.workouts.same).toEqual([{ weeks: 4, low: 7, high: 9 }, { weeks: 8, low: 14, high: 18 }, { weeks: 12, low: 21, high: 27 }]);
    expect(p.workouts.full).toBe(36);
    expect(p.muscles).toEqual([{ muscle: 'chest', perWeek: 6 }]);
    expect(p.sets.same[2]).toEqual({ weeks: 12, low: 60, high: 80 });
    expect(p.sets.full).toBe(110);
  });

  it('puts recovery first and never adds sets for a protected or sore body', () => {
    const i = input({ checkins: [check(0, 480, 5), check(1, 480, 4), check(2, 480, 4)] });
    const s = projectionSuggestions('muscle', projectGoals(i), i);
    expect(s[0]!.title).toMatch(/Recover/);
    expect(s.some((x) => /Add 2 sets/.test(x.title))).toBe(false);
    const ok = input({ protect: ['knees'], checkins: [check(0, 480), check(1, 480), check(2, 480)] });
    const m = projectionSuggestions('muscle', projectGoals(ok), ok);
    expect(m.some((x) => /for legs/.test(x.title))).toBe(false);
    expect(m.some((x) => /for back/.test(x.title))).toBe(true);
    expect(m.length).toBeLessThanOrEqual(3);
  });

  it('reads the saved goal', () => {
    expect(focusOf(['Build strength'])).toBe('strength');
    expect(focusOf(['Build muscle'])).toBe('muscle');
    expect(focusOf(['Lose body fat'])).toBe('fitness');
    expect(focusOf([])).toBe('fitness');
  });
});
