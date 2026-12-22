import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../auth/AuthProvider';
import { Button, Header, IconButton, Notice, Sheet, Spinner, Stepper } from '../components/ui';
import { Icon } from '../components/Icon';
import { ExercisePicker, ExerciseRow } from '../components/ExercisePicker';
import { db } from '../lib/db';
import { useAllSets, useProfile, useSessions, useSessionSets } from '../lib/hooks';
import {
  addExerciseToSession, deleteSet, discardSession, finishSession, getSessionPlan, logSet, setSkipped, swapExerciseInSession, updateSet, type PlanItem
} from '../lib/session';
import { bestSet, isPersonalRecord, previousPerformance, summariseSets, type BestSet } from '../domain/history';
import { availableAlternatives } from '../domain/program';
import { EXERCISE_BY_ID } from '../data/exercises';
import { formatClock, formatMinutes } from '../lib/dates';
import { formatWeight, fromDisplay, stepWeight, toDisplay } from '../lib/units';
import type { SessionSet, Units } from '../domain/types';

const WorkoutInfo = lazy(() => import('../demo/WorkoutInfo'));
const LiveDemo = lazy(() => import('../demo/LiveDemo'));

const DEMO_KEY = 'forme-live-demo';
/** Whether the card shows the looping demonstration; remembered on this device. */
function useShowDemo(): [boolean, (v: boolean) => void] {
  const [show, setShow] = useState(() => {
    try { return localStorage.getItem(DEMO_KEY) !== 'off'; } catch { return true; }
  });
  const set = (v: boolean) => {
    setShow(v);
    try { if (v) localStorage.removeItem(DEMO_KEY); else localStorage.setItem(DEMO_KEY, 'off'); } catch { /* private mode */ }
  };
  return [show, set];
}

const MAX_SETS = 20;

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Rest timer stored as an end time, so it survives reloads and backgrounding. */
function useRestTimer(sessionId: string) {
  const key = `forme-rest:${sessionId}`;
  const [endsAt, setEndsAt] = useState<number | null>(() => {
    const v = Number(localStorage.getItem(key));
    return v > Date.now() ? v : null;
  });
  const set = useCallback(
    (v: number | null) => {
      setEndsAt(v);
      if (v) localStorage.setItem(key, String(v));
      else localStorage.removeItem(key);
    },
    [key]
  );
  return [endsAt, set] as const;
}

