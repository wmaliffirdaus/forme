import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { db } from './db';
import { startSession } from './session';
import type { Program, ProgramExercise, ProgramWorkout } from '../domain/types';

/** About 40 s of work per set plus the planned rest. */
export function estimateMinutes(exercises: ProgramExercise[]): number {
  const seconds = exercises.reduce((t, e) => t + e.sets * (40 + e.rest_seconds), 0);
  return Math.max(5, Math.round(seconds / 60 / 5) * 5);
}

/**
 * Starts a workout, or resumes the one already in progress: there is only
 * ever one live session, so a double tap cannot create two.
 */
export function useStartWorkout() {
  const { userId } = useAuth();
  const navigate = useNavigate();
  return useCallback(
    async (program: Program | null, workout: ProgramWorkout | null, exercises: ProgramExercise[], name?: string) => {
      if (!userId) return;
      const live = (await db.workout_sessions.where('status').equals('in_progress').toArray()).find((s) => !s.deleted_at);
      if (live) {
        navigate(`/live/${live.id}`);
        return;
      }
      const id = await startSession({ userId, program, workout, exercises, name });
      navigate(`/live/${id}`);
    },
    [userId, navigate]
  );
}
