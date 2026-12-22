import { readFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { DIRECTIONS, REGIONS, directionEstimate, goalsFor, neutralFigure, progressRows, savedDirection } from '../src/domain/direction';
import { projectGoals, type ProjectionInput } from '../src/domain/projection';
import { exerciseBySlug } from '../src/data/exercises';
import { addDays } from '../src/lib/dates';
import { unpack } from '../src/figure/viewer';
import type { SessionSet, WorkoutSession } from '../src/domain/types';
import meta from '../src/figure/meta.json';

const today = new Date(2026, 11, 22, 18);
const base = { user_id: 'u', created_at: '', updated_at: '', deleted_at: null };
const at = (ago: number) => { const d = addDays(today, -ago); d.setHours(9); return d.toISOString(); };
const input = (days: number[], reps = 8): ProjectionInput => ({
  today, experience: 'returning', checkins: [], food: [], targets: { mode: 'plate', waterMl: 2000 }, plannedPerWeek: 3,
  sessions: days.map((d): WorkoutSession => ({ ...base, id: `s${d}`, program_id: null, program_workout_id: null, name: 'W', status: 'completed', started_at: at(d), ended_at: null, duration_seconds: 1800, notes: null })),
  sets: days.flatMap((d, k) => [1, 2, 3].map((n): SessionSet => ({ ...base, id: `${d}-${n}`, session_id: `s${d}`, exercise_id: exerciseBySlug('dumbbell-bench-press').id, exercise_position: 0, set_number: n, weight_kg: 30 + k * 0.5, reps, completed_at: at(d) })))
});
const DAYS = [40, 37, 33, 30, 26, 23, 19, 16, 12, 9, 5, 2];

describe('fitness directions', () => {
  it('saves and reads every direction, including the user\'s own goal', () => {
    for (const d of DIRECTIONS) {
      const goals = goalsFor(d.key, '  First pull-up ', 'strength');
      expect(savedDirection(goals)).toEqual({ key: d.key, name: d.key === 'own' ? 'First pull-up' : d.label, focus: d.key === 'own' ? 'strength' : d.focus, chosen: true });
    }
    expect(goalsFor('own', 'x'.repeat(200), 'muscle')[0]).toHaveLength(60);
  });

  it('starts from the onboarding goal without treating it as a choice', () => {
    expect(savedDirection(['Build muscle'])).toMatchObject({ key: 'muscular', focus: 'muscle', chosen: false });
    expect(savedDirection(['Lose body fat'])).toMatchObject({ key: 'lean', chosen: false });
    expect(savedDirection(['Get back into a routine'])).toMatchObject({ key: 'balanced', chosen: false });
    expect(savedDirection([])).toMatchObject({ key: 'balanced', name: '', chosen: false });
    expect(savedDirection(undefined).chosen).toBe(false);
  });

  it('shows one neutral figure to under-18s and people with a doctor\'s food advice', () => {
    expect(neutralFigure({ birth_year: 2010 }, today)).toBe(true);
    expect(neutralFigure({ birth_year: 1995, nutrition_caution: true }, today)).toBe(true);
    expect(neutralFigure({ birth_year: 1995 }, today)).toBe(false);
    expect(neutralFigure({}, today)).toBe(false);
  });

  it('builds progress only from logs, and gives no estimate without a pattern', () => {
    const empty = projectGoals(input([]));
    const r = projectGoals(input(DAYS));
    for (const d of DIRECTIONS) {
      expect(directionEstimate(d.focus, empty, 'kg')).toBeNull();
      expect(progressRows(d.key, d.focus, r, 'kg')).toHaveLength(3);
      expect(directionEstimate(d.focus, r, 'kg')!.value).toMatch(/^(About )?\d/);
    }
    expect(progressRows('lean', 'strength', r, 'kg')).toEqual([
      { label: 'Workouts', value: '8 of 12 planned', share: 8 / 12 },
      { label: 'Meals', value: 'Not logged' },
      { label: 'Dumbbell bench press', value: '38 to 45 kg', note: expect.stringMatching(/^Best single lift since 12 Nov, /) }
    ]);
    // Sets too long to estimate strength from: the estimate falls back to workouts.
    const long = projectGoals(input(DAYS, 20));
    expect(progressRows('bulky', 'strength', long, 'kg')[0]!.value).toBe('Not enough logs');
    expect(directionEstimate('strength', long, 'kg')!.label).toBe('Workouts in the next 12 weeks');
  });

  it('gives every direction the same amount of detail and no ranking words', () => {
    const text = JSON.stringify(DIRECTIONS);
    expect(text).not.toMatch(/\b(best|better|ideal|perfect|attractive|flaw|guarantee)/i);
    for (const d of DIRECTIONS) expect(d.regions.length).toBeGreaterThanOrEqual(4);
  });
});

describe.each(['female', 'male'] as const)('%s figure file', (sex) => {
  const bytes = gunzipSync(readFileSync(new URL(`../src/figure/${sex}.bin`, import.meta.url)));
  const m = meta[sex];
  const f = unpack({ meta: m, buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });

  it('has valid triangles and adult-sized, distinct shapes', () => {
    expect(Math.max(...f.bodyIndex)).toBeLessThan(m.bodyVerts);
    expect(Math.min(...f.wearIndex)).toBeGreaterThanOrEqual(m.bodyVerts);
    expect(Math.max(...f.wearIndex)).toBeLessThan(m.verts);
    expect(m.shapes).toEqual(DIRECTIONS.filter((d) => d.key !== 'own').map((d) => d.key));
    for (const key of m.shapes) {
      const p = f.shapes[key as keyof typeof f.shapes];
      let [lo, hi, far] = [9, -9, 0];
      p.forEach((v, i) => { if (i % 3 === 1) { lo = Math.min(lo, v); hi = Math.max(hi, v); } far = Math.max(far, Math.abs(v - f.shapes.balanced[i]!)); });
      expect(lo).toBeCloseTo(0, 1);
      expect(hi).toBeGreaterThan(1.5);
      expect(hi).toBeLessThan(1.9);
      if (key !== 'balanced') expect(far).toBeGreaterThan(0.01);
    }
  });

  it('marks every muscle area, and has a picture for each shape and view', () => {
    REGIONS.forEach((_, r) => expect(f.regions.subarray(r * m.verts, (r + 1) * m.verts).filter((x) => x > 7).length).toBeGreaterThan(80));
    for (const key of m.shapes) for (const v of ['front', 'side', 'back']) expect(existsSync(new URL(`../src/figure/stills/${sex}-${key}-${v}.webp`, import.meta.url))).toBe(true);
  });

  it('rejects a damaged file', () => {
    expect(() => unpack({ meta: { ...m, verts: m.verts - 1 }, buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer })).toThrow();
  });
});
