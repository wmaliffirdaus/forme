import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../auth/AuthProvider';
import { Header, SectionLabel, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { db } from '../lib/db';
import { loadAchievementData, recordAchievements } from '../lib/smart';
import { evaluateAchievements, weeklyChallenge, type AchievementCategory, type AchievementStatus, type WeeklyChallenge } from '../domain/achievements';
import { formatDayMonth } from '../lib/dates';

const CATEGORY_LABEL: Record<Exclude<AchievementCategory, 'challenge'>, string> = {
  milestone: 'Workout milestones',
  consistency: 'Consistency',
  record: 'Personal records',
  comeback: 'Gym Comeback',
  wellbeing: 'Looking after yourself'
};

export default function Achievements() {
  const { userId } = useAuth();
  const stored = useLiveQuery(async () => (await db.user_achievements.toArray()).filter((a) => !a.deleted_at));
  const [data, setData] = useState<{ list: AchievementStatus[]; challenge: WeeklyChallenge } | null>(null);
  // Recompute whenever stored badges change (a sync or a new workout).
  useEffect(() => {
    let live = true;
    (async () => {
      if (userId) await recordAchievements(userId);
      const d = await loadAchievementData();
      if (live) setData({ list: evaluateAchievements(d), challenge: weeklyChallenge(new Date(), d) });
    })();
    return () => { live = false; };
  }, [userId, stored?.length]);

  const earnedAt = useMemo(() => new Map((stored ?? []).map((a) => [a.key, a.earned_at])), [stored]);
  if (!data || !stored) return <Spinner />;

  // A badge stays earned once stored, even if the records behind it change.
  const list = data.list.map((a) => ({ ...a, earnedAt: earnedAt.get(a.key) ?? a.earnedAt }));
  const earnedCount = list.filter((a) => a.earnedAt).length;
  const pastChallenges = stored.filter((a) => a.key.startsWith('challenge:')).sort((a, b) => b.earned_at.localeCompare(a.earned_at));
  const c = data.challenge;
  const cDone = !!(earnedAt.get(c.key) ?? c.earnedAt);

  return (
    <div className="pb-10">
      <Header back title="Achievements" />
      <div className="px-6">
        <p className="text-sm text-muted">{earnedCount} of {list.length} badges earned{pastChallenges.length ? ` · ${pastChallenges.length} weekly challenge${pastChallenges.length === 1 ? '' : 's'} completed` : ''}</p>

        <section aria-label="This week's challenge" className={`mt-4 rounded-[20px] border p-5 ${cDone ? 'border-lime/50 bg-surface' : 'border-hair bg-surface'}`}>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-lime">This week's challenge</p>
          <h2 className="mt-2 text-xl font-semibold">{c.title}</h2>
          <p className="mt-1 text-sm text-muted">{c.description}</p>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuemin={0} aria-valuemax={c.target} aria-valuenow={c.current} aria-label="Challenge progress">
              <div className="h-full rounded-full bg-lime" style={{ width: `${(c.current / c.target) * 100}%` }} />
            </div>
            <span className="tnum text-sm font-semibold">{cDone ? 'Done' : `${c.current}/${c.target}`}</span>
          </div>
          <p className="mt-3 text-xs text-muted">A new challenge starts every Monday. If you miss one, you lose nothing.</p>
        </section>
      </div>

      {(Object.keys(CATEGORY_LABEL) as (keyof typeof CATEGORY_LABEL)[]).map((cat) => {
        const items = list.filter((a) => a.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat}>
            <SectionLabel>{CATEGORY_LABEL[cat]}</SectionLabel>
            <ul className="grid grid-cols-2 gap-3 px-6">
              {items.map((a) => (
                <li key={a.key} className={`rounded-[20px] border p-4 ${a.earnedAt ? 'border-lime/40 bg-surface' : 'border-hair bg-surface/60'}`} aria-label={`${a.title}: ${a.earnedAt ? 'earned' : `${a.current} of ${a.target}`}`}>
                  <span className={`grid h-10 w-10 place-items-center rounded-full ${a.earnedAt ? 'bg-lime text-bg' : 'bg-raised text-muted'}`}>
                    <Icon name="medal" size={20} />
                  </span>
                  <p className={`mt-3 font-semibold leading-tight ${a.earnedAt ? '' : 'text-muted'}`}>{a.title}</p>
                  <p className="mt-1 text-xs text-muted">{a.description}</p>
                  <p className="tnum mt-2 text-xs font-medium">
                    {a.earnedAt ? <span className="text-lime">Earned {formatDayMonth(new Date(a.earnedAt))}</span> : <span className="text-muted">{a.current}/{a.target}</span>}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
