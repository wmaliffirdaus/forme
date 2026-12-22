import { EXERCISE_BY_ID } from '../data/exercises';
import { addDays, daysBetween, localDate, startOfWeek } from '../lib/dates';
import { exerciseHistory, loggedExercises, setsPerMuscle } from './analytics';
import { totalsOf, type Range, type Targets } from './nutrition';
import type { Experience, FoodEntry, Muscle, ProtectArea, RecoveryCheckin, SessionSet, Units, WorkoutSession } from './types';
import { toDisplay } from '../lib/units';

// Goal projection: estimates from the user's own logs, always as a range.
// Nothing is shown until there is a real pattern, and muscle gain and body
// shape are never predicted. Rules and sources: docs/superpowers/specs.

export type FocusGoal = 'strength' | 'muscle' | 'fitness';

/** The goal names used at onboarding; the choice is stored in profile.goals[0]. */
export const FOCUS_LABEL: Record<FocusGoal, string> = {
  strength: 'Build strength', muscle: 'Build muscle', fitness: 'Improve general fitness'
};

export function focusOf(goals: string[] | undefined): FocusGoal {
  const g = goals?.[0];
  return g === FOCUS_LABEL.strength ? 'strength' : g === FOCUS_LABEL.muscle ? 'muscle' : 'fitness';
}

export const HORIZON_WEEKS = 12;
export const MILESTONES = [4, 8, 12] as const;
export const NEED = { workouts: 4, weeks: 3, sameExercise: 3 } as const;

const WINDOW_DAYS = 28;
/** Yearly strength gain, low to high, by experience. */
const YEARLY_GAIN: Record<Experience, Range> = { new: [0.15, 0.5], returning: [0.12, 0.45], experienced: [0.03, 0.15] };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export interface ProjectionInput {
  today: Date;
  experience: Experience;
  sessions: WorkoutSession[];
  sets: SessionSet[];
  checkins: RecoveryCheckin[];
  food: FoodEntry[];
  targets: Targets;
  /** Workouts scheduled each week in the active plan. */
  plannedPerWeek: number;
  protect?: ProtectArea[];
}

export interface Habits {
  windowDays: number;
  workouts: number;
  /** null without a weekly plan. */
  planned: number | null;
  perWeek: number;
  /** Workouts in each 7-day block of the last 4 weeks, oldest first. */
  weekly: number[];
  /** Days with at least one workout, per week. */
  daysPerWeek: number;
  foodDays: number;
  /** null when protein numbers are hidden or not set up. */
  proteinDays: number | null;
  sleepHours: number | null;
  sleepDays: number;
  soreness: number | null;
}

export interface Outcome { weeks: number; low: number; high: number }

export interface LiftProjection {
  exerciseId: string;
  nowKg: number;
  points: { date: string; kg: number }[];
  same: Outcome[];
  /** null when the user already completes the plan, or has no plan. */
  full: Outcome[] | null;
  flat: boolean;
}

export interface CountProjection { now: number; same: Outcome[]; full: number | null }

export interface Suggestion { title: string; body: string }

export interface Readiness { workouts: number; weeks: number; sameExercise: number; recent: boolean; ready: boolean; strengthReady: boolean }

export interface Projection {
  readiness: Readiness;
  habits: Habits;
  lifts: LiftProjection[];
  muscles: { muscle: Muscle; perWeek: number }[];
  setsPerWeek: number;
  sets: CountProjection;
  workouts: CountProjection;
}

/** Rounds to whole units (halves for light weights), so a range never looks more exact than it is. */
export function roundKg(kg: number, units: Units): number {
  const v = toDisplay(kg, units);
  return v < 30 ? Math.round(v * 2) / 2 : Math.round(v);
}
export function kgRange(o: { low: number; high: number }, units: Units): string {
  const [a, b] = [roundKg(o.low, units), roundKg(o.high, units)];
  return a === b ? `About ${a} ${units}` : `${a}–${b} ${units}`;
}
export const countRange = (o: Outcome) => (o.low === o.high ? String(o.low) : `${o.low}–${o.high}`);

