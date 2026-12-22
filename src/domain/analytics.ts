import { EXERCISE_BY_ID } from '../data/exercises';
import { addDays, localDate, startOfWeek } from '../lib/dates';
import { countedSets } from './history';
import type { Muscle, RecoveryCheckin, SessionSet, WorkoutSession } from './types';

// All analytics derive from logged sets of completed sessions. Nothing is
// estimated or filled in: a week without training is a zero, not a gap
// smoothed over.

/**
 * Estimated one-rep max (Epley). Only meaningful for 1–12 reps; higher-rep
 * sets return null rather than an unreliable number.
 */
export function estimatedOneRepMax(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps <= 0 || reps > 12) return null;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export interface WeekSummary {
  start: Date;
  workouts: number;
  sets: number;
  volumeKg: number;
  minutes: number;
}

/** The last `weeks` calendar weeks (Monday start), oldest first, including the current one. */
export function weeklySummary(sessions: WorkoutSession[], sets: SessionSet[], today: Date, weeks = 8): WeekSummary[] {
  const first = addDays(startOfWeek(today), -7 * (weeks - 1));
  const out: WeekSummary[] = Array.from({ length: weeks }, (_, i) => ({
    start: addDays(first, i * 7), workouts: 0, sets: 0, volumeKg: 0, minutes: 0
  }));
  const index = (iso: string) => Math.floor((startOfWeek(new Date(iso)).getTime() - first.getTime()) / (7 * 86_400_000) + 0.01);
  const done = new Map<string, number>();
  for (const s of sessions) {
    if (s.status !== 'completed' || s.deleted_at) continue;
    const i = index(s.started_at);
    if (i < 0 || i >= weeks) continue;
    done.set(s.id, i);
    out[i]!.workouts += 1;
    out[i]!.minutes += Math.round((s.duration_seconds ?? 0) / 60);
  }
  for (const x of countedSets(sets, sessions)) {
    const i = done.get(x.session_id);
    if (i === undefined) continue;
    out[i]!.sets += 1;
    out[i]!.volumeKg += Number(x.weight_kg) * x.reps;
  }
  for (const w of out) w.volumeKg = Math.round(w.volumeKg);
  return out;
}

/** Weeks (of the last `weeks`) with at least one workout. Rest weeks are not failures; this is shown as a count, never a broken streak. */
export function activeWeeks(summary: WeekSummary[]): number {
  return summary.filter((w) => w.workouts > 0).length;
}

export interface ExercisePoint {
  sessionId: string;
  date: string;
  topWeightKg: number;
  topReps: number;
  oneRepMax: number | null;
  sets: number;
  volumeKg: number;
}

/** One point per completed session that included the exercise, oldest first. */
export function exerciseHistory(exerciseId: string, sessions: WorkoutSession[], sets: SessionSet[]): ExercisePoint[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const points = new Map<string, ExercisePoint>();
  for (const x of countedSets(sets, sessions)) {
    if (x.exercise_id !== exerciseId) continue;
    const s = byId.get(x.session_id)!;
    const w = Number(x.weight_kg);
    const p = points.get(s.id) ?? { sessionId: s.id, date: s.started_at, topWeightKg: 0, topReps: 0, oneRepMax: null, sets: 0, volumeKg: 0 };
    p.sets += 1;
    p.volumeKg += w * x.reps;
    if (w > p.topWeightKg || (w === p.topWeightKg && x.reps > p.topReps)) {
      p.topWeightKg = w;
      p.topReps = x.reps;
    }
    const e = estimatedOneRepMax(w, x.reps);
    if (e !== null && (p.oneRepMax === null || e > p.oneRepMax)) p.oneRepMax = e;
    points.set(s.id, p);
  }
  return [...points.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Exercises the user has logged, most recently used first. */
export function loggedExercises(sessions: WorkoutSession[], sets: SessionSet[]): { exerciseId: string; lastDate: string; sessions: number }[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const seen = new Map<string, { last: string; sessions: Set<string> }>();
  for (const x of countedSets(sets, sessions)) {
    const s = byId.get(x.session_id)!;
    const e = seen.get(x.exercise_id) ?? { last: '', sessions: new Set() };
    if (s.started_at > e.last) e.last = s.started_at;
    e.sessions.add(s.id);
    seen.set(x.exercise_id, e);
  }
  return [...seen.entries()]
    .map(([exerciseId, e]) => ({ exerciseId, lastDate: e.last, sessions: e.sessions.size }))
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate));
}

