import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Card, Header, IconButton, SectionLabel, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { useActivePlan, useAllSets, useCheckins, useProfile, useSessions } from '../lib/hooks';
import { weeklyReport } from '../domain/report';
import { EXERCISE_BY_ID } from '../data/exercises';
import { addDays, formatDayMonth, localDate, parseLocalDate, startOfWeek } from '../lib/dates';
import { formatWeight } from '../lib/units';

export default function Report() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const plan = useActivePlan();
  const sessions = useSessions();
  const sets = useAllSets();
  const checkins = useCheckins();
  const [params, setParams] = useSearchParams();
  const thisWeek = startOfWeek(new Date());
  const asked = params.get('week');
  const start = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? startOfWeek(parseLocalDate(asked)) : thisWeek;

  const report = useMemo(() => {
    if (!sessions || !sets || !checkins || !plan) return null;
    return weeklyReport(start, { sessions, sets, checkins, workouts: plan.workouts, program: plan.program });
  }, [sessions, sets, checkins, plan, start.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!report || !profile) return <Spinner />;
  const units = profile.units;
  const isCurrent = start.getTime() === thisWeek.getTime();
  const go = (d: Date) => setParams(d.getTime() === thisWeek.getTime() ? {} : { week: localDate(d) }, { replace: true });

  return (
    <div className="pb-10">
      <Header back title="Weekly report" />
      <div className="flex items-center justify-between px-3">
        <IconButton icon="back" label="Previous week" onClick={() => go(addDays(start, -7))} />
        <div className="text-center">
          <p className="font-semibold">{formatDayMonth(report.start)} – {formatDayMonth(report.end)}</p>
          <p className="text-xs text-muted">{isCurrent ? 'This week so far' : 'Week summary'}</p>
        </div>
        <IconButton icon="next" label="Next week" disabled={isCurrent} onClick={() => go(addDays(start, 7))} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3 px-6">
        <Tile value={`${report.workouts}${report.planned ? `/${report.planned}` : ''}`} label="Workouts" />
        <Tile value={String(report.totalSets)} label="Sets" />
        <Tile value={`${report.activeWeeksOf4}/4`} label="Active weeks" />
      </div>

      <SectionLabel>Suggestions for next week</SectionLabel>
      <ul className="flex flex-col gap-2 px-6">
        {report.suggestions.map((s) => (
          <li key={s} className="flex gap-3 rounded-[14px] border border-hair bg-surface p-3 text-[15px]">
            <Icon name="spark" size={18} className="mt-0.5 text-lime" />
            <span>{s}</span>
          </li>
        ))}
      </ul>

      <SectionLabel>Strength</SectionLabel>
      <div className="px-6">
        {report.improvements.length === 0 && report.firsts.length === 0 ? (
          <p className="text-sm text-muted">{report.workouts ? 'Same weights as before this week. Steady is good.' : 'No workouts logged this week.'}</p>
        ) : (
          <ul className="overflow-hidden rounded-[20px] border border-hair bg-surface">
            {report.improvements.map((i, n) => (
              <li key={i.exerciseId} className={`flex items-center gap-3 px-4 py-3 ${n ? 'border-t border-hair' : ''}`}>
                <Icon name="up" size={18} className="text-lime" />
                <span className="flex-1">{EXERCISE_BY_ID.get(i.exerciseId)?.name}</span>
                <span className="tnum text-sm text-muted">{formatWeight(i.beforeKg, units)} → <span className="font-semibold text-ink">{formatWeight(i.afterKg, units)}</span></span>
              </li>
            ))}
            {report.firsts.map((id, n) => (
              <li key={id} className={`flex items-center gap-3 px-4 py-3 ${n || report.improvements.length ? 'border-t border-hair' : ''}`}>
                <Icon name="plus" size={18} className="text-muted" />
                <span className="flex-1">{EXERCISE_BY_ID.get(id)?.name}</span>
                <span className="text-sm text-muted">First time</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <SectionLabel>Exercises performed</SectionLabel>
      <div className="px-6">
        {report.exercises.length ? (
          <ul className="flex flex-wrap gap-2">
            {report.exercises.map((e) => (
              <li key={e.exerciseId} className="rounded-full border border-control px-3 py-1.5 text-sm">
                {EXERCISE_BY_ID.get(e.exerciseId)?.name} <span className="tnum text-muted">· {e.sets} sets</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">None this week.</p>
        )}
      </div>

      <SectionLabel>Recovery</SectionLabel>
      <div className="px-6">
        {report.recovery.days === 0 ? (
          <p className="text-sm text-muted">No check-ins this week.</p>
        ) : (
          <div className="grid grid-cols-3 gap-3">
            <Tile value={report.recovery.energy != null ? `${report.recovery.energy}/5` : '—'} label="Avg energy" />
            <Tile value={report.recovery.soreness != null ? `${report.recovery.soreness}/5` : '—'} label="Avg soreness" />
            <Tile value={report.recovery.sleepHours != null ? `${report.recovery.sleepHours} h` : '—'} label="Avg sleep" />
          </div>
        )}
        {report.recovery.days > 0 && <p className="mt-2 text-xs text-muted">From {report.recovery.days} check-in{report.recovery.days === 1 ? '' : 's'}.</p>}
      </div>
    </div>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <Card className="px-4 py-4">
      <p className="tnum font-display text-[22px] font-semibold leading-none">{value}</p>
      <p className="mt-2 text-xs leading-tight text-muted">{label}</p>
    </Card>
  );
}
