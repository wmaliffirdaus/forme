import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../auth/AuthProvider';
import { Empty, Header, Spinner } from '../components/ui';
import { Icon, type IconName } from '../components/Icon';
import { db } from '../lib/db';
import { useProfile } from '../lib/hooks';
import { loadAchievementData } from '../lib/smart';
import { buildTimeline, type TimelineEvent } from '../domain/achievements';
import { EXERCISE_BY_ID } from '../data/exercises';
import { formatDayMonth } from '../lib/dates';
import { formatWeight } from '../lib/units';

const ICON: Record<TimelineEvent['kind'], IconName> = { start: 'flag', first: 'play', achievement: 'medal', record: 'trophy', challenge: 'check' };

export default function Timeline() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const changes = useLiveQuery(async () => (await db.workout_sessions.count()) + (await db.session_sets.count()) + (await db.user_achievements.count()));
  const [events, setEvents] = useState<TimelineEvent[] | null>(null);

  useEffect(() => {
    if (!profile) return;
    let live = true;
    (async () => {
      const data = await loadAchievementData();
      const challenges = (await db.user_achievements.toArray()).filter((a) => !a.deleted_at && a.key.startsWith('challenge:'));
      const list = buildTimeline(data, challenges, (id) => EXERCISE_BY_ID.get(id)?.name ?? 'Exercise', (kg) => formatWeight(kg, profile.units));
      if (live) setEvents(list);
    })();
    return () => { live = false; };
  }, [profile, changes]);

  if (!events) return <Spinner />;
  const groups = new Map<string, TimelineEvent[]>();
  for (const e of events) {
    const label = new Date(e.date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    groups.set(label, [...(groups.get(label) ?? []), e]);
  }

  return (
    <div className="pb-10">
      <Header back title="Your timeline" />
      {events.length <= 1 ? (
        <Empty icon="route" title="Nothing on your timeline yet" body="Workouts, records and milestones appear on this timeline as you train." />
      ) : (
        [...groups.entries()].map(([label, list]) => (
          <section key={label} className="px-6">
            <h2 className="mb-3 mt-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</h2>
            <ol className="relative ml-5 border-l border-line">
              {list.map((e) => {
                const body = (
                  <>
                    <p className="text-xs text-muted">{formatDayMonth(new Date(e.date))}</p>
                    <p className="font-semibold">{e.title}</p>
                    {e.detail && <p className="mt-0.5 text-sm text-muted">{e.detail}</p>}
                  </>
                );
                return (
                  <li key={e.id} className="relative pb-5 pl-8">
                    <span className={`absolute -left-[17px] top-0 grid h-8 w-8 place-items-center rounded-full border-4 border-bg ${e.kind === 'record' || e.kind === 'achievement' ? 'bg-lime text-bg' : 'bg-raised text-ink'}`}>
                      <Icon name={ICON[e.kind]} size={15} />
                    </span>
                    {e.link ? <Link to={e.link} className="block rounded-[14px] hover:bg-surface">{body}</Link> : body}
                  </li>
                );
              })}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}
