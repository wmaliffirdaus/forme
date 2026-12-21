import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import type { JournalEntry, Profile, Program, ProgramExercise, ProgramWorkout, RecoveryCheckin, SessionSet, WorkoutSession } from '../domain/types';

const alive = <T extends { deleted_at: string | null }>(r: T) => !r.deleted_at;

/** `undefined` while loading, `null` when there is no profile yet. */
export function useProfile(userId: string | null): Profile | null | undefined {
  return useLiveQuery(async () => {
    if (!userId) return null;
    const p = await db.profiles.get(userId);
    return p && !p.deleted_at ? p : null;
  }, [userId]);
}

export interface PlanData {
  program: Program | null;
  workouts: ProgramWorkout[];
  exercisesByWorkout: Map<string, ProgramExercise[]>;
}

/** The active programme with its workouts and their exercises, in order. */
export function useActivePlan(): PlanData | undefined {
  return useLiveQuery(async () => {
    const programs = (await db.programs.toArray()).filter((p) => alive(p) && p.is_active);
    programs.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const program = programs[0] ?? null;
    if (!program) return { program: null, workouts: [], exercisesByWorkout: new Map() };
    const workouts = (await db.program_workouts.where('program_id').equals(program.id).toArray())
      .filter(alive)
      .sort((a, b) => a.position - b.position);
    const exercisesByWorkout = new Map<string, ProgramExercise[]>();
    for (const w of workouts) {
      const ex = (await db.program_exercises.where('program_workout_id').equals(w.id).toArray())
        .filter(alive)
        .sort((a, b) => a.position - b.position);
      exercisesByWorkout.set(w.id, ex);
    }
    return { program, workouts, exercisesByWorkout };
  });
}

export function useSessions(): WorkoutSession[] | undefined {
  return useLiveQuery(async () => {
    const all = (await db.workout_sessions.toArray()).filter(alive);
    return all.sort((a, b) => b.started_at.localeCompare(a.started_at));
  });
}

export function useAllSets(): SessionSet[] | undefined {
  return useLiveQuery(async () => (await db.session_sets.toArray()).filter(alive));
}

export function useSessionSets(sessionId: string | undefined): SessionSet[] | undefined {
  return useLiveQuery(async () => {
    if (!sessionId) return [];
    return (await db.session_sets.where('session_id').equals(sessionId).toArray())
      .filter(alive)
      .sort((a, b) => a.exercise_position - b.exercise_position || a.set_number - b.set_number);
  }, [sessionId]);
}

export function useInProgressSession(): WorkoutSession | null | undefined {
  return useLiveQuery(async () => {
    const live = (await db.workout_sessions.where('status').equals('in_progress').toArray()).filter(alive);
    live.sort((a, b) => b.started_at.localeCompare(a.started_at));
    return live[0] ?? null;
  });
}

export function useCheckins(): RecoveryCheckin[] | undefined {
  return useLiveQuery(async () => (await db.recovery_checkins.toArray()).filter(alive));
}

export function useJournal(): JournalEntry[] | undefined {
  return useLiveQuery(async () => {
    const all = (await db.journal_entries.toArray()).filter(alive);
    return all.sort((a, b) => b.entry_date.localeCompare(a.entry_date) || b.created_at.localeCompare(a.created_at));
  });
}
