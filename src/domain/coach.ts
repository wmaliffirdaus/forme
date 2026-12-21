import { EXERCISES, EXERCISE_BY_ID } from '../data/exercises';
import { addDays, localDate, startOfWeek } from '../lib/dates';
import { stepWeight, formatWeight } from '../lib/units';
import { countedSets } from './history';
import { availableAlternatives, avoidedSlugs, programWeek, setsForWeek, currentPhase } from './program';
import type {
  Muscle, Profile, Program, ProgramExercise, ProgramWorkout, RecoveryCheckin, SessionSet, WorkoutSession
} from './types';

// The Smart Coach is a set of transparent rules over the user's own records.
// It explains every suggestion, never changes the plan by itself, and never
// suggests more than one small step up at a time.

export type CoachAction =
  | { type: 'set_weight'; programExerciseId: string; weightKg: number }
  | { type: 'set_reps'; programExerciseId: string; reps: number }
  | { type: 'swap'; programExerciseId: string; exerciseId: string }
  | { type: 'link'; to: string; label: string };

export interface Recommendation {
  /** Stable while the situation is the same, so a dismissal sticks. */
  id: string;
  kind: 'recovery' | 'return' | 'consistency' | 'progress' | 'ease' | 'balance' | 'alternative' | 'start' | 'phase';
  title: string;
  body: string;
  why: string;
  action?: CoachAction;
}

export interface CoachInput {
  profile: Pick<Profile, 'units' | 'equipment' | 'experience'>;
  program: Program | null;
  workouts: ProgramWorkout[];
  exercisesByWorkout: Map<string, ProgramExercise[]>;
  sessions: WorkoutSession[];
  sets: SessionSet[];
  checkins: RecoveryCheckin[];
  today: Date;
}

const DAY = 86_400_000;

/** Recent recovery is poor when the latest check-ins (last 3 days) show high soreness or low energy. */
export function recoveryIsPoor(checkins: RecoveryCheckin[], today: Date): boolean {
  const since = localDate(addDays(today, -2));
  const recent = checkins.filter((c) => c.kind === 'daily' && !c.deleted_at && c.day >= since && c.day <= localDate(today));
  return recent.some((c) => (c.soreness ?? 0) >= 4 || (c.energy ?? 5) <= 2);
}

interface Performance {
  sessionId: string;
  date: string;
  weightKg: number;
  setsAtTarget: number;
  totalReps: number;
  setCount: number;
}

