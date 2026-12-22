import { EXERCISE_BY_ID } from '../data/exercises';
import { formatDayMonth } from '../lib/dates';
import { ageOn } from './nutrition';
import { FOCUS_LABEL, HORIZON_WEEKS, countRange, focusOf, kgRange, roundKg, type FocusGoal, type Projection } from './projection';
import type { Profile, Units } from './types';

// Fitness directions: what the user wants to train for. A direction picks which
// logged habits to show and which 3D figure to illustrate it with. Figures are
// inspiration only: nothing here predicts or compares a body.

export type Shape = 'balanced' | 'lean' | 'athletic' | 'muscular' | 'bulky';
export type DirectionKey = Shape | 'own';

/** Muscle areas on the 3D figure, in the order they are stored in the figure files. */
export const REGIONS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Glutes', 'Legs'] as const;
export type Region = (typeof REGIONS)[number];

type Metric = 'workouts' | 'strengthDays' | 'protein' | 'lift' | 'sleep' | 'sets';

export interface DirectionInfo {
  key: DirectionKey;
  label: string;
  body: string;
  regions: Region[];
  training: string;
  food: string;
  recovery: string;
  focus: FocusGoal;
  metrics: Metric[];
}

export const DIRECTIONS: DirectionInfo[] = [
  {
    key: 'balanced', label: 'Balanced', body: 'Train the whole body for health, energy and everyday strength.',
    regions: ['Legs', 'Back', 'Chest', 'Core'], training: '2–3 full-body workouts a week', food: 'Regular meals with protein, carbs and vegetables',
    recovery: 'Walking on rest days', focus: 'fitness', metrics: ['workouts', 'strengthDays', 'protein']
  },
  {
    key: 'lean', label: 'Lean', body: 'Build or keep muscle while eating close to what your body uses.',
    regions: ['Legs', 'Glutes', 'Back', 'Core'], training: '3 workouts a week, moderate weights', food: 'Enough food and protein. FORME never suggests eating below your resting energy',
    recovery: 'Sleep and rest days matter more when you eat less', focus: 'strength', metrics: ['workouts', 'protein', 'lift']
  },
  {
    key: 'athletic', label: 'Athletic', body: 'Train strength, power and stamina together for sport and movement.',
    regions: ['Legs', 'Glutes', 'Core', 'Shoulders'], training: '3–4 workouts a week, mostly big lifts', food: 'More carbs on training days',
    recovery: 'One easy day after each hard day', focus: 'strength', metrics: ['workouts', 'lift', 'sleep']
  },
  {
    key: 'muscular', label: 'Muscular', body: 'Do more sets for each muscle group to support muscle growth.',
    regions: ['Chest', 'Back', 'Shoulders', 'Arms'], training: '3–5 workouts a week, more sets for each muscle', food: 'Protein at each meal and slightly more food',
    recovery: 'Rest each muscle for a day or two', focus: 'muscle', metrics: ['sets', 'workouts', 'protein']
  },
  {
    key: 'bulky', label: 'Bulky', body: 'Focus on heavy lifts and enough food for size and strength.',
    regions: ['Back', 'Chest', 'Legs', 'Glutes'], training: '3–4 workouts a week, heavier weights, longer rests', food: 'Protein at each meal and slightly more food than you use',
    recovery: '7 hours of sleep or more, and longer rests between sets', focus: 'strength', metrics: ['lift', 'workouts', 'protein']
  },
  {
    key: 'own', label: 'My own goal', body: 'Write what matters to you, such as more energy or a first pull-up.',
    regions: [...REGIONS], training: 'The plan you already follow', food: 'Your current food targets',
    recovery: 'Your usual rest days', focus: 'fitness', metrics: []
  }
];
export const directionInfo = (key: DirectionKey) => DIRECTIONS.find((d) => d.key === key)!;

const OWN_METRICS: Record<FocusGoal, Metric[]> = {
  strength: ['lift', 'workouts', 'sleep'], muscle: ['sets', 'workouts', 'protein'], fitness: ['workouts', 'strengthDays', 'sleep']
};
/** Where the goals from onboarding start. The user has not chosen a direction until they tap the button. */
const FROM_ONBOARDING: Record<string, DirectionKey> = { 'Build strength': 'athletic', 'Build muscle': 'muscular', 'Lose body fat': 'lean' };

export interface SavedDirection { key: DirectionKey; name: string; focus: FocusGoal; chosen: boolean }

