import { describe, expect, it } from 'vitest';
import {
  balanceOf, restingEnergy, targetsFor, totalsOf, waterTarget, weeklyReport, weightTrend
} from '../src/domain/nutrition';
import type { BodyWeight, FoodEntry, Profile, WaterLog } from '../src/domain/types';

const U = '11111111-1111-1111-1111-111111111111';
const TS = '2026-12-01T00:00:00.000Z';
const TODAY = new Date(2026, 11, 22);
const base = { user_id: U, created_at: TS, updated_at: TS, deleted_at: null };

function profile(extra: Partial<Profile> = {}): Profile {
  return {
    id: U, ...base, display_name: 'T', experience: 'returning', goals: [], equipment: [], training_days: [],
    units: 'kg', theme: 'dark', reminders: false, onboarded: true,
    height_cm: 172, birth_year: 1996, sex: 'male', activity: 'moderate', nutrition_goal: 'maintain', nutrition_caution: false,
    ...extra
  };
}

function food(day: string, kcal: number, protein_g: number, extra: Partial<FoodEntry> = {}): FoodEntry {
  return {
    id: crypto.randomUUID(), ...base, day, meal: 'lunch', name: 'x', amount: '', servings: 1,
    kcal, protein_g, carbs_g: 0, fat_g: 0, source: 'quick', food_key: null, planned: false, detail: null, ...extra
  };
}

describe('energy and macro targets', () => {
  it('uses Mifflin-St Jeor for resting energy', () => {
    // 10×70 + 6.25×172 − 5×30 + 5 = 1630; female: −161 instead of +5 → 1464
    expect(restingEnergy('male', 70, 172, 30)).toBe(1630);
    expect(restingEnergy('female', 70, 172, 30)).toBe(1464);
  });

  it('gives a ±6% range around resting × activity for maintain', () => {
    const t = targetsFor(profile(), 70, TODAY);
    // 1630 × 1.55 = 2526.5 → 2375–2678 → rounded to 50s
    expect(t.mode).toBe('numbers');
    expect(t.kcal).toEqual([2350, 2700]);
    expect(t.protein).toEqual([100, 140]); // 1.4–2.0 g/kg × 70
    expect(t.restingKcal).toBe(1630);
  });

  it('adds about 250 kcal to build, and never goes below resting energy to lose', () => {
    const build = targetsFor(profile({ nutrition_goal: 'build' }), 70, TODAY);
    expect(build.kcal![0]).toBeGreaterThan(targetsFor(profile(), 70, TODAY).kcal![0]);
    const lose = targetsFor(profile({ nutrition_goal: 'lose', activity: 'low' }), 70, TODAY);
    // 1630 × 1.375 = 2241; gap min(400, 15%) = 336 → 1905, above resting
    expect(lose.kcal![0]).toBeGreaterThanOrEqual(Math.round(1630 * 0.94 / 50) * 50);
    expect(lose.protein).toEqual([110, 155]); // 1.6–2.2 g/kg
  });

  it('keeps fat at 20–35% of energy and carbs positive', () => {
    const t = targetsFor(profile(), 70, TODAY);
    expect(t.fat![0] * 9).toBeGreaterThan(2526 * 0.19);
    expect(t.fat![1] * 9).toBeLessThan(2526 * 0.36);
    expect(t.carbs![0]).toBeGreaterThan(0);
  });

  it('shows no numbers for under-18s, the caution flag, the no-numbers goal or missing details', () => {
    expect(targetsFor(profile({ birth_year: 2010 }), 60, TODAY).mode).toBe('plate');
    expect(targetsFor(profile({ nutrition_caution: true }), 70, TODAY).mode).toBe('plate');
    expect(targetsFor(profile({ nutrition_goal: 'energy' }), 70, TODAY).mode).toBe('plate');
    expect(targetsFor(profile(), null, TODAY).mode).toBe('plate');
    expect(targetsFor(null, 70, TODAY).kcal).toBeUndefined();
  });

  it('sets water from EFSA, about 80% from drinks, plus 0.5 L on training days', () => {
    expect(waterTarget('male', false)).toBe(2000);
    expect(waterTarget('female', false)).toBe(1600);
    expect(waterTarget('female', true)).toBe(2100);
  });
});

describe('totals, balance and trend', () => {
  it('counts only eaten, not planned or deleted, entries', () => {
    const t = totalsOf([food('2026-12-22', 500, 30), food('2026-12-22', 300, 10, { planned: true }), food('2026-12-22', 200, 5, { deleted_at: TS })]);
    expect(t.kcal).toBe(500);
    expect(t.protein_g).toBe(30);
  });

  it('reads balance from macros without scolding', () => {
    expect(balanceOf({ kcal: 600, protein_g: 40, carbs_g: 60, fat_g: 20 }).label).toBe('Well balanced');
    expect(balanceOf({ kcal: 600, protein_g: 5, carbs_g: 100, fat_g: 18 }).label).toBe('Light on protein');
    expect(balanceOf({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }).label).toBe('Nothing much yet');
  });

  it('smooths weight with a 7-entry average', () => {
    const w: BodyWeight[] = [70, 71, 69, 70].map((kg, i) => ({ id: String(i), ...base, day: `2026-12-0${i + 1}`, kg }));
    const t = weightTrend(w);
    expect(t[3]!.trend).toBe(70);
    expect(t[1]!.trend).toBe(70.5);
  });
});

describe('weekly report', () => {
  const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const t = targetsFor(profile(), 70, TODAY);

  it('averages over logged days only and counts protein days', () => {
    const entries = [food(days[0]!, 2400, 120), food(days[1]!, 2500, 90), food(days[2]!, 2600, 110)];
    const water: WaterLog[] = [{ id: 'w', ...base, day: days[0]!, ml: 2000 }];
    const r = weeklyReport(days, entries, water, [], t);
    expect(r.loggedDays).toBe(3);
    expect(r.avgKcal).toBe(2500);
    expect(r.daysInRange).toBe(3);
    expect(r.proteinDays).toBe(2);
    expect(r.avgWaterMl).toBe(2000);
  });

  it('suggests eating more, never less, when days are well under range', () => {
    const entries = days.slice(0, 4).map((d) => food(d, 1400, 120));
    expect(weeklyReport(days, entries, [], [], t).tip).toMatch(/add a snack/);
  });
});
