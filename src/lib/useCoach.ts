import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../auth/AuthProvider';
import { db } from './db';
import { useActivePlan, useAllSets, useCheckins, useProfile, useSessions } from './hooks';
import { coachRecommendations, type Recommendation } from '../domain/coach';

/** Current coach suggestions minus the ones dismissed on this device. `undefined` while loading. */
export function useCoach(): Recommendation[] | undefined {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const plan = useActivePlan();
  const sessions = useSessions();
  const sets = useAllSets();
  const checkins = useCheckins();
  const dismissed = useLiveQuery(async () => new Set<string>(JSON.parse((await db.meta.get('coach-dismissed'))?.value ?? '[]')));
  return useMemo(() => {
    if (!profile || !plan || !sessions || !sets || !checkins || !dismissed) return undefined;
    return coachRecommendations({
      profile, program: plan.program, workouts: plan.workouts, exercisesByWorkout: plan.exercisesByWorkout,
      sessions, sets, checkins, today: new Date()
    }).filter((r) => !dismissed.has(r.id));
  }, [profile, plan, sessions, sets, checkins, dismissed]);
}
