import { db } from './db';
import { newId, nowIso } from './ids';
import { saveBatch, saveRows, softDelete } from './repo';
import { buildComebackProgram, buildWorkoutFromTemplate, defaultPrescription } from '../domain/program';
import { EXERCISE_BY_ID } from '../data/exercises';
import type { ComebackAssessment, Profile, Program, ProgramExercise, ProgramWorkout } from '../domain/types';

/** Saves the profile and, the first time, the Gym Comeback programme. */
export async function completeOnboarding(profile: Profile, startDate: string, assessment: ComebackAssessment | null = null): Promise<void> {
  const existing = (await db.programs.toArray()).filter((p) => !p.deleted_at && p.is_active);
  if (existing.length) {
    await saveRows('profiles', [{ ...profile, onboarded: true }]);
    return;
  }
  const built = buildComebackProgram(profile, startDate, assessment);
  await saveBatch({
    profiles: [{ ...profile, onboarded: true }],
    programs: [built.program],
    program_workouts: built.workouts,
    program_exercises: built.exercises
  });
}

export async function createCustomProgram(userId: string, startDate: string): Promise<Program> {
  const ts = nowIso();
  const program: Program = {
    id: newId(), user_id: userId, created_at: ts, updated_at: ts, deleted_at: null, name: 'My plan', kind: 'custom',
    goal: null, days_per_week: 3, total_weeks: 8, start_date: startDate, is_active: true
  };
  await saveRows('programs', [program]);
  return program;
}

export async function addWorkoutFromTemplate(program: Program, profile: Profile, templateKey: string, position: number): Promise<string> {
  const built = buildWorkoutFromTemplate(templateKey, program.id, profile, null, position);
  await saveBatch({ program_workouts: [built.workout], program_exercises: built.exercises });
  return built.workout.id;
}

export async function updateWorkout(workout: ProgramWorkout, patch: Partial<Pick<ProgramWorkout, 'name' | 'category'>>): Promise<void> {
  await saveRows('program_workouts', [{ ...workout, ...patch }]);
}

/**
 * Puts a workout on a weekday (or none). A day holds one workout, so any
 * other workout on that day becomes unscheduled. Also keeps the programme's
 * days-per-week in step.
 */
export async function scheduleWorkout(program: Program, workouts: ProgramWorkout[], workoutId: string | null, weekday: number): Promise<void> {
  const changed: ProgramWorkout[] = [];
  for (const w of workouts) {
    if (w.weekday === weekday && w.id !== workoutId) changed.push({ ...w, weekday: null });
    if (w.id === workoutId && w.weekday !== weekday) changed.push({ ...w, weekday });
  }
  if (!changed.length) return;
  const after = workouts.map((w) => changed.find((c) => c.id === w.id) ?? w);
  const days = new Set(after.map((w) => w.weekday).filter((d): d is number => d !== null)).size;
  await saveBatch({
    program_workouts: changed,
    programs: [{ ...program, days_per_week: Math.max(1, days) }]
  });
}

export async function deleteWorkout(workout: ProgramWorkout): Promise<void> {
  const ex = (await db.program_exercises.where('program_workout_id').equals(workout.id).toArray()).filter((e) => !e.deleted_at);
  await softDelete('program_exercises', ex.map((e) => e.id));
  await softDelete('program_workouts', [workout.id]);
}

export async function addExerciseToWorkout(workout: ProgramWorkout, exerciseId: string, experience: Profile['experience']): Promise<void> {
  const ex = (await db.program_exercises.where('program_workout_id').equals(workout.id).toArray()).filter((e) => !e.deleted_at);
  const rx = defaultPrescription(EXERCISE_BY_ID.get(exerciseId)?.slug ?? '', experience);
  const ts = nowIso();
  const row: ProgramExercise = {
    id: newId(), user_id: workout.user_id, created_at: ts, updated_at: ts, deleted_at: null, program_workout_id: workout.id,
    exercise_id: exerciseId, position: ex.reduce((m, e) => Math.max(m, e.position), -1) + 1,
    sets: rx.sets, reps: rx.reps, weight_kg: null, rest_seconds: 90
  };
  await saveRows('program_exercises', [row]);
}

export async function updateProgramExercise(
  row: ProgramExercise,
  patch: Partial<Pick<ProgramExercise, 'sets' | 'reps' | 'weight_kg' | 'rest_seconds' | 'exercise_id'>>
): Promise<void> {
  await saveRows('program_exercises', [{ ...row, ...patch }]);
}

export async function removeProgramExercise(row: ProgramExercise): Promise<void> {
  await softDelete('program_exercises', [row.id]);
}

/** Moves an exercise up or down by swapping positions with its neighbour. */
export async function moveProgramExercise(list: ProgramExercise[], index: number, direction: -1 | 1): Promise<void> {
  const a = list[index];
  const b = list[index + direction];
  if (!a || !b) return;
  await saveRows('program_exercises', [
    { ...a, position: b.position },
    { ...b, position: a.position }
  ]);
}
