// Nutrition targets, totals and the weekly report. Pure functions, no I/O.
//
// Guidance is about eating enough to train and recover: every target is a
// range, never a limit, and some people get no calorie numbers at all.
//
// Sources
//   Resting energy: Mifflin-St Jeor (1990), the equation most likely to land
//     within 10% of measured values (Frankenfield et al., J Am Diet Assoc 2005).
//   Activity: the multipliers commonly used with Mifflin-St Jeor
//     (1.375 light, 1.55 moderate, 1.725 very active).
//   Protein: 1.4–2.0 g/kg/day for people who exercise (ISSN position stand,
//     Jäger et al. 2017); the upper part is used for a fat-loss goal.
//   Fat: 20–35% of energy (Institute of Medicine AMDR); carbs make up the rest.
//   Water: EFSA (2010) adequate total water intake 2.0 L women, 2.5 L men,
//     about 80% of it from drinks; +0.5 L on training days.
import type { Activity, FoodEntry, Nutrients, NutritionGoal, Profile, Sex, WaterLog, BodyWeight } from './types';

export type Range = [number, number];

export interface Targets {
  /** 'numbers' shows energy and macros; 'plate' shows balanced-plate guidance only. */
  mode: 'numbers' | 'plate';
  /** Why numbers are hidden, in plain words (mode 'plate'). */
  reason?: string;
  kcal?: Range;
  restingKcal?: number;
  protein?: Range;
  carbs?: Range;
  fat?: Range;
  /** Drinks, in ml. Always given. */
  waterMl: number;
}

export const ACTIVITY_FACTOR: Record<Activity, number> = { low: 1.375, moderate: 1.55, high: 1.725 };
export const ACTIVITY_LABEL: Record<Activity, { title: string; body: string }> = {
  low: { title: 'Mostly sitting', body: 'Desk work, plus your workouts' },
  moderate: { title: 'On my feet part of the day', body: 'Walking, standing work, plus workouts' },
  high: { title: 'Very active', body: 'Physical job or sport most days' }
};
export const GOAL_LABEL: Record<NutritionGoal, { title: string; body: string }> = {
  build: { title: 'Build muscle and strength', body: 'A small surplus: about +250 kcal a day' },
  maintain: { title: 'Maintain and perform', body: 'Eat to match what you use' },
  lose: { title: 'Lose fat gently', body: 'A small gap of up to 400 kcal a day, never below your resting energy' },
  energy: { title: 'Eat for energy, no numbers', body: 'Hides calories; shows plate balance and habits' }
};

export function ageOn(birthYear: number, today: Date): number {
  return today.getFullYear() - birthYear;
}

/** Mifflin-St Jeor resting energy, kcal/day. */
export function restingEnergy(sex: Sex, kg: number, cm: number, age: number): number {
  return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161);
}

const round50 = (n: number) => Math.round(n / 50) * 50;
const round5 = (n: number) => Math.round(n / 5) * 5;

export function waterTarget(sex: Sex | null | undefined, trainingDay: boolean): number {
  const total = sex === 'male' ? 2500 : sex === 'female' ? 2000 : 2250;
  return Math.round((total * 0.8) / 50) * 50 + (trainingDay ? 500 : 0);
}

/**
 * Daily targets from the profile and the latest weight. Numbers are hidden
 * (balanced-plate guidance instead) for under-18s, when the person has said
 * a doctor's advice applies, for the "no numbers" goal, or when details are
 * missing.
 */
