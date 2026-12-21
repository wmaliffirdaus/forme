import { startOfWeek } from '../lib/dates';
import type { SessionSet, WorkoutSession } from './types';

/** Sets that count: completed, not deleted, from completed sessions. */
export function countedSets(sets: SessionSet[], sessions: WorkoutSession[]): SessionSet[] {
  const done = new Set(sessions.filter((s) => s.status === 'completed' && !s.deleted_at).map((s) => s.id));
  return sets.filter((x) => !x.deleted_at && x.completed_at && done.has(x.session_id));
}

export interface PreviousPerformance {
  sessionId: string;
  date: string;
  sets: { weight_kg: number; reps: number }[];
}

/**
 * The most recent completed session that included this exercise, excluding
 * the session in progress.
 */
export function previousPerformance(
  exerciseId: string,
  sets: SessionSet[],
  sessions: WorkoutSession[],
  excludeSessionId?: string
): PreviousPerformance | null {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const relevant = countedSets(sets, sessions).filter(
    (x) => x.exercise_id === exerciseId && x.session_id !== excludeSessionId
  );
  if (!relevant.length) return null;
  let latest: WorkoutSession | undefined;
  for (const x of relevant) {
    const s = byId.get(x.session_id);
    if (s && (!latest || s.started_at > latest.started_at)) latest = s;
  }
  if (!latest) return null;
  const lastSets = relevant
    .filter((x) => x.session_id === latest!.id)
    .sort((a, b) => a.set_number - b.set_number)
    .map((x) => ({ weight_kg: Number(x.weight_kg), reps: x.reps }));
  return { sessionId: latest.id, date: latest.started_at, sets: lastSets };
}

export interface BestSet {
  weight_kg: number;
  reps: number;
}

/** Heaviest completed set (ties broken by more reps), excluding a session. */
export function bestSet(
  exerciseId: string,
  sets: SessionSet[],
  sessions: WorkoutSession[],
  excludeSessionId?: string
): BestSet | null {
  let best: BestSet | null = null;
  for (const x of countedSets(sets, sessions)) {
    if (x.exercise_id !== exerciseId || x.session_id === excludeSessionId || x.reps <= 0) continue;
    const w = Number(x.weight_kg);
    if (!best || w > best.weight_kg || (w === best.weight_kg && x.reps > best.reps)) {
      best = { weight_kg: w, reps: x.reps };
    }
  }
  return best;
}

/**
 * A set is a personal record when it beats the previous best: more weight, or
 * the same weight for more reps. The very first time an exercise is logged is
 * not called a record; there is nothing to beat yet.
 */
export function isPersonalRecord(weightKg: number, reps: number, previousBest: BestSet | null): boolean {
  if (!previousBest || reps <= 0 || weightKg <= 0) return false;
  return weightKg > previousBest.weight_kg || (weightKg === previousBest.weight_kg && reps > previousBest.reps);
}

/** Summarises previous sets for display, e.g. "3 × 8 at 40 kg". */
export function summariseSets(sets: { weight_kg: number; reps: number }[], format: (kg: number) => string): string {
  if (!sets.length) return '';
  const first = sets[0]!;
  const same = sets.every((s) => s.weight_kg === first.weight_kg && s.reps === first.reps);
  if (same) return `${sets.length} × ${first.reps} at ${format(first.weight_kg)}`;
  return sets.map((s) => `${format(s.weight_kg)} × ${s.reps}`).join(', ');
}

/** Completed sessions whose start falls in the week containing `today`. */
export function sessionsThisWeek(sessions: WorkoutSession[], today: Date = new Date()): WorkoutSession[] {
  const start = startOfWeek(today).getTime();
  const end = start + 7 * 86_400_000;
  return sessions.filter((s) => {
    if (s.status !== 'completed' || s.deleted_at) return false;
    const t = new Date(s.started_at).getTime();
    return t >= start && t < end;
  });
}
