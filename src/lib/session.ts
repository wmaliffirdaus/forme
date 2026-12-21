import { db } from './db';
import { newId, nowIso } from './ids';
import { saveRows, softDelete } from './repo';
import { previousPerformance } from '../domain/history';
import { defaultPrescription, programWeek, setsForWeek } from '../domain/program';
import { EXERCISE_BY_ID } from '../data/exercises';
import type { Experience, Program, ProgramExercise, ProgramWorkout, SessionSet, WorkoutSession } from '../domain/types';

/** What the session asks for, per exercise. Snapshot at start, kept on this device. */
export interface PlanItem {
  exercise_id: string;
  sets: number;
  reps: number;
  /** Starting weight for the first set, in kg. */
  weight_kg: number;
  rest_seconds: number;
  skipped?: boolean;
}

const planKey = (sessionId: string) => `session-plan:${sessionId}`;

export async function getSessionPlan(session: WorkoutSession): Promise<PlanItem[]> {
  const saved = (await db.meta.get(planKey(session.id)))?.value;
  if (saved) return JSON.parse(saved) as PlanItem[];
  // Opened on another device: rebuild from the programme, then from the sets.
  const sets = (await db.session_sets.where('session_id').equals(session.id).toArray()).filter((s) => !s.deleted_at);
  const items: PlanItem[] = [];
  if (session.program_workout_id) {
    const ex = (await db.program_exercises.where('program_workout_id').equals(session.program_workout_id).toArray())
      .filter((e) => !e.deleted_at)
      .sort((a, b) => a.position - b.position);
    for (const e of ex) items.push({ exercise_id: e.exercise_id, sets: e.sets, reps: e.reps, weight_kg: e.weight_kg ?? 0, rest_seconds: e.rest_seconds });
  }
  for (const s of sets) {
    while (items.length <= s.exercise_position) items.push({ exercise_id: s.exercise_id, sets: 3, reps: 10, weight_kg: 0, rest_seconds: 90 });
    items[s.exercise_position]!.exercise_id = s.exercise_id;
  }
  return items;
}

export async function saveSessionPlan(sessionId: string, items: PlanItem[]): Promise<void> {
  await db.meta.put({ key: planKey(sessionId), value: JSON.stringify(items) });
}

async function history() {
  const [sessions, sets] = await Promise.all([db.workout_sessions.toArray(), db.session_sets.toArray()]);
  return { sessions, sets };
}

/** Starting weight: the plan's weight, else the last weight used, else empty. */
async function startingWeight(exerciseId: string, planned: number | null): Promise<number> {
  if (planned !== null && planned > 0) return planned;
  const { sessions, sets } = await history();
  const prev = previousPerformance(exerciseId, sets, sessions);
  return prev?.sets[0]?.weight_kg ?? 0;
}

export async function startSession(opts: {
  userId: string;
  program: Program | null;
  workout: ProgramWorkout | null;
  exercises: ProgramExercise[];
  name?: string;
  today?: Date;
}): Promise<string> {
  const { userId, program, workout, exercises } = opts;
  const week = program ? programWeek(program, opts.today ?? new Date()) : 1;
  const ts = nowIso();
  const session: WorkoutSession = {
    id: newId(), user_id: userId, created_at: ts, updated_at: ts, deleted_at: null,
    program_id: program?.id ?? null, program_workout_id: workout?.id ?? null,
    name: workout?.name ?? opts.name ?? 'Quick workout', status: 'in_progress', started_at: ts,
    ended_at: null, duration_seconds: null, notes: null
  };
  const plan: PlanItem[] = [];
  for (const e of exercises) {
    plan.push({
      exercise_id: e.exercise_id,
      sets: setsForWeek(e.sets, program, week),
      reps: e.reps,
      weight_kg: await startingWeight(e.exercise_id, e.weight_kg),
      rest_seconds: e.rest_seconds
    });
  }
  await saveSessionPlan(session.id, plan);
  await saveRows('workout_sessions', [session]);
  return session.id;
}

export async function addExerciseToSession(session: WorkoutSession, exerciseId: string, experience: Experience): Promise<number> {
  const plan = await getSessionPlan(session);
  const ex = EXERCISE_BY_ID.get(exerciseId);
  const rx = defaultPrescription(ex?.slug ?? '', experience);
  plan.push({ exercise_id: exerciseId, sets: rx.sets, reps: rx.reps, weight_kg: await startingWeight(exerciseId, null), rest_seconds: 90 });
  await saveSessionPlan(session.id, plan);
  return plan.length - 1;
}

/** Swaps an exercise for this session only. Sets already logged stay as they were. */
export async function swapExerciseInSession(session: WorkoutSession, position: number, exerciseId: string): Promise<void> {
  const plan = await getSessionPlan(session);
  const item = plan[position];
  if (!item) return;
  plan[position] = { ...item, exercise_id: exerciseId, weight_kg: await startingWeight(exerciseId, null), skipped: false };
  await saveSessionPlan(session.id, plan);
}

export async function setSkipped(session: WorkoutSession, position: number, skipped: boolean): Promise<void> {
  const plan = await getSessionPlan(session);
  if (!plan[position]) return;
  plan[position] = { ...plan[position]!, skipped };
  await saveSessionPlan(session.id, plan);
}

export async function logSet(session: WorkoutSession, position: number, exerciseId: string, weightKg: number, reps: number): Promise<SessionSet> {
  const existing = (await db.session_sets.where('session_id').equals(session.id).toArray()).filter(
    (s) => !s.deleted_at && s.exercise_position === position
  );
  const next = existing.reduce((m, s) => Math.max(m, s.set_number), 0) + 1;
  const ts = nowIso();
  const row: SessionSet = {
    id: newId(), user_id: session.user_id, created_at: ts, updated_at: ts, deleted_at: null,
    session_id: session.id, exercise_id: exerciseId, exercise_position: position,
    set_number: Math.min(next, 20), weight_kg: Math.max(0, weightKg), reps: Math.max(0, Math.min(100, reps)), completed_at: ts
  };
  const [saved] = await saveRows('session_sets', [row]);
  return saved!;
}

export async function updateSet(set: SessionSet, weightKg: number, reps: number): Promise<void> {
  await saveRows('session_sets', [{ ...set, weight_kg: Math.max(0, weightKg), reps: Math.max(0, Math.min(100, reps)) }]);
}

export async function deleteSet(set: SessionSet): Promise<void> {
  await softDelete('session_sets', [set.id]);
}

export async function finishSession(session: WorkoutSession, notes: string): Promise<void> {
  const end = nowIso();
  const duration = Math.max(0, Math.round((Date.parse(end) - Date.parse(session.started_at)) / 1000));
  await saveRows('workout_sessions', [{ ...session, status: 'completed', ended_at: end, duration_seconds: duration, notes: notes.trim() || null }]);
  await db.meta.delete(planKey(session.id));
}

export async function discardSession(session: WorkoutSession): Promise<void> {
  const sets = (await db.session_sets.where('session_id').equals(session.id).toArray()).filter((s) => !s.deleted_at);
  await softDelete('session_sets', sets.map((s) => s.id));
  await saveRows('workout_sessions', [{ ...session, status: 'discarded', ended_at: nowIso() }]);
  await db.meta.delete(planKey(session.id));
}

export async function deleteSession(session: WorkoutSession): Promise<void> {
  const sets = (await db.session_sets.where('session_id').equals(session.id).toArray()).filter((s) => !s.deleted_at);
  await softDelete('session_sets', sets.map((s) => s.id));
  await softDelete('workout_sessions', [session.id]);
}
