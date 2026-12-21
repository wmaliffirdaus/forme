import { useMemo } from 'react';
import { Link } from 'react-router';
import { Card, Empty, PageTitle, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { useAllSets, useSessions } from '../lib/hooks';
import { countedSets } from '../domain/history';
import { formatDayMonth, formatMinutes } from '../lib/dates';

export default function Progress() {
  const sessions = useSessions();
  const sets = useAllSets();

  const data = useMemo(() => {
    if (!sessions || !sets) return null;
    const done = sessions.filter((s) => s.status === 'completed');
    const counted = countedSets(sets, sessions);
    const setsBySession = new Map<string, number>();
    for (const s of counted) setsBySession.set(s.session_id, (setsBySession.get(s.session_id) ?? 0) + 1);
    const groups = new Map<string, typeof done>();
    for (const s of done) {
      const label = new Date(s.started_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      groups.set(label, [...(groups.get(label) ?? []), s]);
    }
    return {
      total: done.length,
      totalSets: counted.length,
      totalSeconds: done.reduce((t, s) => t + (s.duration_seconds ?? 0), 0),
      setsBySession,
      groups: [...groups.entries()]
    };
  }, [sessions, sets]);

  if (!data) return <Spinner />;

  return (
    <div className="pb-8">
      <PageTitle title="Progress" eyebrow="Workout history" />
      {data.total === 0 ? (
        <Empty
          icon="chart"
          title="No workouts yet"
          body="Finish your first workout and it will appear here, with every set you logged."
          action={<Link to="/" className="inline-flex h-12 items-center rounded-full bg-lime px-6 font-semibold text-bg">Go to today</Link>}
        />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3 px-6">
            <Stat value={String(data.total)} label="Workouts" />
            <Stat value={String(data.totalSets)} label="Sets" />
            <Stat value={formatMinutes(data.totalSeconds)} label="Time" />
          </div>
          {data.groups.map(([label, list]) => (
            <section key={label}>
              <h2 className="mb-3 mt-8 px-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</h2>
              <ul className="mx-6 overflow-hidden rounded-[20px] border border-hair bg-surface">
                {list.map((s, i) => (
                  <li key={s.id} className={i ? 'border-t border-hair' : ''}>
                    <Link to={`/progress/session/${s.id}`} className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-raised">
                      <span className="tnum w-12 text-center">
                        <span className="block font-display text-lg font-semibold leading-none">{new Date(s.started_at).getDate()}</span>
                        <span className="text-xs text-muted">{formatDayMonth(new Date(s.started_at)).split(' ')[1]}</span>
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
      )}
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Card className="px-4 py-4">
      <p className="tnum font-display text-[22px] font-semibold leading-none">{value}</p>
      <p className="mt-2 text-xs text-muted">{label}</p>
    </Card>
  );
}