export function targetsFor(p: Profile | null | undefined, weightKg: number | null, today: Date, trainingDay = false): Targets {
  const waterMl = waterTarget(p?.sex, trainingDay);
  if (!p) return { mode: 'plate', reason: 'Add your details to see energy and protein ranges.', waterMl };
  if (p.nutrition_caution) return { mode: 'plate', reason: 'You told us a doctor or dietitian guides your eating, so we show balance, not numbers.', waterMl };
  if (p.birth_year && ageOn(p.birth_year, today) < 18) return { mode: 'plate', reason: 'Under 18, growing bodies need enough food: we show balance, not calorie numbers.', waterMl };
  if (p.nutrition_goal === 'energy') return { mode: 'plate', reason: 'Numbers are hidden, as you chose.', waterMl };
  if (!p.nutrition_goal || !p.sex || !p.height_cm || !p.birth_year || !p.activity || !weightKg) {
    return { mode: 'plate', reason: 'Add your details to see energy and protein ranges.', waterMl };
  }
  const rest = restingEnergy(p.sex, weightKg, p.height_cm, ageOn(p.birth_year, today));
  const use = rest * ACTIVITY_FACTOR[p.activity];
  let mid = use;
  if (p.nutrition_goal === 'build') mid = use + 250;
  if (p.nutrition_goal === 'lose') mid = Math.max(rest, use - Math.min(400, use * 0.15));
  const kcal: Range = [round50(mid * 0.94), round50(mid * 1.06)];
  const pPerKg: Range = p.nutrition_goal === 'lose' ? [1.6, 2.2] : [1.4, 2.0];
  const protein: Range = [round5(weightKg * pPerKg[0]), round5(weightKg * pPerKg[1])];
  const fat: Range = [round5((mid * 0.2) / 9), round5((mid * 0.35) / 9)];
  const pMid = (protein[0] + protein[1]) / 2;
  const fMid = (fat[0] + fat[1]) / 2;
  const cMid = Math.max(0, (mid - pMid * 4 - fMid * 9) / 4);
  const carbs: Range = [round5(cMid * 0.8), round5(cMid * 1.2)];
  return { mode: 'numbers', kcal, restingKcal: Math.round(rest), protein, carbs, fat, waterMl };
}

export const ZERO: Nutrients = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };

export function addNutrients(a: Nutrients, b: Nutrients, times = 1): Nutrients {
  return {
    kcal: a.kcal + b.kcal * times,
    protein_g: a.protein_g + b.protein_g * times,
    carbs_g: a.carbs_g + b.carbs_g * times,
    fat_g: a.fat_g + b.fat_g * times
  };
}

export function scaleNutrients(n: Nutrients, times: number): Nutrients {
  return addNutrients(ZERO, n, times);
}

/** Eaten (not planned, not deleted) totals. Entry values already include servings. */
export function totalsOf(entries: FoodEntry[]): Nutrients {
  return entries.filter((e) => !e.deleted_at && !e.planned).reduce((t, e) => addNutrients(t, e), ZERO);
}

export function waterOf(logs: WaterLog[]): number {
  return logs.filter((w) => !w.deleted_at).reduce((t, w) => t + w.ml, 0);
}

export type Balance = { label: string; tip: string };

/**
 * A plain reading of a meal's or day's macros. It can't see vegetables, so it
 * talks about protein, carbs and fat only, and never scolds.
 */
export function balanceOf(n: Nutrients): Balance {
  if (n.kcal < 50) return { label: 'Nothing much yet', tip: 'Log a meal to see its balance.' };
  const p = (n.protein_g * 4) / n.kcal;
  const c = (n.carbs_g * 4) / n.kcal;
  const f = (n.fat_g * 9) / n.kcal;
  if (p < 0.12) return { label: 'Light on protein', tip: 'Add eggs, chicken, fish, tofu, tempeh or yogurt to help your muscles recover.' };
  if (c < 0.25) return { label: 'Light on carbs', tip: 'Rice, noodles, bread, potatoes or fruit give you energy to train.' };
  if (f > 0.45) return { label: 'Rich in fat', tip: 'Fine now and then. Grilled, steamed or soup dishes are lighter options next time.' };
  return { label: 'Well balanced', tip: 'Protein, carbs and fat in good proportion. Add vegetables or fruit if there were none.' };
}