/**
 * Reads the direction from profile.goals: [direction label], or for the
 * user's own goal [their words, what to track].
 */
export function savedDirection(goals: string[] | undefined): SavedDirection {
  const name = goals?.[0] ?? '';
  const known = DIRECTIONS.find((d) => d.key !== 'own' && d.label === name);
  if (known) return { key: known.key, name, focus: known.focus, chosen: true };
  if (name && goals?.[1] && Object.values(FOCUS_LABEL).includes(goals[1])) return { key: 'own', name, focus: focusOf(goals.slice(1)), chosen: true };
  return { key: FROM_ONBOARDING[name] ?? 'balanced', name, focus: focusOf(goals), chosen: false };
}

export const OWN_MAX = 60;
export function goalsFor(key: DirectionKey, own: string, track: FocusGoal): string[] {
  return key === 'own' ? [own.trim().slice(0, OWN_MAX), FOCUS_LABEL[track]] : [directionInfo(key).label];
}

/** Under-18s and people who follow a doctor's food advice see one neutral figure and no food amounts. */
export function neutralFigure(p: Pick<Profile, 'birth_year' | 'nutrition_caution'>, today: Date): boolean {
  return !!p.nutrition_caution || (!!p.birth_year && ageOn(p.birth_year, today) < 18);
}

export interface ProgressRow { label: string; value: string; share?: number; note?: string }

/** What the user logged, for the habits this direction depends on. */
export function progressRows(key: DirectionKey, focus: FocusGoal, r: Projection, units: Units): ProgressRow[] {
  const h = r.habits;
  const row: Record<Metric, () => ProgressRow> = {
    workouts: () => (h.planned
      ? { label: 'Workouts', value: `${h.workouts} of ${h.planned} planned`, share: h.workouts / h.planned }
      : { label: 'Workouts', value: String(h.workouts) }),
    strengthDays: () => ({ label: 'Strength days', value: `${Math.round(h.daysPerWeek * 10) / 10} a week`, note: 'WHO advises 2 or more a week.' }),
    protein: () => (h.foodDays === 0 ? { label: 'Meals', value: 'Not logged' }
      : h.proteinDays === null ? { label: 'Meals logged', value: `${h.foodDays} ${h.foodDays === 1 ? 'day' : 'days'}` }
      : { label: 'Enough protein', value: `${h.proteinDays} of ${h.foodDays} logged ${h.foodDays === 1 ? 'day' : 'days'}`, share: h.proteinDays / h.foodDays }),
    sleep: () => (h.sleepHours === null ? { label: 'Sleep', value: 'Not logged' }
      : { label: 'Sleep', value: `${h.sleepHours} h average`, share: h.sleepHours / 7, note: 'Adults need at least 7 h.' }),
    sets: () => ({ label: 'Sets', value: `${Math.round(r.setsPerWeek)} a week` }),
    lift: () => {
      const l = r.lifts[0];
      if (!l) return { label: 'Strength', value: 'Not enough logs', note: 'Log the same weighted exercise in 3 workouts, with 12 reps or fewer.' };
      const [a, b] = [roundKg(l.points[0]!.kg, units), roundKg(l.nowKg, units)];
      return {
        label: EXERCISE_BY_ID.get(l.exerciseId)?.name ?? 'Exercise', value: a === b ? `${b} ${units}` : `${a} to ${b} ${units}`,
        note: `Best single lift since ${formatDayMonth(new Date(l.points[0]!.date))}, worked out from your sets.`
      };
    }
  };
  return (key === 'own' ? OWN_METRICS[focus] : directionInfo(key).metrics).map((m) => row[m]());
}

/** The 12-week estimate, or null until there is a real pattern. Falls back to workouts when no lift can be projected. */
export function directionEstimate(focus: FocusGoal, r: Projection, units: Units): { label: string; value: string } | null {
  if (!r.readiness.ready) return null;
  const last = <T,>(xs: T[]) => xs[xs.length - 1]!;
  const l = r.lifts[0];
  if (focus === 'strength' && l) return { label: `${EXERCISE_BY_ID.get(l.exerciseId)?.name ?? 'Exercise'} in ${HORIZON_WEEKS} weeks`, value: kgRange(last(l.same), units) };
  if (focus === 'muscle') return { label: `Sets in the next ${HORIZON_WEEKS} weeks`, value: countRange(last(r.sets.same)) };
  return { label: `Workouts in the next ${HORIZON_WEEKS} weeks`, value: countRange(last(r.workouts.same)) };
}
