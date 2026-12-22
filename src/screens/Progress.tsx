import { savedDirection } from '../domain/direction';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Card, Chip, Empty, PageTitle, Spinner } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { ChartFrame, RankBars, TrendLine, WeeklyBars, type Datum } from '../components/charts';
import { MUSCLE_LABEL } from '../components/ExercisePicker';
import { useAllSets, useProfile, useSessions } from '../lib/hooks';
import { countedSets } from '../domain/history';
import { activeWeeks, exerciseHistory, loggedExercises, personalRecords, setsPerMuscle, weeklySummary } from '../domain/analytics';
import { EXERCISE_BY_ID } from '../data/exercises';
import { addDays, formatDayMonth, formatMinutes } from '../lib/dates';
import { formatWeight, toDisplay } from '../lib/units';
import type { SessionSet, Units, WorkoutSession } from '../domain/types';

type Tab = 'overview' | 'records' | 'history';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'records', label: 'Records' },
  { key: 'history', label: 'History' }
];

export default function Progress() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const sessions = useSessions();
  const sets = useAllSets();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.key === params.get('tab'))?.key ?? 'overview') as Tab;

  if (!sessions || !sets || !profile) return <Spinner />;
  const completed = sessions.filter((s) => s.status === 'completed');

  return (
    <div className="pb-8">
      <PageTitle eyebrow={completed.length ? `${completed.length} workout${completed.length === 1 ? "" : "s"} logged` : "Your training over time"} title="Progress" />
      <div role="tablist" aria-label="Progress views" className="mx-6 mb-5 grid grid-cols-3 rounded-full border border-hair bg-surface p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setParams(t.key === 'overview' ? {} : { tab: t.key }, { replace: true })}
            className={`h-10 rounded-full text-sm font-semibold ${tab === t.key ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mb-3 px-6">
        <Link to="/progress/goal" className="flex min-h-[72px] items-center gap-4 rounded-[20px] border border-hair bg-surface px-4 py-3 hover:bg-raised">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised text-lime"><Icon name="chart" size={20} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Goal projection</span>
            <span className="block truncate text-sm text-muted">{savedDirection(profile.goals).chosen ? `Your direction: ${savedDirection(profile.goals).name}` : 'Choose a direction and see estimates'}</span>
          </span>
          <Icon name="next" size={18} className="text-muted" />
        </Link>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 px-6">
        <RowLink to="/progress/body" icon="chart" label="Body & goals" />
        <RowLink to="/journal" icon="book" label="Journal" />
        <RowLink to="/recovery" icon="moon" label="Recovery" />
        <RowLink to="/report" icon="report" label="Weekly report" />
        <RowLink to="/achievements" icon="medal" label="Achievements" />
        <RowLink to="/timeline" icon="route" label="Timeline" />
        <RowLink to="/coach" icon="spark" label="Smart Coach" />
      </div>

      {completed.length === 0 ? (
        <Empty
          icon="chart"
          title="No workouts yet"
          body="Finish your first workout and your charts, records and history will appear here."
          action={<Link to="/" className="inline-flex h-12 items-center rounded-full bg-lime px-6 font-semibold text-bg">Go to today</Link>}
        />
      ) : tab === 'overview' ? (
        <Overview sessions={sessions} sets={sets} units={profile.units} />
      ) : tab === 'records' ? (
        <Records sessions={sessions} sets={sets} units={profile.units} />
      ) : (
        <History sessions={sessions} sets={sets} />
      )}
    </div>
  );
}

function RowLink({ to, icon, label }: { to: string; icon: IconName; label: string }) {
  return (
    <Link to={to} className="flex h-14 items-center gap-2.5 rounded-[14px] border border-hair bg-surface px-3.5 text-[15px] font-medium hover:bg-raised">
      <Icon name={icon} size={20} className="shrink-0 text-lime" />
      <span className="min-w-0 flex-1 leading-tight">{label}</span>
    </Link>
  );
}

type Metric = 'workouts' | 'sets' | 'volume';

function Overview({ sessions, sets, units }: { sessions: WorkoutSession[]; sets: SessionSet[]; units: Units }) {
  const [metric, setMetric] = useState<Metric>('workouts');
  const exercises = useMemo(() => loggedExercises(sessions, sets), [sessions, sets]);
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const chosen = exerciseId ?? exercises[0]?.exerciseId ?? null;
  const today = new Date();

  const weeks = useMemo(() => weeklySummary(sessions, sets, today, 8), [sessions, sets]); // eslint-disable-line react-hooks/exhaustive-deps
  const muscles = useMemo(() => setsPerMuscle(sessions, sets, addDays(today, -28)), [sessions, sets]); // eslint-disable-line react-hooks/exhaustive-deps
  const history = useMemo(() => (chosen ? exerciseHistory(chosen, sessions, sets) : []), [chosen, sessions, sets]);

  const weekData: Datum[] = weeks.map((w) => ({
    label: String(w.start.getDate()),
    full: `Week of ${formatDayMonth(w.start)}`,
    value: metric === 'workouts' ? w.workouts : metric === 'sets' ? w.sets : Math.round(toDisplay(w.volumeKg, units))
  }));
  const fmt = metric === 'volume' ? (v: number) => `${v.toLocaleString('en-GB')} ${units}` : (v: number) => String(v);
  const total = weeks.reduce((t, w) => t + w.workouts, 0);

  // Bodyweight exercises (no weight logged) track reps instead.
  const byReps = history.length > 0 && history.every((p) => p.topWeightKg === 0);
  const lineData: Datum[] = history.map((p) => ({
    label: formatDayMonth(new Date(p.date)),
    full: `${formatDayMonth(new Date(p.date))} · ${byReps ? `${p.topReps} reps` : `${formatWeight(p.topWeightKg, units)} × ${p.topReps}`}`,
    value: byReps ? p.topReps : toDisplay(p.topWeightKg, units)
  }));
  const first = history[0];
  const last = history.at(-1);
  const best = history.reduce((m, p) => Math.max(m, p.topWeightKg), 0);

  return (
    <div className="flex flex-col gap-4 px-6">
      <div className="grid grid-cols-3 gap-3">
        <Stat value={String(total)} label="Workouts, 8 wks" />
        <Stat value={`${activeWeeks(weeks)}/8`} label="Weeks trained" />
        <Stat value={String(weeks.at(-1)!.sets)} label="Sets this week" />
      </div>

      <ChartFrame title="Weekly training">
        <div className="nobar -mx-1 mb-3 flex gap-2 overflow-x-auto px-1" role="group" aria-label="Measure">
          <Chip selected={metric === 'workouts'} onClick={() => setMetric('workouts')}>Workouts</Chip>
          <Chip selected={metric === 'sets'} onClick={() => setMetric('sets')}>Sets</Chip>
          <Chip selected={metric === 'volume'} onClick={() => setMetric('volume')}>Volume</Chip>
        </div>
        <WeeklyBars data={weekData} format={fmt} valueLabel={metric === 'volume' ? `Volume (${units})` : metric === 'sets' ? 'Sets' : 'Workouts'} />
        {metric === 'volume' && <p className="text-xs text-muted">Volume = weight × reps, added up over every set.</p>}
      </ChartFrame>

      {chosen && (
        <ChartFrame
          title="Exercise progress"
          summary={!byReps && first && last && history.length > 1 ? <>Top set: {formatWeight(first.topWeightKg, units)} → <span className="text-ink">{formatWeight(last.topWeightKg, units)}</span></> : undefined}
        >
          <div className="nobar -mx-1 mb-3 flex gap-2 overflow-x-auto px-1" role="group" aria-label="Exercise">
            {exercises.map((e) => (
              <Chip key={e.exerciseId} selected={e.exerciseId === chosen} onClick={() => setExerciseId(e.exerciseId)}>
                {EXERCISE_BY_ID.get(e.exerciseId)?.name ?? 'Exercise'}
              </Chip>
            ))}
          </div>
          {history.length < 2 ? (
            <p className="py-6 text-center text-sm text-muted">Log this exercise in one more workout to see a trend.</p>
          ) : (
            <TrendLine data={lineData} format={(v) => (byReps ? `${v} reps` : `${v} ${units}`)} valueLabel={byReps ? 'Best set (reps)' : `Top set weight (${units})`} />
          )}
          {best > 0 && <p className="text-xs text-muted">Heaviest so far: {formatWeight(best, units)}</p>}
        </ChartFrame>
      )}

      <ChartFrame title="Sets per muscle" summary="Last 4 weeks">
        {muscles.length ? (
          <RankBars rows={muscles.map((m) => ({ label: MUSCLE_LABEL[m.muscle], value: m.sets }))} />
        ) : (
          <p className="py-4 text-center text-sm text-muted">No sets in the last 4 weeks.</p>
        )}
      </ChartFrame>
    </div>
  );
}

function Records({ sessions, sets, units }: { sessions: WorkoutSession[]; sets: SessionSet[]; units: Units }) {
  const prs = useMemo(() => personalRecords(sessions, sets, new Date()), [sessions, sets]);
  return (
    <div className="px-6">
      <p className="mb-3 text-sm text-muted">Your heaviest set for each exercise, dated when you first reached it.</p>
      <ul className="overflow-hidden rounded-[20px] border border-hair bg-surface">
        {prs.map((r, i) => (
          <li key={r.exerciseId} className={i ? 'border-t border-hair' : ''}>
            <Link to={`/progress/session/${r.sessionId}`} className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-raised">
              <Icon name="trophy" size={20} className={r.recent ? 'text-lime' : 'text-muted'} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{EXERCISE_BY_ID.get(r.exerciseId)?.name ?? 'Exercise'}</span>
                <span className="block text-sm text-muted">{formatDayMonth(new Date(r.date))}</span>
              </span>
              <span className="tnum text-right font-semibold">
                {r.weightKg > 0 ? `${formatWeight(r.weightKg, units)} × ${r.reps}` : `${r.reps} reps`}
                {r.recent && <span className="ml-2 rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold text-bg">New</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function History({ sessions, sets }: { sessions: WorkoutSession[]; sets: SessionSet[] }) {
  const data = useMemo(() => {
    const done = sessions.filter((s) => s.status === 'completed');
    const setsBySession = new Map<string, number>();
    for (const s of countedSets(sets, sessions)) setsBySession.set(s.session_id, (setsBySession.get(s.session_id) ?? 0) + 1);
    const groups = new Map<string, WorkoutSession[]>();
    for (const s of done) {
      const label = new Date(s.started_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      groups.set(label, [...(groups.get(label) ?? []), s]);
    }
    return { setsBySession, groups: [...groups.entries()] };
  }, [sessions, sets]);

  return (
    <>
      {data.groups.map(([label, list]) => (
        <section key={label}>
          <h2 className="mb-3 mt-2 px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</h2>
          <ul className="mx-6 mb-6 overflow-hidden rounded-[20px] border border-hair bg-surface">
            {list.map((s, i) => (
              <li key={s.id} className={i ? 'border-t border-hair' : ''}>
                <Link to={`/progress/session/${s.id}`} className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-raised">
                  <span className="tnum w-12 text-center">
                    <span className="block font-display text-lg font-semibold leading-none">{new Date(s.started_at).getDate()}</span>
                    <span className="text-xs text-muted">{new Date(s.started_at).toLocaleDateString('en-GB', { month: 'short' })}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.name}</span>
                    <span className="tnum block text-sm text-muted">
                      {data.setsBySession.get(s.id) ?? 0} sets{s.duration_seconds ? ` · ${formatMinutes(s.duration_seconds)}` : ''}
                    </span>
                  </span>
                  <Icon name="next" size={18} className="text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Card className="px-4 py-4">
      <p className="tnum font-display text-[22px] font-semibold leading-none">{value}</p>
      <p className="mt-2 text-xs leading-tight text-muted">{label}</p>
    </Card>
  );
}