const completedOf = (sessions: WorkoutSession[], today: Date) =>
  sessions.filter((s) => s.status === 'completed' && !s.deleted_at && new Date(s.started_at) < addDays(new Date(today.getFullYear(), today.getMonth(), today.getDate()), 1));

export function habitsOf(i: ProjectionInput): Habits {
  const done = completedOf(i.sessions, i.today);
  const age = (s: WorkoutSession) => daysBetween(new Date(s.started_at), i.today);
  const oldest = Math.max(0, ...done.map(age)) + 1;
  const windowDays = clamp(oldest, 14, WINDOW_DAYS);
  const recent = done.filter((s) => age(s) < windowDays);
  const weekly = [3, 2, 1, 0].map((w) => done.filter((s) => Math.floor(age(s) / 7) === w).length);
  const weeks = windowDays / 7;

  const from = localDate(addDays(i.today, -(WINDOW_DAYS - 1)));
  const to = localDate(i.today);
  // Today is still being eaten, so it would count as a low day.
  const byDay = new Map<string, FoodEntry[]>();
  for (const e of i.food) {
    if (e.deleted_at || e.planned || e.day < from || e.day >= to) continue;
    byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
  }
  const protein = i.targets.mode === 'numbers' ? i.targets.protein : undefined;
  const checks = i.checkins.filter((c) => c.kind === 'daily' && !c.deleted_at && c.day >= from && c.day <= to);
  const sleep = checks.flatMap((c) => (c.sleep_minutes != null ? [c.sleep_minutes / 60] : []));
  const lastWeek = localDate(addDays(i.today, -6));
  const sleepMean = mean(sleep);
  return {
    windowDays, workouts: recent.length,
    planned: i.plannedPerWeek > 0 ? Math.round(i.plannedPerWeek * weeks) : null,
    perWeek: recent.length / weeks,
    weekly,
    daysPerWeek: new Set(recent.map((s) => localDate(new Date(s.started_at)))).size / weeks,
    foodDays: byDay.size,
    proteinDays: protein ? [...byDay.values()].filter((es) => totalsOf(es).protein_g >= protein[0]).length : null,
    sleepHours: sleepMean === null ? null : Math.round(sleepMean * 10) / 10,
    sleepDays: sleep.length,
    soreness: mean(checks.filter((c) => c.day >= lastWeek).flatMap((c) => (c.soreness != null ? [c.soreness] : [])))
  };
}

/** Share of a year's gain made between now and `weeks` ahead, after `trained` weeks. */
function growth(trained: number, weeks: number): number {
  return (Math.log(1 + trained + weeks) - Math.log(1 + trained)) / Math.log(53);
}

