import { EXERCISES, EXERCISE_BY_SLUG, exerciseBySlug } from '../data/exercises';
import { daysBetween, parseLocalDate } from '../lib/dates';
import { newId, nowIso } from '../lib/ids';
import type {
  Category, Equipment, Exercise, Experience, Profile, Program, ProgramExercise, ProgramWorkout
} from './types';

// ---------------------------------------------------------------------------
// Workout templates
// ---------------------------------------------------------------------------

export interface TemplateWorkout {
  key: string;
  name: string;
  category: Category;
  slugs: string[];
}

export const TEMPLATES: Record<string, TemplateWorkout> = {
  full_a: { key: 'full_a', name: 'Full Body A', category: 'full', slugs: ['goblet-squat', 'dumbbell-bench-press', 'lat-pulldown', 'dumbbell-romanian-deadlift', 'dead-bug'] },
  full_b: { key: 'full_b', name: 'Full Body B', category: 'full', slugs: ['leg-press', 'seated-dumbbell-press', 'seated-cable-row', 'glute-bridge', 'dead-bug'] },
  upper_a: { key: 'upper_a', name: 'Upper Body A', category: 'upper', slugs: ['dumbbell-bench-press', 'lat-pulldown', 'seated-dumbbell-press', 'seated-cable-row', 'dumbbell-curl', 'rope-pushdown'] },
  upper_b: { key: 'upper_b', name: 'Upper Body B', category: 'upper', slugs: ['incline-dumbbell-press', 'one-arm-dumbbell-row', 'lateral-raise', 'face-pull', 'hammer-curl', 'overhead-dumbbell-extension'] },
  lower_a: { key: 'lower_a', name: 'Lower Body A', category: 'lower', slugs: ['leg-press', 'dumbbell-romanian-deadlift', 'dumbbell-split-squat', 'lying-leg-curl', 'bird-dog'] },
  lower_b: { key: 'lower_b', name: 'Lower Body B', category: 'lower', slugs: ['goblet-squat', 'hip-thrust', 'leg-extension', 'standing-calf-raise', 'dead-bug'] },
  push: { key: 'push', name: 'Push Day', category: 'push', slugs: ['dumbbell-bench-press', 'seated-dumbbell-press', 'incline-dumbbell-press', 'lateral-raise', 'rope-pushdown'] },
  pull: { key: 'pull', name: 'Pull Day', category: 'pull', slugs: ['lat-pulldown', 'seated-cable-row', 'one-arm-dumbbell-row', 'face-pull', 'dumbbell-curl'] },
  legs: { key: 'legs', name: 'Leg Day', category: 'legs', slugs: ['goblet-squat', 'leg-press', 'dumbbell-romanian-deadlift', 'lying-leg-curl', 'standing-calf-raise'] }
};

/** The six categories offered in the planner, each backed by a template. */
export const CATEGORY_TEMPLATES: { category: Category; label: string; template: string }[] = [
  { category: 'push', label: 'Push Day', template: 'push' },
  { category: 'pull', label: 'Pull Day', template: 'pull' },
  { category: 'legs', label: 'Leg Day', template: 'legs' },
  { category: 'upper', label: 'Upper Body', template: 'upper_a' },
  { category: 'lower', label: 'Lower Body', template: 'lower_a' },
  { category: 'full', label: 'Full Body', template: 'full_a' }
];

/** Which templates a comeback plan uses for a given number of days. */
const COMEBACK_SPLITS: Record<number, string[]> = {
  1: ['full_a'],
  2: ['full_a', 'full_b'],
  3: ['full_a', 'lower_a', 'upper_a'],
  4: ['upper_a', 'lower_a', 'upper_b', 'lower_b']
};

/** A comeback plan never schedules more than this many gym days a week. */
export const COMEBACK_MAX_DAYS = 4;

const BARBELL_UPGRADES: Record<string, string> = {
  'dumbbell-bench-press': 'barbell-bench-press',
  'goblet-squat': 'back-squat',
  'dumbbell-romanian-deadlift': 'romanian-deadlift'
};

// ---------------------------------------------------------------------------
// Equipment-aware exercise choice
// ---------------------------------------------------------------------------

/**
 * Returns the exercise if the user has its equipment, otherwise the first
 * listed alternative they can do, otherwise any beginner-friendly exercise for
 * the same muscle. Bodyweight is always treated as available.
 */
export function chooseExercise(slug: string, equipment: Equipment[]): Exercise {
  const have = new Set<Equipment>([...equipment, 'bodyweight']);
  const wanted = exerciseBySlug(slug);
  if (have.has(wanted.equipment)) return wanted;
  for (const alt of wanted.alternatives) {
    const e = EXERCISE_BY_SLUG.get(alt);
    if (e && have.has(e.equipment)) return e;
  }
  const sameMuscle = EXERCISES.filter((e) => e.muscle === wanted.muscle && have.has(e.equipment));
  return sameMuscle.find((e) => e.beginner) ?? sameMuscle[0] ?? wanted;
}