export interface PersonalRecord {
  exerciseId: string;
  weightKg: number;
  reps: number;
  date: string;
  sessionId: string;
  /** True when it was set in the last 14 days. */
  recent: boolean;
}

/**
 * Heaviest set per exercise (ties: more reps), dated by when it was first
 * achieved. Bodyweight-only exercises (0 kg) use the most reps instead.
 */
export function personalRecords(sessions: WorkoutSession[], sets: SessionSet[], today: Date): PersonalRecord[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const best = new Map<string, PersonalRecord>();
  const ordered = countedSets(sets, sessions)
    .map((x) => ({ x, s: byId.get(x.session_id)! }))
    .sort((a, b) => a.s.started_at.localeCompare(b.s.started_at) || (a.x.completed_at ?? '').localeCompare(b.x.completed_at ?? ''));
  for (const { x, s } of ordered) {
    const w = Number(x.weight_kg);
    if (x.reps <= 0) continue;
    const b = best.get(x.exercise_id);
    if (!b || w > b.weightKg || (w === b.weightKg && x.reps > b.reps)) {
      best.set(x.exercise_id, { exerciseId: x.exercise_id, weightKg: w, reps: x.reps, date: s.started_at, sessionId: s.id, recent: false });
    }
  }
  const cutoff = addDays(today, -14).getTime();
  return [...best.values()]
    .map((r) => ({ ...r, recent: new Date(r.date).getTime() >= cutoff }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Working sets per primary muscle since a date. */
export function setsPerMuscle(sessions: WorkoutSession[], sets: SessionSet[], since: Date): { muscle: Muscle; sets: number }[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const counts = new Map<Muscle, number>();
  for (const x of countedSets(sets, sessions)) {
    if (new Date(byId.get(x.session_id)!.started_at) < since) continue;
    const m = EXERCISE_BY_ID.get(x.exercise_id)?.muscle;
    if (m) counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return [...counts.entries()].map(([muscle, n]) => ({ muscle, sets: n })).sort((a, b) => b.sets - a.sets);
}

// ---------------------------------------------------------------------------
// Recovery
// ---------------------------------------------------------------------------

export interface RecoveryDay {
  day: string;
  energy: number | null;
  soreness: number | null;
  sleepHours: number | null;
}

/** One entry per day for the last `days` days (oldest first); days without a check-in stay empty. */
export function recoveryTrend(checkins: RecoveryCheckin[], today: Date, days = 14): RecoveryDay[] {
  const daily = new Map(checkins.filter((c) => c.kind === 'daily' && !c.deleted_at).map((c) => [c.day, c]));
  return Array.from({ length: days }, (_, i) => {
    const day = localDate(addDays(today, i - days + 1));
    const c = daily.get(day);
    return {
      day,
      energy: c?.energy ?? null,
      soreness: c?.soreness ?? null,
      sleepHours: c?.sleep_minutes != null ? Math.round((c.sleep_minutes / 60) * 10) / 10 : null
    };
  });
}

export interface RecoveryAdvice {
  level: 'ready' | 'easy' | 'rest';
  title: string;
  body: string;
}

/**
 * Simple, conservative guidance from today's check-in. It never suggests
 * training through pain, and it is advice, not a diagnosis.
 */
export function recoveryAdvice(c: Pick<RecoveryCheckin, 'energy' | 'soreness' | 'sleep_minutes'> | null): RecoveryAdvice | null {
  if (!c || (c.energy == null && c.soreness == null && c.sleep_minutes == null)) return null;
  const soreness = c.soreness ?? 0;
  const energy = c.energy ?? 3;
  const sleep = c.sleep_minutes;
  if (soreness >= 4 || energy <= 1) {
    return {
      level: 'rest',
      title: 'Recovery day',
      body: 'Your check-in suggests a rest day. A walk or gentle stretching is enough today. If anything hurts sharply or in a joint, rest it and get it checked.'
    };
  }
  if (soreness === 3 || energy === 2 || (sleep != null && sleep < 360)) {
    return {
      level: 'easy',
      title: 'Go lighter today',
      body: 'Train if you feel like it, but keep it easy: drop a set, keep last time\'s weights, and stop well before failure. Skip any exercise that causes pain.'
    };
  }
  return { level: 'ready', title: 'Ready to train', body: 'You\'re recovered. Train as planned and keep good form on every rep.' };
}