/** True when the logged lifts have not gone up: 4 or more points over 3 weeks, with a level or falling line. */
function isFlat(points: { date: string; kg: number }[]): boolean {
  const recent = points.slice(-8);
  if (recent.length < 4) return false;
  const x = recent.map((p) => new Date(p.date).getTime() / 86_400_000);
  if (x[x.length - 1]! - x[0]! < 21) return false;
  const mx = mean(x)!;
  const my = mean(recent.map((p) => p.kg))!;
  const slope = recent.reduce((s, p, k) => s + (x[k]! - mx) * (p.kg - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0);
  return slope * 28 < my * 0.002;
}

function lifts(i: ProjectionInput, h: Habits, done: WorkoutSession[]): LiftProjection[] {
  const from = addDays(i.today, -7 * HORIZON_WEEKS);
  const recentFrom = addDays(i.today, -(WINDOW_DAYS - 1));
  recentFrom.setHours(0, 0, 0, 0);
  const trained = new Set(done.filter((s) => daysBetween(new Date(s.started_at), i.today) < 365).map((s) => localDate(startOfWeek(new Date(s.started_at))))).size;
  const [yLow, yHigh] = YEARLY_GAIN[i.experience];
  const shortFood = h.proteinDays !== null && h.foodDays >= 7 && h.proteinDays / h.foodDays < 0.5;
  const shortSleep = h.sleepDays >= 5 && h.sleepHours !== null && h.sleepHours < 6.5;
  const top = (shortFood ? 0.9 : 1) * (shortSleep ? 0.9 : 1);
  const kept = i.plannedPerWeek > 0 ? clamp(h.perWeek / i.plannedPerWeek, 0, 1) : 1;

  return loggedExercises(done, i.sets).flatMap(({ exerciseId }) => {
    const e = EXERCISE_BY_ID.get(exerciseId);
    if (!e || e.slug.startsWith('assisted')) return [];
    const points = exerciseHistory(exerciseId, done, i.sets)
      .filter((p) => p.oneRepMax !== null && new Date(p.date) >= from)
      .map((p) => ({ date: p.date, kg: p.oneRepMax! }));
    const recent = points.filter((p) => new Date(p.date) >= recentFrom);
    if (points.length < NEED.sameExercise || !recent.length) return [];
    const nowKg = Math.max(...recent.map((p) => p.kg));
    const flat = isFlat(points);
    const range = (habit: number, perWeek: number): Outcome[] => MILESTONES.map((weeks) => {
      const g = growth(trained, weeks) * habit;
      const low = flat || perWeek < 1 ? 0 : yLow * g;
      return { weeks, low: nowKg * (1 + low), high: nowKg * (1 + yHigh * g * top * (flat ? 0.6 : 1)) };
    });
    return [{
      exerciseId, nowKg, points, flat,
      same: range(0.5 + 0.5 * kept, h.perWeek),
      full: kept < 0.95 && i.plannedPerWeek > 0 ? range(1, i.plannedPerWeek) : null
    }];
  });
}

function counts(perWeek: number, now: number, fullPerWeek: number | null, step = 1): CountProjection {
  return {
    now,
    same: MILESTONES.map((weeks) => ({
      weeks,
      low: Math.floor((perWeek * weeks * 0.9) / step + 1e-9) * step,
      high: Math.ceil((perWeek * weeks * 1.1) / step - 1e-9) * step
    })),
    full: fullPerWeek === null ? null : Math.round((fullPerWeek * HORIZON_WEEKS) / step) * step
  };
}

export function projectGoals(i: ProjectionInput): Projection {
  const done = completedOf(i.sessions, i.today);
  const h = habitsOf(i);
  const recent = done.filter((s) => daysBetween(new Date(s.started_at), i.today) < 7 * HORIZON_WEEKS);
  const weeks = new Set(recent.map((s) => localDate(startOfWeek(new Date(s.started_at))))).size;
  const weighted = loggedExercises(recent, i.sets)
    .filter((e) => !EXERCISE_BY_ID.get(e.exerciseId)?.slug.startsWith('assisted'))
    .map((e) => exerciseHistory(e.exerciseId, recent, i.sets).filter((p) => p.oneRepMax !== null).length);
  const l = lifts(i, h, done);
  const ready = recent.length >= NEED.workouts && weeks >= NEED.weeks && h.workouts > 0;

  const since = addDays(i.today, -(h.windowDays - 1));
  since.setHours(0, 0, 0, 0);
  const perMuscle = setsPerMuscle(done, i.sets, since);
  const totalSets = perMuscle.reduce((t, m) => t + m.sets, 0);
  const w = h.windowDays / 7;
  const behind = i.plannedPerWeek > 0 && h.perWeek > 0 && h.perWeek / i.plannedPerWeek < 0.95;
  return {
    readiness: {
      workouts: recent.length, weeks, sameExercise: Math.max(0, ...weighted), recent: h.workouts > 0,
      ready, strengthReady: ready && l.length > 0
    },
    habits: h,
    lifts: l,
    muscles: perMuscle.map((m) => ({ muscle: m.muscle, perWeek: Math.round((m.sets / w) * 10) / 10 })),
    setsPerWeek: totalSets / w,
    sets: counts(totalSets / w, totalSets, behind ? (totalSets / w) * (i.plannedPerWeek / h.perWeek) : null, 5),
    workouts: counts(h.perWeek, h.workouts, behind ? i.plannedPerWeek : null)
  };
}

const PROTECTED: Record<ProtectArea, Muscle[]> = { shoulders: ['shoulders', 'chest', 'triceps'], knees: ['legs'], lower_back: ['back', 'glutes', 'legs'] };
const MAIN: { muscle: Muscle; name: string }[] = [
  { muscle: 'legs', name: 'legs' }, { muscle: 'back', name: 'back' }, { muscle: 'chest', name: 'chest' }, { muscle: 'shoulders', name: 'shoulders' }, { muscle: 'glutes', name: 'glutes' }
];

/** Up to three suggestions. Recovery comes first, and nothing here asks for more than one small change. */
export function projectionSuggestions(goal: FocusGoal, p: Projection, i: Pick<ProjectionInput, 'plannedPerWeek' | 'protect' | 'targets'>): Suggestion[] {
  const out: Suggestion[] = [];
  const h = p.habits;
  const sore = h.soreness !== null && h.soreness >= 3.5;
  if (sore) out.push({ title: 'Recover before you add more', body: 'Your check-ins show high soreness this week. Keep your weights and sets the same for now. Stop any exercise that causes pain.' });
  if (h.planned !== null && h.perWeek / i.plannedPerWeek < 0.85) {
    out.push({ title: 'Complete every planned workout', body: `You finished ${h.workouts} of ${h.planned} planned workouts. If a day does not suit you, move that workout.` });
  }
  if (h.proteinDays !== null && h.foodDays >= 5 && h.proteinDays / h.foodDays < 0.6) {
    out.push({ title: 'Add protein to one more meal', body: `Protein was below your range on ${h.foodDays - h.proteinDays} of ${h.foodDays} logged days. Try eggs, tofu or fish.` });
  }
  if (h.sleepDays >= 3 && h.sleepHours !== null && h.sleepHours < 7) {
    out.push({ title: 'Sleep a little longer', body: `You averaged ${h.sleepHours} hours. Adults need at least 7 hours a night.` });
  }
  if (goal === 'muscle' && !sore) {
    const avoid = new Set((i.protect ?? []).flatMap((a) => PROTECTED[a]));
    const sets = MAIN.map((m) => ({ ...m, n: p.muscles.find((x) => x.muscle === m.muscle)?.perWeek ?? 0 }));
    const most = sets.reduce((a, b) => (b.n > a.n ? b : a));
    const least = sets.filter((m) => !avoid.has(m.muscle)).sort((a, b) => a.n - b.n)[0];
    if (least && least.n < most.n * 0.5) {
      out.push({ title: `Add 2 sets for ${least.name}`, body: `You average ${Math.round(least.n)} sets a week for ${least.name} and ${Math.round(most.n)} for ${most.name}.` });
    }
  }
  if (goal === 'fitness' && !sore) out.push({ title: 'Walk on a rest day', body: 'A brisk walk counts towards the 150 minutes of activity a week that WHO advises.' });
  if (i.targets.mode === 'numbers' && h.foodDays < 5) out.push({ title: 'Log your meals for a few days', body: 'FORME can then show whether you eat enough protein for your training.' });
  if (h.sleepDays < 3) out.push({ title: 'Do a recovery check-in', body: 'It takes 20 seconds and adds your sleep and soreness to this page.' });
  if (!out.length) out.push({ title: 'Keep your current plan', body: 'Nothing in your recent logs needs changing.' });
  return out.slice(0, 3);
}