/** A 7-entry trailing average of logged weights, oldest first. */
export function weightTrend(weights: BodyWeight[]): { day: string; kg: number; trend: number }[] {
  const rows = weights.filter((w) => !w.deleted_at).sort((a, b) => a.day.localeCompare(b.day));
  return rows.map((w, i) => {
    const win = rows.slice(Math.max(0, i - 6), i + 1);
    return { day: w.day, kg: w.kg, trend: win.reduce((s, x) => s + x.kg, 0) / win.length };
  });
}

export interface WeekDay {
  day: string;
  logged: boolean;
  totals: Nutrients;
  waterMl: number;
}

export interface WeeklyReport {
  days: WeekDay[];
  loggedDays: number;
  avgKcal: number | null;
  daysInRange: number | null;
  proteinDays: number | null;
  avgWaterMl: number | null;
  weightChange: number | null;
  tip: string;
}

/**
 * The week from `days` (7 local dates, oldest first). Averages count only
 * days with something logged, so a forgotten day doesn't look like fasting.
 */
export function weeklyReport(days: string[], entries: FoodEntry[], water: WaterLog[], weights: BodyWeight[], t: Targets): WeeklyReport {
  const week: WeekDay[] = days.map((d) => {
    const es = entries.filter((e) => e.day === d && !e.deleted_at && !e.planned);
    const ws = water.filter((w) => w.day === d && !w.deleted_at);
    return { day: d, logged: es.length > 0, totals: totalsOf(es), waterMl: waterOf(ws) };
  });
  const logged = week.filter((d) => d.logged);
  const watered = week.filter((d) => d.waterMl > 0);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const avgKcal = avg(logged.map((d) => d.totals.kcal));
  const daysInRange = t.kcal ? logged.filter((d) => d.totals.kcal >= t.kcal![0] && d.totals.kcal <= t.kcal![1]).length : null;
  const proteinDays = t.protein ? logged.filter((d) => d.totals.protein_g >= t.protein![0]).length : null;

  const trend = weightTrend(weights);
  const inWeek = trend.filter((w) => w.day >= days[0]! && w.day <= days[days.length - 1]!);
  const before = trend.filter((w) => w.day < days[0]!);
  const startT = before.length ? before[before.length - 1]!.trend : inWeek[0]?.trend;
  const endT = inWeek[inWeek.length - 1]?.trend;
  const weightChange = startT !== undefined && endT !== undefined && inWeek.length > 0 ? Math.round((endT - startT) * 10) / 10 : null;

  let tip = 'Log your meals for a few days to get a tip for next week.';
  if (logged.length >= 3) {
    const lowP = t.protein ? logged.filter((d) => d.totals.protein_g < t.protein![0]) : [];
    const low = t.kcal ? logged.filter((d) => d.totals.kcal < t.kcal![0] * 0.85) : [];
    const avgW = avg(watered.map((d) => d.waterMl));
    if (low.length >= 2) tip = `You ate well under your range on ${low.length} days. Training on too little food slows recovery, so add a snack such as a banana with peanut butter or a glass of milk.`;
    else if (lowP.length >= 2) tip = `Protein was below your range on ${lowP.length} days. Muscles recover on rest days too, so add eggs, yogurt, tofu or chicken to one more meal.`;
    else if (avgW !== null && avgW < t.waterMl * 0.75) tip = 'Water was a bit low. Keep a bottle with you and drink a glass with each meal.';
    else tip = 'A steady week. Keep the same habits, and add a different vegetable or fruit to try something new.';
  }
  return {
    days: week, loggedDays: logged.length, avgKcal: avgKcal === null ? null : Math.round(avgKcal),
    daysInRange, proteinDays, avgWaterMl: avg(watered.map((d) => d.waterMl)), weightChange, tip
  };
}

/** Kcal from macros (4/4/9), for quick-add checks. */
export function kcalFromMacros(n: Omit<Nutrients, 'kcal'>): number {
  return n.protein_g * 4 + n.carbs_g * 4 + n.fat_g * 9;
}