export default function LiveGym() {
  const { sessionId = '' } = useParams();
  const { userId } = useAuth();
  const navigate = useNavigate();
  const profile = useProfile(userId);
  const session = useLiveQuery(() => db.workout_sessions.get(sessionId), [sessionId]);
  const sets = useSessionSets(sessionId);
  const allSessions = useSessions();
  const allSets = useAllSets();
  const [plan, setPlan] = useState<PlanItem[] | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [weightText, setWeightText] = useState('');
  const [weightKg, setWeightKg] = useState(0);
  const [reps, setReps] = useState(0);
  const [restEndsAt, setRestEndsAt] = useRestTimer(sessionId);
  const [prFlash, setPrFlash] = useState<string | null>(null);
  const [editingSet, setEditingSet] = useState<SessionSet | null>(null);
  const [showDemo, setShowDemo] = useShowDemo();
  const [sheet, setSheet] = useState<null | 'swap' | 'add' | 'info' | 'finish' | 'discard'>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const now = useNow();

  const reloadPlan = useCallback(async () => {
    if (session) setPlan(await getSessionPlan(session));
  }, [session]);

  useEffect(() => {
    if (session && plan === null) void reloadPlan();
  }, [session, plan, reloadPlan]);

  const setsAt = useCallback((p: number) => (sets ?? []).filter((s) => s.exercise_position === p), [sets]);

  // Start on the first exercise that still has sets to do.
  useEffect(() => {
    if (!plan || !sets || position !== null) return;
    const first = plan.findIndex((item, i) => !item.skipped && setsAt(i).length < item.sets);
    setPosition(first === -1 ? Math.max(0, plan.length - 1) : first);
  }, [plan, sets, position, setsAt]);

  const units: Units = profile?.units ?? 'kg';
  const item = plan && position !== null ? plan[position] : undefined;
  const exercise = item ? EXERCISE_BY_ID.get(item.exercise_id) : undefined;
  const logged = position !== null ? setsAt(position) : [];

  const applyWeight = useCallback(
    (kg: number) => {
      setWeightKg(kg);
      setWeightText(kg ? String(toDisplay(kg, units)) : '0');
    },
    [units]
  );

  // When the exercise changes, prefill from the last set logged, else the plan.
  useEffect(() => {
    if (!item || position === null || !sets) return;
    const last = setsAt(position).at(-1);
    applyWeight(last ? Number(last.weight_kg) : item.weight_kg);
    setReps(last ? last.reps : item.reps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, item?.exercise_id, units]);

  const previous = useMemo(
    () => (item && allSets && allSessions ? previousPerformance(item.exercise_id, allSets, allSessions, sessionId) : null),
    [item, allSets, allSessions, sessionId]
  );
  const priorBest = useMemo(
    () => (item && allSets && allSessions ? bestSet(item.exercise_id, allSets, allSessions, sessionId) : null),
    [item, allSets, allSessions, sessionId]
  );

  /** Which sets in this session beat everything before them. */
  const prIds = useMemo(() => {
    const ids = new Set<string>();
    if (!sets || !allSets || !allSessions) return ids;
    const bestByExercise = new Map<string, BestSet | null>();
    const ordered = [...sets].sort((a, b) => (a.completed_at ?? '').localeCompare(b.completed_at ?? ''));
    for (const s of ordered) {
      if (!bestByExercise.has(s.exercise_id)) bestByExercise.set(s.exercise_id, bestSet(s.exercise_id, allSets, allSessions, sessionId));
      const best = bestByExercise.get(s.exercise_id) ?? null;
      const w = Number(s.weight_kg);
      if (isPersonalRecord(w, s.reps, best)) ids.add(s.id);
      if (best && (w > best.weight_kg || (w === best.weight_kg && s.reps > best.reps))) bestByExercise.set(s.exercise_id, { weight_kg: w, reps: s.reps });
    }
    return ids;
  }, [sets, allSets, allSessions, sessionId]);

  const restLeft = restEndsAt ? Math.ceil((restEndsAt - now) / 1000) : 0;
  useEffect(() => {
    if (restEndsAt && restLeft <= 0) {
      setRestEndsAt(null);
      navigator.vibrate?.([200, 100, 200]);
    }
  }, [restEndsAt, restLeft, setRestEndsAt]);

  useEffect(() => {
    if (!prFlash) return;
    const t = setTimeout(() => setPrFlash(null), 4000);
    return () => clearTimeout(t);
  }, [prFlash]);

  if (session === undefined || !profile || !sets || !plan || position === null) return <Spinner label="Opening your workout" />;
  if (!session || session.deleted_at) return <Navigate to="/" replace />;
  // While finishing or discarding, those handlers choose the next screen.
  if (session.status !== 'in_progress') return busy ? null : <Navigate to={`/progress/session/${session.id}`} replace />;

  const totalSets = sets.length;
  const plannedSets = plan.reduce((t, p, i) => t + (p.skipped ? setsAt(i).length : Math.max(p.sets, setsAt(i).length)), 0);
  const elapsed = Math.max(0, Math.floor((now - Date.parse(session.started_at)) / 1000));

  async function onLog() {
    if (!item || position === null || !session) return;
    if (logged.length >= MAX_SETS) return;
    const best = (() => {
      // Prior best including sets already logged in this session.
      let b = priorBest;
      for (const s of sets ?? []) {
        if (s.exercise_id !== item.exercise_id) continue;
        const w = Number(s.weight_kg);
        if (!b || w > b.weight_kg || (w === b.weight_kg && s.reps > b.reps)) b = { weight_kg: w, reps: s.reps };
      }
      return b;
    })();
    await logSet(session, position, item.exercise_id, weightKg, reps);
    if (priorBest && isPersonalRecord(weightKg, reps, best)) setPrFlash(`New best: ${formatWeight(weightKg, units)} × ${reps}`);
    const doneHere = logged.length + 1;
    if (doneHere >= item.sets) {
      const next = plan!.findIndex((p, i) => i > position && !p.skipped && setsAt(i).length < p.sets);
      if (next !== -1) setTimeout(() => setPosition(next), 400);
    }
    if (item.rest_seconds > 0) setRestEndsAt(Date.now() + item.rest_seconds * 1000);
  }

  async function onFinish() {
    if (!session) return;
    setBusy(true);
    await finishSession(session, notes.slice(0, 2000));
    localStorage.removeItem(`forme-rest:${session.id}`);
    navigate(`/progress/session/${session.id}?done=1`, { replace: true });
  }

  async function onDiscard() {
    if (!session) return;
    setBusy(true);
    await discardSession(session);
    localStorage.removeItem(`forme-rest:${session.id}`);
    navigate('/', { replace: true });
  }

  return (
    <div className="pb-[calc(40px+env(safe-area-inset-bottom))]">
      <Header
        back="/"
        title={session.name}
        sub={`${formatClock(elapsed)} · ${totalSets}/${plannedSets} sets`}
        right={
          <Button size="sm" onClick={() => setSheet(totalSets ? 'finish' : 'discard')} className="mr-2">
            Finish
          </Button>
        }
      />

      {/* Exercise strip */}
      <nav aria-label="Exercises" className="nobar flex gap-2 overflow-x-auto px-6 pb-2 pt-1">
        {plan.map((p, i) => {
          const n = setsAt(i).length;
          const done = !p.skipped && n >= p.sets;
          return (
            <button
              key={i}
              type="button"
              aria-current={i === position}
              onClick={() => setPosition(i)}
              className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium ${
                i === position ? 'border-lime text-ink' : 'border-control text-muted'
              } ${p.skipped ? 'line-through opacity-60' : ''}`}
            >
              {done && <Icon name="check" size={16} className="text-lime" />}
              <span className="max-w-[140px] truncate">{EXERCISE_BY_ID.get(p.exercise_id)?.name ?? 'Exercise'}</span>
              <span className="tnum text-xs text-muted">{n}/{p.sets}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => setSheet('add')} className="flex h-10 shrink-0 items-center gap-1 rounded-full border border-dashed border-control px-3.5 text-sm font-medium text-muted">
          <Icon name="plus" size={16} /> Add
        </button>
      </nav>

      {!item || !exercise ? (
        <div className="px-6 pt-10 text-center">
          <h2 className="text-xl font-semibold">Add your first exercise</h2>
          <p className="mt-2 text-muted">Pick from the library to start logging sets.</p>
          <Button className="mt-6" icon="plus" onClick={() => setSheet('add')}>Add exercise</Button>
        </div>
      ) : (
        <div className="px-6">
          <section aria-label="Current exercise" className="mt-3 rounded-[20px] border border-hair bg-surface p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-lime">
                  {item.skipped ? 'Skipped' : logged.length >= item.sets ? 'All planned sets done' : `Set ${logged.length + 1} of ${item.sets}`}
                </p>
                <h2 className="mt-1 text-[24px] font-semibold leading-tight">{exercise.name}</h2>
              </div>
              <IconButton icon="info" label="How to do this exercise" onClick={() => setSheet('info')} className="-mr-2 -mt-1 text-muted" />
            </div>
            <p className="mt-2 text-sm text-muted">
              {previous ? (
                <>Last time: <span className="tnum text-ink">{summariseSets(previous.sets, (kg) => formatWeight(kg, units))}</span></>
              ) : (
                'First time: choose a weight you can lift with good form for every rep.'
              )}
            </p>

            {showDemo ? (
              <div className="mt-4">
                <Suspense fallback={<div className="aspect-[8/5] w-full rounded-[14px] bg-bg" />}>
                  <LiveDemo exercise={exercise}
                    aside={<button type="button" onClick={() => setShowDemo(false)} className="min-h-10 shrink-0 px-1 text-sm text-muted">Hide</button>} />
                </Suspense>
              </div>
            ) : (
              <button type="button" onClick={() => setShowDemo(true)}
                className="mt-3 flex min-h-10 items-center gap-2 rounded-full border border-line px-3.5 text-sm text-ink">
                <Icon name="play" size={16} /> Show demo
              </button>
            )}

            <div className="mt-5 grid grid-cols-1 gap-4">
              <Stepper
                big
                label="Weight"
                unit={units}
                value={weightText}
                onMinus={() => applyWeight(stepWeight(weightKg, -1, units))}
                onPlus={() => applyWeight(stepWeight(weightKg, 1, units))}
                onChange={(v) => {
                  setWeightText(v);
                  const n = parseFloat(v.replace(',', '.'));
                  setWeightKg(Number.isFinite(n) && n >= 0 ? fromDisplay(Math.min(n, 999), units) : 0);
                }}
              />
              <Stepper
                big
                label={exercise.slug === 'plank' ? 'Seconds' : 'Reps'}
                inputMode="numeric"
                value={String(reps)}
                onMinus={() => setReps((r) => Math.max(0, r - 1))}
                onPlus={() => setReps((r) => Math.min(100, r + 1))}
                onChange={(v) => setReps(Math.max(0, Math.min(100, parseInt(v, 10) || 0)))}
              />
            </div>

            <Button size="lg" block icon="check" className="mt-5 h-15" disabled={reps <= 0 || logged.length >= MAX_SETS} onClick={onLog}>
              Log set {logged.length + 1}
            </Button>
          </section>

          {prFlash && (
            <div role="status" className="mt-3 flex items-center gap-3 rounded-[14px] border border-lime/40 bg-raised px-4 py-3 text-sm">
              <Icon name="trophy" size={20} className="text-lime" />
              <span><span className="font-semibold">Personal record.</span> {prFlash}</span>
            </div>
          )}

          {logged.length > 0 && (
            <ol aria-label="Logged sets" className="mt-4 overflow-hidden rounded-[20px] border border-hair bg-surface">
              {logged.map((s, i) => (
                <li key={s.id} className={i ? 'border-t border-hair' : ''}>
                  <button type="button" onClick={() => setEditingSet(s)} className="flex h-14 w-full items-center gap-4 px-4 text-left hover:bg-raised">
                    <span className="w-12 text-sm text-muted">Set {i + 1}</span>
                    <span className="tnum flex-1 font-medium">
                      {formatWeight(Number(s.weight_kg), units)} × {s.reps}
                    </span>
                    {prIds.has(s.id) && <span className="rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold text-bg">PR</span>}
                    <Icon name="edit" size={18} className="text-muted" />
                  </button>
                </li>
              ))}
            </ol>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2">
            <Button variant="secondary" size="sm" icon="swap" onClick={() => setSheet('swap')}>Swap</Button>
            <Button
              variant="secondary"
              size="sm"
              icon="skip"
              onClick={async () => {
                await setSkipped(session, position, !item.skipped);
                await reloadPlan();
                if (!item.skipped) {
                  const next = plan.findIndex((p, i) => i > position && !p.skipped && setsAt(i).length < p.sets);
                  if (next !== -1) setPosition(next);
                }
              }}
            >
              {item.skipped ? 'Undo skip' : 'Skip'}
            </Button>
            <Button variant="secondary" size="sm" icon="plus" onClick={() => setSheet('add')}>Add</Button>
          </div>
          <p className="mt-4 text-center text-xs text-muted">Every set saves instantly on this device, even offline.</p>
        </div>
      )}

      {/* Rest timer */}
      {restEndsAt && restLeft > 0 && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-raised" role="timer" aria-live="off" aria-label="Rest timer">
          <div className="mx-auto flex max-w-[520px] items-center gap-3 px-6 py-4">
            <div className="flex-1">
              <p className="text-xs text-muted">Rest</p>
              <p className="tnum font-display text-[34px] font-semibold leading-none">{formatClock(restLeft)}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setRestEndsAt(Math.max(Date.now() + 1000, restEndsAt - 15_000))}>−15s</Button>
            <Button variant="secondary" size="sm" onClick={() => setRestEndsAt(restEndsAt + 15_000)}>+15s</Button>
            <Button size="sm" onClick={() => setRestEndsAt(null)}>Skip</Button>
          </div>
        </div>
      )}

      <EditSetSheet set={editingSet} units={units} onClose={() => setEditingSet(null)} />

      <Sheet open={sheet === 'info'} onClose={() => setSheet(null)} title={exercise?.name ?? 'Exercise'}>
        {exercise && (
          <div className="flex flex-col gap-5 text-[15px]">
            <Suspense fallback={<Spinner label="Loading demonstration" />}>
              <WorkoutInfo exercise={exercise} />
            </Suspense>
            <Notice>Sharp or unusual pain means stop. Skip this exercise or swap it for an alternative; never train through pain.</Notice>
            <Link to={`/exercises/${exercise.slug}`} className="font-semibold text-lime">Full instructions</Link>
          </div>
        )}
      </Sheet>

      <Sheet open={sheet === 'swap'} onClose={() => setSheet(null)} title="Swap for today">
        {exercise && (
          <>
            <p className="mb-2 text-sm text-muted">Changes this workout only. Your plan stays the same.</p>
            <ul className="-mx-6">
              {availableAlternatives(exercise, profile.equipment).map((alt) => (
                <li key={alt.id} className="border-t border-hair">
                  <ExerciseRow
                    exercise={alt}
                    right={<Icon name="swap" size={20} className="text-lime" />}
                    onClick={async () => {
                      await swapExerciseInSession(session, position, alt.id);
                      await reloadPlan();
                      setSheet(null);
                    }}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </Sheet>

      <Sheet open={sheet === 'add'} onClose={() => setSheet(null)} title="Add exercise">
        <ExercisePicker
          equipment={profile.equipment}
          onPick={async (e) => {
            const p = await addExerciseToSession(session, e.id, profile.experience);
            await reloadPlan();
            setPosition(p);
            setSheet(null);
          }}
        />
      </Sheet>

      <Sheet open={sheet === 'finish'} onClose={() => setSheet(null)} title="Finish workout?">
        <div className="grid grid-cols-3 gap-3">
          <Summary value={formatMinutes(elapsed)} label="Time" />
          <Summary value={String(totalSets)} label="Sets" />
          <Summary value={String(prIds.size)} label="Records" />
        </div>
        {totalSets < plannedSets && (
          <p className="mt-4 text-sm text-muted">
            {plannedSets - totalSets} planned sets not done. The workout still counts.
          </p>
        )}
        <label className="mt-5 block text-sm font-medium text-muted" htmlFor="notes">How did it feel? (optional)</label>
        <textarea
          id="notes"
          value={notes}
          maxLength={2000}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="mt-2 w-full rounded-[14px] border border-control bg-bg p-3 text-[16px] focus:border-lime focus:outline-none"
        />
        <div className="mt-5 flex flex-col gap-3">
          <Button size="lg" block disabled={busy} onClick={onFinish}>Save workout</Button>
          <Button variant="ghost" block onClick={() => setSheet('discard')}>Discard workout</Button>
        </div>
      </Sheet>

      <Sheet open={sheet === 'discard'} onClose={() => setSheet(null)} title={totalSets ? 'Discard this workout?' : 'End without saving?'}>
        <p className="text-muted">
          {totalSets ? `The ${totalSets} sets you logged will be removed.` : 'No sets were logged, so nothing will be saved.'}
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <Button variant="danger" block disabled={busy} onClick={onDiscard}>{totalSets ? 'Discard workout' : 'End workout'}</Button>
          <Button variant="ghost" block onClick={() => setSheet(null)}>Keep training</Button>
        </div>
      </Sheet>
    </div>
  );
}

function Summary({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[14px] bg-raised p-3 text-center">
      <p className="tnum font-display text-xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  );
}

export function EditSetSheet({ set, units, onClose }: { set: SessionSet | null; units: Units; onClose(): void }) {
  const [id, setId] = useState<string | null>(null);
  const [kg, setKg] = useState(0);
  const [text, setText] = useState('');
  const [reps, setReps] = useState(0);
  if (set && id !== set.id) {
    setId(set.id);
    setKg(Number(set.weight_kg));
    setText(String(toDisplay(Number(set.weight_kg), units)));
    setReps(set.reps);
  }
  const close = () => {
    setId(null);
    onClose();
  };
  const apply = (v: number) => {
    setKg(v);
    setText(String(toDisplay(v, units)));
  };
  return (
    <Sheet open={!!set} onClose={close} title={`Edit set ${set?.set_number ?? ''}`}>
      {set && (
        <div className="flex flex-col gap-4">
          <Stepper label="Weight" unit={units} value={text}
            onMinus={() => apply(stepWeight(kg, -1, units))}
            onPlus={() => apply(stepWeight(kg, 1, units))}
            onChange={(v) => { setText(v); const n = parseFloat(v.replace(',', '.')); setKg(Number.isFinite(n) && n >= 0 ? fromDisplay(Math.min(n, 999), units) : 0); }} />
          <Stepper label="Reps" inputMode="numeric" value={String(reps)}
            onMinus={() => setReps((r) => Math.max(0, r - 1))}
            onPlus={() => setReps((r) => Math.min(100, r + 1))}
            onChange={(v) => setReps(Math.max(0, Math.min(100, parseInt(v, 10) || 0)))} />
          <Button block size="lg" onClick={async () => { await updateSet(set, kg, reps); close(); }}>Save</Button>
          <Button variant="danger" block icon="trash" onClick={async () => { await deleteSet(set); close(); }}>Delete set</Button>
        </div>
      )}
    </Sheet>
  );
}
