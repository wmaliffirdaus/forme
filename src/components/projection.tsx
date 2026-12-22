// Small pieces shared by the direction screen and the full projection.
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Card } from './ui';
import { NEED, type FocusGoal, type Projection as Result } from '../domain/projection';

function Bar({ value }: { value: number }) {
  return <div className="mt-2 h-1.5 rounded-full bg-line" aria-hidden="true"><div className="h-1.5 rounded-full bg-lime" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} /></div>;
}

export function Row({ label, value, share, note }: { label: string; value: string; share?: number; note?: ReactNode }) {
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3"><span>{label}</span><span className="tnum text-right font-semibold">{value}</span></p>
      {share !== undefined && <Bar value={share} />}
      {note && <p className="mt-1.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

export function NotReady({ result, goal }: { result: Result; goal: FocusGoal }) {
  const r = result.readiness;
  const gap = r.workouts > 0 && !r.recent;
  return (
    <Card as="section" className="mx-6 p-[18px]">
      <h2 className="font-semibold">{gap ? 'Log a workout to restart your projection' : 'Your projection needs more workouts'}</h2>
      <p className="mb-5 mt-1.5 text-sm text-muted">
        {gap ? 'You have no workouts in the last 4 weeks. FORME uses recent logs only.' : 'FORME uses only what you log, so it waits until there is a pattern.'}
      </p>
      <div className="flex flex-col gap-4">
        <Row label="Workouts" value={`${Math.min(r.workouts, NEED.workouts)} of ${NEED.workouts}`} share={r.workouts / NEED.workouts} />
        <Row label="Weeks with a workout" value={`${Math.min(r.weeks, NEED.weeks)} of ${NEED.weeks}`} share={r.weeks / NEED.weeks} />
        {goal === 'strength' && (
          <Row label="Same weighted exercise" value={`${Math.min(r.sameExercise, NEED.sameExercise)} of ${NEED.sameExercise}`} share={r.sameExercise / NEED.sameExercise}
            note="Log a weight and 12 reps or fewer. FORME cannot estimate strength from longer sets." />
        )}
      </div>
      <Link to="/" className="mt-6 grid h-12 place-items-center rounded-full bg-lime font-semibold text-bg">Go to today</Link>
    </Card>
  );
}