/** Alternatives for an exercise that the user's equipment allows. */
export function availableAlternatives(exercise: Exercise, equipment: Equipment[]): Exercise[] {
  const have = new Set<Equipment>([...equipment, 'bodyweight']);
  const listed = exercise.alternatives
    .map((s) => EXERCISE_BY_SLUG.get(s))
    .filter((e): e is Exercise => !!e && have.has(e.equipment));
  const extra = EXERCISES.filter(
    (e) => e.muscle === exercise.muscle && e.id !== exercise.id && have.has(e.equipment) && !listed.includes(e)
  );
  return [...listed, ...extra];
}

// ---------------------------------------------------------------------------
// Sets and reps
// ---------------------------------------------------------------------------

const ISOLATION = new Set(['lateral-raise', 'face-pull', 'dumbbell-curl', 'cable-curl', 'hammer-curl', 'barbell-curl',
  'rope-pushdown', 'overhead-dumbbell-extension', 'leg-extension', 'lying-leg-curl', 'standing-calf-raise',
  'cable-fly', 'cable-kickback']);
const TIMED_OR_CONTROL = new Set(['plank', 'dead-bug', 'bird-dog', 'pallof-press']);

export function defaultPrescription(slug: string, experience: Experience): { sets: number; reps: number } {
  if (TIMED_OR_CONTROL.has(slug)) return { sets: experience === 'experienced' ? 3 : 2, reps: 10 };
  const isolation = ISOLATION.has(slug);
  if (experience === 'experienced') return { sets: 3, reps: isolation ? 12 : 8 };
  return { sets: 3, reps: isolation ? 12 : 10 };
}

/** The week of the programme that `today` falls in, starting at 1. */
export function programWeek(program: Pick<Program, 'start_date' | 'total_weeks'>, today: Date): number {
  const days = daysBetween(parseLocalDate(program.start_date), today);
  return Math.min(program.total_weeks, Math.max(1, Math.floor(days / 7) + 1));
}

/**
 * Sets to perform this week. A comeback plan eases in: two working sets in
 * weeks 1–2, then the full prescription. It never adds sets beyond the plan.
 */
export function setsForWeek(planned: number, program: Pick<Program, 'kind'> | null, week: number): number {
  if (program?.kind === 'comeback' && week <= 2) return Math.min(planned, 2);
  return planned;
}

// ---------------------------------------------------------------------------
// Building rows
// ---------------------------------------------------------------------------

interface Built {
  program: Program;
  workouts: ProgramWorkout[];
  exercises: ProgramExercise[];
}

function base(userId: string) {
  const ts = nowIso();
  return { id: newId(), user_id: userId, created_at: ts, updated_at: ts, deleted_at: null };
}

export function buildWorkoutFromTemplate(
  templateKey: string,
  programId: string,
  profile: Pick<Profile, 'user_id' | 'equipment' | 'experience'>,
  weekday: number | null,
  position: number
): { workout: ProgramWorkout; exercises: ProgramExercise[] } {
  const t = TEMPLATES[templateKey];
  if (!t) throw new Error(`Unknown template ${templateKey}`);
  const workout: ProgramWorkout = {
    ...base(profile.user_id), program_id: programId, name: t.name, category: t.category, weekday, position
  };
  const useBarbell = profile.experience === 'experienced' && profile.equipment.includes('barbells');
  const exercises = t.slugs.map((slug, i) => {
    const chosen = chooseExercise(useBarbell ? BARBELL_UPGRADES[slug] ?? slug : slug, profile.equipment);
    const rx = defaultPrescription(chosen.slug, profile.experience);
    return {
      ...base(profile.user_id), program_workout_id: workout.id, exercise_id: chosen.id,
      position: i, sets: rx.sets, reps: rx.reps, weight_kg: null, rest_seconds: 90
    } satisfies ProgramExercise;
  });
  return { workout, exercises };
}

/**
 * The Gym Comeback programme: 8 weeks, at most four gym days, full-body or
 * upper/lower splits, conservative volume. Weights start empty: the first
 * session records what feels manageable.
 */
export function buildComebackProgram(profile: Profile, startDate: string): Built {
  const days = [...new Set(profile.training_days)]
    .filter((d) => d >= 0 && d <= 6)
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .slice(0, COMEBACK_MAX_DAYS);
  const dayList = days.length ? days : [1, 4];
  const split = COMEBACK_SPLITS[dayList.length] ?? COMEBACK_SPLITS[2]!;
  const program: Program = {
    ...base(profile.user_id), name: 'Gym Comeback', kind: 'comeback', goal: profile.goals[0] ?? null,
    days_per_week: dayList.length, total_weeks: 8, start_date: startDate, is_active: true
  };
  const workouts: ProgramWorkout[] = [];
  const exercises: ProgramExercise[] = [];
  split.forEach((key, i) => {
    const built = buildWorkoutFromTemplate(key, program.id, profile, dayList[i] ?? null, i);
    workouts.push(built.workout);
    exercises.push(...built.exercises);
  });
  return { program, workouts, exercises };
}
