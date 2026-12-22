import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, Header, IconButton, Sheet, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { EditSetSheet } from './LiveGym';
import { db } from '../lib/db';
import { useAllSets, useProfile, useSessions, useSessionSets } from '../lib/hooks';
import { deleteSession } from '../lib/session';
import { bestSet, isPersonalRecord, type BestSet } from '../domain/history';
import { EXERCISE_BY_ID } from '../data/exercises';
import { formatLongDate, formatMinutes } from '../lib/dates';
import { formatWeight } from '../lib/units';
import type { SessionSet } from '../domain/types';
import { recordAchievements } from '../lib/smart';
import type { AchievementStatus } from '../domain/achievements';

export default function SessionDetail() {
  const { sessionId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const session = useLiveQuery(() => db.workout_sessions.get(sessionId), [sessionId]);
  const sets = useSessionSets(sessionId);
  const allSessions = useSessions();
  const allSets = useAllSets();
  const [editing, setEditing] = useState<SessionSet | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [unlocked, setUnlocked] = useState<AchievementStatus[]>([]);
  const justDone = !!params.get('done');
  // After a workout, save anything newly earned and show it once.
  useEffect(() => {
    if (!justDone || !userId) return;
    let live = true;
    recordAchievements(userId).then((fresh) => { if (live) setUnlocked(fresh); }).catch(() => undefined);
    return () => { live = false; };
  }, [justDone, userId]);

  const groups = useMemo(() => {
    if (!sets || !allSessions || !allSets || !session) return null;
    // Records compare against sessions that started before this one.
    const earlier = allSessions.filter((s) => s.started_at < session.started_at);
    const best = new Map<string, BestSet | null>();
    const prs = new Set<string>();
    for (const s of [...sets].sort((a, b) => (a.completed_at ?? '').localeCompare(b.completed_at ?? ''))) {
      if (!best.has(s.exercise_id)) best.set(s.exercise_id, bestSet(s.exercise_id, allSets, earlier));
      const b = best.get(s.exercise_id) ?? null;
      const w = Number(s.weight_kg);
      if (isPersonalRecord(w, s.reps, b)) prs.add(s.id);
      if (b && (w > b.weight_kg || (w === b.weight_kg && s.reps > b.reps))) best.set(s.exercise_id, { weight_kg: w, reps: s.reps });
    }
    const byPos = new Map<number, SessionSet[]>();
    for (const s of sets) byPos.set(s.exercise_position, [...(byPos.get(s.exercise_position) ?? []), s]);
    return { list: [...byPos.entries()].sort((a, b) => a[0] - b[0]), prs };
  }, [sets, allSessions, allSets, session]);

  if (session === undefined || !profile || !groups) return <Spinner />;
  if (!session || session.deleted_at) return <Navigate to="/progress" replace />;
  if (session.status === 'in_progress') return <Navigate to={`/live/${session.id}`} replace />;
  const units = profile.units;
  const volume = (sets ?? []).reduce((t, s) => t + Number(s.weight_kg) * s.reps, 0);

  return (
    <div className="pb-10">
      <Header back="/progress" right={<IconButton icon="trash" label="Delete workout" className="text-muted" onClick={() => setConfirm(true)} />} />
      <div className="px-6">
        {params.get('done') && (
          <div className="mb-5 flex items-center gap-3 rounded-[20px] border border-lime/40 bg-surface p-4">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-lime text-bg"><Icon name="check" /></span>
            <div>
              <p className="font-semibold">Workout saved</p>
              <p className="text-sm text-muted">It is now in your history and this week's total.</p>
            </div>
          </div>
        )}
        {unlocked.length > 0 && (
          <Link to="/achievements" className="mb-5 block rounded-[20px] border border-hair bg-surface p-4 hover:bg-raised" aria-label="New achievements">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-lime">{unlocked.length === 1 ? 'New badge' : `${unlocked.length} new badges`}</p>
            <ul className="mt-2 flex flex-col gap-2">
              {unlocked.map((a) => (
                <li key={a.key} className="flex items-center gap-3">
                  <Icon name="medal" size={18} className="text-lime" />
                  <span className="font-semibold">{a.title}</span>
                </li>
              ))}
            </ul>
          </Link>
        )}
        <p className="text-sm text-muted">{formatLongDate(new Date(session.started_at))}</p>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight">{session.name}</h1>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3 px-6">
        <Stat value={session.duration_seconds ? formatMinutes(session.duration_seconds) : '—'} label="Time" />
        <Stat value={String(sets?.length ?? 0)} label="Sets" />
        <Stat value={String(groups.prs.size)} label="Records" />
      </div>
      {volume > 0 && (
        <p className="tnum px-6 pt-3 text-sm text-muted">Total lifted: {formatWeight(volume, units)}</p>
      )}

      <div className="mt-6 flex flex-col gap-3 px-6">
        {groups.list.map(([pos, list]) => (
          <Card key={pos} className="p-4">
            <h2 className="font-semibold">{EXERCISE_BY_ID.get(list[0]!.exercise_id)?.name ?? 'Exercise'}</h2>
            <ol className="mt-2">
              {list.map((s, i) => (
                <li key={s.id}>
                  <button type="button" onClick={() => setEditing(s)} className="flex h-11 w-full items-center gap-4 text-left">
                    <span className="w-12 text-sm text-muted">Set {i + 1}</span>
                    <span className="tnum flex-1">{formatWeight(Number(s.weight_kg), units)} × {s.reps}</span>
                    {groups.prs.has(s.id) && <span className="rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold text-bg">PR</span>}
                    <Icon name="edit" size={16} className="text-muted" />
                  </button>
                </li>
              ))}
            </ol>
          </Card>
        ))}
        {!groups.list.length && <p className="text-muted">No sets were logged in this workout.</p>}
        {session.notes && (
          <Card className="p-4">
            <h2 className="text-sm font-semibold text-muted">Notes</h2>
            <p className="mt-2 whitespace-pre-wrap">{session.notes}</p>
          </Card>
        )}
      </div>

      {params.get('done') && (
        <div className="px-6 pt-6">
          <Button block size="lg" onClick={() => navigate('/', { replace: true })}>Done</Button>
        </div>
      )}

      <EditSetSheet set={editing} units={units} onClose={() => setEditing(null)} />
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Delete this workout?">
        <p className="text-muted">It will be removed from your history on all your devices.</p>
        <div className="mt-6 flex flex-col gap-3">
          <Button variant="danger" block onClick={async () => { await deleteSession(session); navigate('/progress', { replace: true }); }}>Delete</Button>
          <Button variant="ghost" block onClick={() => setConfirm(false)}>Cancel</Button>
        </div>
      </Sheet>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Card className="px-4 py-4">
      <p className="tnum font-display text-[20px] font-semibold leading-none">{value}</p>
      <p className="mt-2 text-xs text-muted">{label}</p>
    </Card>
  );
}