/** How the exercise went in each of the latest completed sessions, newest first. */
function recentPerformances(exerciseId: string, targetReps: number, sessions: WorkoutSession[], sets: SessionSet[], limit = 2): Performance[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const grouped = new Map<string, SessionSet[]>();
  for (const x of countedSets(sets, sessions)) {
    if (x.exercise_id !== exerciseId) continue;
    grouped.set(x.session_id, [...(grouped.get(x.session_id) ?? []), x]);
  }
  return [...grouped.entries()]
    .map(([sessionId, xs]) => {
      // The working weight is the heaviest weight used for most sets.
      const weightKg = Math.max(...xs.map((x) => Number(x.weight_kg)));
      const atWeight = xs.filter((x) => Number(x.weight_kg) === weightKg);
      return {
        sessionId,
        date: byId.get(sessionId)!.started_at,
        weightKg,
        setsAtTarget: atWeight.filter((x) => x.reps >= targetReps).length,
        totalReps: atWeight.reduce((t, x) => t + x.reps, 0),
        setCount: atWeight.length
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

/** Muscles worth balancing, with a simple reason each. */
const BALANCE: Partial<Record<Muscle, string>> = {
  back: 'Pulling work balances pressing and supports posture.',
  legs: 'Leg strength carries over to everything else, including daily life.',
  glutes: 'Strong glutes protect your lower back and knees.',
  chest: 'A pressing movement keeps your upper body balanced.'
};

export function coachRecommendations(input: CoachInput): Recommendation[] {
  const { profile, program, workouts, exercisesByWorkout, sessions, sets, checkins, today } = input;
  const recs: Recommendation[] = [];
  const completed = sessions.filter((s) => s.status === 'completed' && !s.deleted_at).sort((a, b) => b.started_at.localeCompare(a.started_at));
  const poorRecovery = recoveryIsPoor(checkins, today);
  const weekKey = localDate(startOfWeek(today));

  // 0. No history yet.
  if (completed.length === 0) {
    recs.push({
      id: 'start',
      kind: 'start',
      title: 'Start with one session',
      body: 'Your first workout sets the baseline: choose weights that feel easy, and focus on smooth, controlled reps.',
      why: 'The coach learns from what you log. After two sessions with an exercise it can tell when you are ready for a small step up.',
      action: { type: 'link', to: '/workout', label: 'See my plan' }
    });
    return recs;
  }

  // 1. Recovery first: nothing else should push when the body says rest.
  if (poorRecovery) {
    recs.push({
      id: `recovery:${localDate(today)}`,
      kind: 'recovery',
      title: 'Take it easier for a few days',
      body: 'Your recent check-ins show high soreness or low energy. Keep weights as they are, drop a set if needed, or take an extra rest day.',
      why: 'Strength is built during recovery, not during the workout. Pushing through fatigue raises injury risk and rarely speeds up progress. Pain is a signal to stop, not to push.',
      action: { type: 'link', to: '/recovery', label: 'Open recovery' }
    });
  }

  // 2. Welcome back after a break.
  const last = completed[0]!;
  const daysAway = Math.floor((today.getTime() - new Date(last.started_at).getTime()) / DAY);
  if (daysAway >= 10) {
    recs.push({
      id: `return:${last.id}`,
      kind: 'return',
      title: 'Welcome back',
      body: `It has been ${daysAway} days since your last workout. For your next session, do 2 sets per exercise and use the same or slightly lighter weights.`,
      why: 'After a break, muscles recover strength quickly but tendons and joints need a little time. An easy first session gets you back without the heavy soreness that makes the second one hard.'
    });
  }

  // 3. Phase change in a comeback plan.
  if (program?.kind === 'comeback') {
    const week = programWeek(program, today);
    const phase = currentPhase(program, today);
    if (week === phase.weeks[0] && phase.index > 0) {
      recs.push({
        id: `phase:${program.id}:${phase.index}`,
        kind: 'phase',
        title: `Week ${week}: ${phase.name} phase`,
        body: phase.focus,
        why: phase.effort,
        action: { type: 'link', to: '/comeback', label: 'See my comeback' }
      });
    }
  }

  // 4. Consistency: two full weeks below the plan → suggest a plan that fits.
  if (program) {
    const planned = workouts.filter((w) => w.weekday !== null).length;
    const thisWeek = startOfWeek(today);
    const counts = [1, 2].map((n) => {
      const start = addDays(thisWeek, -7 * n).getTime();
      return completed.filter((s) => {
        const t = new Date(s.started_at).getTime();
        return t >= start && t < start + 7 * DAY;
      }).length;
    });
    const started = new Date(program.start_date).getTime() <= addDays(thisWeek, -14).getTime();
    if (started && planned >= 3 && counts.every((c) => c < planned - 1)) {
      recs.push({
        id: `consistency:${weekKey}`,
        kind: 'consistency',
        title: `Plan ${Math.max(2, Math.max(...counts))} days a week for now`,
        body: `You trained ${counts[1]} and ${counts[0]} times in the last two weeks against ${planned} planned. A plan you can keep beats a perfect one. Move a workout to a rest day and build up later.`,
        why: 'Consistency drives results far more than any single session. Matching the plan to your real week removes the feeling of falling behind.',
        action: { type: 'link', to: '/workout', label: 'Adjust my week' }
      });
    }
  }

  // 5. Per-exercise progression, holds and alternatives (active plan only).
  const avoid = avoidedSlugs(program?.assessment);
  const allowProgress = !poorRecovery && (program?.kind !== 'comeback' || (program && currentPhase(program, today).index === 2));
  const week = program ? programWeek(program, today) : 1;
  const progress: Recommendation[] = [];
  const ease: Recommendation[] = [];
  const alternatives: Recommendation[] = [];
  const seen = new Set<string>();

  for (const w of workouts) {
    const planList = exercisesByWorkout.get(w.id) ?? [];
    const planIds = new Set(planList.map((p) => p.exercise_id));
    // A session ended early says nothing about the exercises it never reached,
    // so only sessions where most of the plan was done count as a skip.
    const mostlyDone = (sessionId: string) =>
      new Set(sets.filter((x) => x.session_id === sessionId && !x.deleted_at && planIds.has(x.exercise_id)).map((x) => x.exercise_id)).size >= Math.ceil(planIds.size / 2);
    const recent = completed.filter((s) => s.program_workout_id === w.id).slice(0, 2);
    const recentFull = recent.length === 2 && recent.every((s) => mostlyDone(s.id));
    for (const pe of planList) {
      const ex = EXERCISE_BY_ID.get(pe.exercise_id);
      if (!ex || seen.has(pe.exercise_id)) continue;
      seen.add(pe.exercise_id);
      const targetSets = setsForWeek(pe.sets, program, week);
      const perf = recentPerformances(pe.exercise_id, pe.reps, sessions, sets);

      // Skipped in the last two sessions of its workout → offer an alternative.
      if (recentFull && recent.every((s) => !sets.some((x) => x.session_id === s.id && x.exercise_id === pe.exercise_id && !x.deleted_at))) {
        const alt = availableAlternatives(ex, profile.equipment).find((a) => !avoid.has(a.slug));
        if (alt) {
          alternatives.push({
            id: `alternative:${pe.id}:${alt.id}`,
            kind: 'alternative',
            title: `Swap ${ex.name.toLowerCase()}?`,
            body: `You skipped it in your last two ${w.name} sessions. ${alt.name} works the same muscles and may suit you better.`,
            why: 'The best exercise is one you will actually do. Swapping keeps the muscle trained without forcing a movement that does not feel right.',
            action: { type: 'swap', programExerciseId: pe.id, exerciseId: alt.id }
          });
        }
        continue;
      }
      if (perf.length < 2) continue;
      const [a, b] = perf as [Performance, Performance];
      const sameWeight = a.weightKg === b.weightKg;
      const hitAll = (p: Performance) => p.setsAtTarget >= targetSets;

      if (sameWeight && hitAll(a) && hitAll(b) && allowProgress) {
        if (a.weightKg > 0) {
          const next = stepWeight(a.weightKg, 1, profile.units);
          progress.push({
            id: `progress:${pe.id}:${a.weightKg}`,
            kind: 'progress',
            title: `${ex.name}: try ${formatWeight(next, profile.units)}`,
            body: `You completed every set of ${pe.reps} reps at ${formatWeight(a.weightKg, profile.units)} in your last two sessions. One small step up keeps progress steady. If your form slips, go back.`,
            why: 'Progressive overload means adding a little load only once the current weight is mastered. Two good sessions in a row show you are ready.',
            action: { type: 'set_weight', programExerciseId: pe.id, weightKg: next }
          });
        } else if (pe.reps < 20) {
          const reps = Math.min(50, pe.reps + 2);
          progress.push({
            id: `progress-reps:${pe.id}:${pe.reps}`,
            kind: 'progress',
            title: `${ex.name}: aim for ${reps} reps`,
            body: `You hit ${pe.reps} reps on every set in your last two sessions. Add two reps per set next time.`,
            why: 'For bodyweight exercises, more reps (with the same clean form) is the way to progress.',
            action: { type: 'set_reps', programExerciseId: pe.id, reps }
          });
        }
      } else if (sameWeight && a.weightKg > 0 && a.setCount > 0 && b.setCount > 0 &&
        a.totalReps < pe.reps * a.setCount * 0.75 && b.totalReps < pe.reps * b.setCount * 0.75) {
        const lighter = stepWeight(a.weightKg, -1, profile.units);
        ease.push({
          id: `ease:${pe.id}:${a.weightKg}`,
          kind: 'ease',
          title: `${ex.name}: go a little lighter`,
          body: `At ${formatWeight(a.weightKg, profile.units)} you have fallen well short of ${pe.reps} reps twice. Dropping to ${formatWeight(lighter, profile.units)} lets you complete the sets with good form.`,
          why: 'Finishing your planned reps with control builds more strength than grinding out a few heavy, ragged ones.',
          action: { type: 'set_weight', programExerciseId: pe.id, weightKg: lighter }
        });
      }
    }
  }
  recs.push(...ease, ...progress.slice(0, 3), ...alternatives);

  // 6. Balance: a major muscle untrained for two weeks while training regularly.
  const since = addDays(today, -14);
  const recentSessions = completed.filter((s) => new Date(s.started_at) >= since);
  if (recentSessions.length >= 2) {
    const ids = new Set(recentSessions.map((s) => s.id));
    const trained = new Set(countedSets(sets, sessions).filter((x) => ids.has(x.session_id)).map((x) => EXERCISE_BY_ID.get(x.exercise_id)?.muscle));
    const have = new Set([...profile.equipment, 'bodyweight']);
    for (const [muscle, reason] of Object.entries(BALANCE) as [Muscle, string][]) {
      if (trained.has(muscle)) continue;
      const pick = EXERCISES.find((e) => e.muscle === muscle && e.beginner && have.has(e.equipment) && !avoid.has(e.slug))
        ?? EXERCISES.find((e) => e.muscle === muscle && have.has(e.equipment) && !avoid.has(e.slug));
      if (!pick) continue;
      recs.push({
        id: `balance:${muscle}:${weekKey}`,
        kind: 'balance',
        title: `Add some ${muscle} work`,
        body: `Your recent workouts had no ${muscle} exercises. ${pick.name} is a simple option with your equipment.`,
        why: reason,
        action: { type: 'link', to: `/exercises/${pick.slug}`, label: `View ${pick.name.toLowerCase()}` }
      });
      break; // one balance tip at a time
    }
  }

  return recs;
}
