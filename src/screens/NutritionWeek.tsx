// Weekly nutrition report: real logged days only, gentle tip, no judgement.
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Empty, Header, IconButton, SectionLabel, Spinner } from '../components/ui';
import { ChartFrame, WeeklyBars, type Datum } from '../components/charts';
import { fmt } from '../components/nutrition';
import { useProfile, useSessions } from '../lib/hooks';
import { latestWeight, useFoodRange, useWaterRange, useWeights } from '../lib/nutrition';
import { DAY_SHORT, addDays, formatDayMonth, localDate, parseLocalDate, startOfWeek } from '../lib/dates';
import { formatWeight } from '../lib/units';
import { targetsFor, weeklyReport } from '../domain/nutrition';

export default function NutritionWeek() {
  const { userId } = useAuth();
  const [params, setParams] = useSearchParams();
  const thisWeek = localDate(startOfWeek());
  const start = params.get('week') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('week')!) ? params.get('week')! : thisWeek;
  const days = Array.from({ length: 7 }, (_, i) => localDate(addDays(parseLocalDate(start), i)));
  const profile = useProfile(userId);
  const food = useFoodRange(days[0]!, days[6]!);
  const water = useWaterRange(days[0]!, days[6]!);
  const weights = useWeights();
  const sessions = useSessions();
  if (!profile || !food || !water || !weights || !sessions) return <Spinner />;

  const t = targetsFor(profile, latestWeight(weights), parseLocalDate(days[6]!), false);
  const r = weeklyReport(days, food, water, weights, t);
  const trained = sessions.filter((s) => s.status === 'completed' && days.includes(localDate(new Date(s.started_at)))).length;
  const move = (n: number) => {
    const w = localDate(addDays(parseLocalDate(start), n * 7));
    setParams(w === thisWeek ? {} : { week: w }, { replace: true });
  };
  const data: Datum[] = r.days.map((d) => ({ label: DAY_SHORT[parseLocalDate(d.day).getDay()]!, full: formatDayMonth(parseLocalDate(d.day)), value: d.logged ? Math.round(d.totals.kcal) : null }));
  const proteinData: Datum[] = r.days.map((d) => ({ label: DAY_SHORT[parseLocalDate(d.day).getDay()]!, full: formatDayMonth(parseLocalDate(d.day)), value: d.logged ? Math.round(d.totals.protein_g) : null }));

  return (
    <div className="pb-10">
      <Header back="/nutrition" title="Weekly report" />
      <div className="mx-6 mb-4 flex items-center justify-between rounded-full border border-hair bg-surface px-1">
        <IconButton icon="back" label="Previous week" onClick={() => move(-1)} />
        <span className="text-sm font-medium">{formatDayMonth(parseLocalDate(days[0]!))} – {formatDayMonth(parseLocalDate(days[6]!))}</span>
        <IconButton icon="next" label="Next week" disabled={start >= thisWeek} onClick={() => move(1)} />
      </div>

      {r.loggedDays === 0 ? (
        <div className="mx-6"><Empty icon="report" title="Nothing logged this week" body="Log a few meals and your report appears here: energy, protein, water and a tip for next week." action={<Link to="/nutrition" className="text-sm text-lime">Go to today</Link>} /></div>
      ) : (
        <>
          <div className="mx-6 grid grid-cols-2 gap-3">
            <Stat label="Days logged" value={`${r.loggedDays} of 7`} />
            <Stat label="Workouts" value={`${trained}`} />
            {r.avgKcal !== null && t.mode === 'numbers' && <Stat label="Average energy" value={`${fmt(r.avgKcal)} kcal`} sub={r.daysInRange !== null ? `${r.daysInRange} of ${r.loggedDays} days in range` : undefined} />}
            {r.proteinDays !== null && t.mode === 'numbers' && <Stat label="Protein" value={`${r.proteinDays} of ${r.loggedDays} days`} sub="reached your range" />}
            <Stat label="Water" value={r.avgWaterMl !== null ? `${(r.avgWaterMl / 1000).toFixed(1)} L` : 'Not logged'} sub={r.avgWaterMl !== null ? 'average a day' : undefined} />
            <Stat label="Weight trend" value={r.weightChange !== null ? `${r.weightChange > 0 ? '+' : ''}${formatWeight(r.weightChange, profile.units)}` : 'Not enough data'} />
          </div>

          <div className="mx-6 mt-3 flex gap-3 rounded-[20px] border border-lime/30 bg-surface p-4">
            <span className="mt-0.5 text-lime" aria-hidden>✦</span>
            <p className="text-sm leading-snug"><span className="mb-0.5 block text-xs text-muted">For next week</span>{r.tip}</p>
          </div>

          {t.mode === 'numbers' && (
            <>
              <SectionLabel>Energy by day</SectionLabel>
              <div className="mx-6">
                <ChartFrame title="Energy by day" summary={t.kcal ? `Your range: ${fmt(t.kcal[0])}–${fmt(t.kcal[1])} kcal. Days with nothing logged are left empty.` : undefined}>
                  <WeeklyBars data={data} format={(v) => `${fmt(v)} kcal`} valueLabel="Energy (kcal)" per="day" />
                </ChartFrame>
              </div>
              <SectionLabel>Protein by day</SectionLabel>
              <div className="mx-6">
                <ChartFrame title="Protein by day" summary={t.protein ? `Your range: ${t.protein[0]}–${t.protein[1]} g.` : undefined}>
                  <WeeklyBars data={proteinData} format={(v) => `${fmt(v)} g`} valueLabel="Protein (g)" per="day" />
                </ChartFrame>
              </div>
            </>
          )}
          <p className="mx-6 mt-4 text-xs text-muted">Averages count only days with food logged, so a forgotten day doesn't look like a day without eating.</p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[18px] border border-hair bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="tnum mt-1 text-[17px] font-semibold">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}
