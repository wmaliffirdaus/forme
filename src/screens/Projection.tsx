// Progress › Goal projection: estimated ranges from the user's own logs. Never predicts body shape or muscle gain.
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Card, Chip, Header, SectionLabel, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { ProjectionChart, RankBars, type ProjectionPoint } from '../components/charts';
import { MUSCLE_LABEL } from '../components/ExercisePicker';
import { EXERCISE_BY_ID } from '../data/exercises';
import { useActivePlan, useAllSets, useCheckins, useProfile, useSessions } from '../lib/hooks';
import { latestWeight, useFoodRange, useWeights } from '../lib/nutrition';
import { saveRows } from '../lib/repo';
import { addDays, formatDayMonth, localDate } from '../lib/dates';
import { toDisplay } from '../lib/units';
import { targetsFor } from '../domain/nutrition';
import {
  FOCUS_LABEL, HORIZON_WEEKS, NEED, focusOf, projectGoals, projectionSuggestions,
  type CountProjection, type FocusGoal, type LiftProjection, type Outcome, type Projection as Result
} from '../domain/projection';
import type { Units } from '../domain/types';

const GOALS: { key: FocusGoal; label: string }[] = [
  { key: 'strength', label: 'Strength' }, { key: 'muscle', label: 'Muscle' }, { key: 'fitness', label: 'Fitness' }
];

const SOURCES: Record<FocusGoal, { label: string; href: string }[]> = {
  strength: [
    { label: 'Strength over time in 14,690 people (Steele et al., 2022)', href: 'https://doi.org/10.1080/02701367.2022.2070592' },
    { label: 'How much results vary between people (Hubal et al., 2005)', href: 'https://pubmed.ncbi.nlm.nih.gov/15947721/' }
  ],
  muscle: [
    { label: 'Muscle growth in men, 111 studies (Benito et al., 2020)', href: 'https://doi.org/10.3390/ijerph17041285' },
    { label: 'Muscle growth in women (Hagstrom et al., 2020)', href: 'https://doi.org/10.1007/s40279-019-01247-x' },
    { label: 'Weekly sets and muscle growth (Schoenfeld et al., 2017)', href: 'https://pubmed.ncbi.nlm.nih.gov/27433992/' }
  ],
  fitness: [{ label: 'Physical activity guidelines (WHO, 2020)', href: 'https://bjsm.bmj.com/content/54/24/1451' }]
};

/** Rounds to whole units (halves for light weights), so a range never looks more exact than it is. */
function round(kg: number, units: Units): number {
  const v = toDisplay(kg, units);
  return v < 30 ? Math.round(v * 2) / 2 : Math.round(v);
}
function kgRange(o: { low: number; high: number }, units: Units): string {
  const [a, b] = [round(o.low, units), round(o.high, units)];
  return a === b ? `About ${a} ${units}` : `${a}–${b} ${units}`;
}
const countRange = (o: Outcome) => (o.low === o.high ? String(o.low) : `${o.low}–${o.high}`);

export default function Projection() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const sessions = useSessions();
  const sets = useAllSets();
  const checkins = useCheckins();
  const plan = useActivePlan();
  const weights = useWeights();
  const today = useMemo(() => new Date(), []);
  const food = useFoodRange(localDate(addDays(today, -28)), localDate(today));
  const [params, setParams] = useSearchParams();

  const data = useMemo(() => {
    if (!profile || !sessions || !sets || !checkins || !plan || !weights || !food) return null;
    const input = {
      today, experience: profile.experience, sessions, sets, checkins, food,
      targets: targetsFor(profile, latestWeight(weights), today),
      plannedPerWeek: plan.workouts.filter((w) => w.weekday !== null).length,
      protect: plan.program?.assessment?.protect
    };
    return { input, result: projectGoals(input) };
  }, [profile, sessions, sets, checkins, plan, weights, food, today]);

  if (!profile || !data) return <Spinner />;
  const saved = focusOf(profile.goals);
  const goal = GOALS.find((g) => g.key === params.get('goal'))?.key ?? saved;
  const isGoal = profile.goals[0] === FOCUS_LABEL[goal];
  const { result, input } = data;
  const r = result.readiness;
  const ready = goal === 'strength' ? r.strengthReady : r.ready;

  return (
    <div className="pb-10">
      <Header back="/progress" title="Goal projection" />
      <div role="group" aria-label="Goal to explore" className="mx-6 grid grid-cols-3 rounded-full border border-hair bg-surface p-1">
        {GOALS.map((g) => (
          <button key={g.key} type="button" aria-pressed={goal === g.key} onClick={() => setParams({ goal: g.key }, { replace: true })}
            className={`h-10 rounded-full text-sm font-semibold ${goal === g.key ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}>{g.label}</button>
        ))}
      </div>
      <div className="mx-6 flex min-h-12 items-center justify-between gap-3 text-sm" aria-live="polite">
        {isGoal ? (
          <span className="flex items-center gap-2 text-muted"><Icon name="check" size={16} className="text-lime" />This is your goal</span>
        ) : (
          <>
            <span className="text-muted">{profile.goals[0] ? `Your goal: ${profile.goals[0]}` : 'No goal set'}</span>
            <button type="button" className="h-11 shrink-0 font-semibold text-lime"
              onClick={() => saveRows('profiles', [{ ...profile, goals: [FOCUS_LABEL[goal], ...profile.goals.slice(1).filter((x) => x !== FOCUS_LABEL[goal])] }])}>Set as my goal</button>
          </>
        )}
      </div>

      {!ready ? <NotReady result={result} goal={goal} />
        : goal === 'strength' ? <Strength lifts={result.lifts} units={profile.units} today={today} result={result} planned={input.plannedPerWeek} />
        : goal === 'muscle' ? <Muscle result={result} today={today} />
        : <Fitness result={result} today={today} />}

      {ready && (
        <>
          <Habits result={result} />
          <SectionLabel>What would help most</SectionLabel>
          <Card as="section" className="mx-6 divide-y divide-hair px-[18px]">
            {projectionSuggestions(goal, result, input).map((s) => (
              <div key={s.title} className="flex gap-3 py-4">
                <span aria-hidden="true" className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-lime" />
                <div><p className="font-semibold">{s.title}</p><p className="text-sm text-muted">{s.body}</p></div>
              </div>
            ))}
          </Card>
        </>
      )}
      <How goal={goal} />
      <p className="mx-6 mt-4 text-xs leading-relaxed text-muted">
        These are estimates, not guaranteed results. Sleep, health, age and training history change how fast people progress.
        {goal === 'strength' && ' Do not test a heavy single lift to check this number.'}
        {goal === 'muscle' && ' FORME does not predict body shape.'}
      </p>
    </div>
  );
}

function Bar({ value }: { value: number }) {
  return <div className="mt-2 h-1.5 rounded-full bg-line" aria-hidden="true"><div className="h-1.5 rounded-full bg-lime" style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} /></div>;
}

function Row({ label, value, share, note }: { label: string; value: string; share?: number; note?: ReactNode }) {
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3"><span>{label}</span><span className="tnum text-right font-semibold">{value}</span></p>
      {share !== undefined && <Bar value={share} />}
      {note && <p className="mt-1.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

function NotReady({ result, goal }: { result: Result; goal: FocusGoal }) {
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

function Hero({ label, value, note, estimate = true, children }: { label: string; value: string; note: string; estimate?: boolean; children: ReactNode }) {
  return (
    <Card as="section" className="mx-6 p-[18px]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-sans text-sm tracking-normal text-muted">{label}</h2>
        {estimate && <span className="shrink-0 rounded-full border border-control px-2.5 py-0.5 text-xs text-muted">Estimate</span>}
      </div>
      <p className="tnum mt-2 font-display text-[40px] font-semibold leading-tight tracking-tight">{value}</p>
      <p className="mt-1 text-sm text-muted">{note}</p>
      {children}
    </Card>
  );
}

function Timeline({ today, now, rows }: { today: Date; now: string; rows: { weeks: number; text: string }[] }) {
  const items = [{ weeks: 0, text: now }, ...rows];
  return (
    <>
      <SectionLabel>Timeline</SectionLabel>
      <Card className="mx-6 px-[18px] py-2">
        <ol aria-label="Estimated timeline">
          {items.map((x, i) => (
            <li key={x.weeks} className="relative flex min-h-11 items-center justify-between gap-3 pl-7">
              {i > 0 && <span aria-hidden="true" className="absolute left-[5px] top-0 h-[calc(50%-6px)] w-0.5 bg-line" />}
              {i < items.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[5px] h-[calc(50%-6px)] w-0.5 bg-line" />}
              <span aria-hidden="true" className={`absolute left-0 h-3 w-3 rounded-full border-2 border-lime ${i === 0 ? 'bg-lime' : ''}`} />
              <span>{x.weeks ? `Week ${x.weeks}` : 'Today'} <span className="text-sm text-muted">{formatDayMonth(addDays(today, x.weeks * 7))}</span></span>
              <span className="tnum text-right font-semibold">{x.text}</span>
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}

function Outcomes({ same, full, sameNote, fullNote, planDone }: { same: string; full: string | null; sameNote: string; fullNote: string; planDone: boolean }) {
  return (
    <>
      <SectionLabel>{`Possible outcomes in ${HORIZON_WEEKS} weeks`}</SectionLabel>
      <div className={`mx-6 grid gap-3 ${full ? 'grid-cols-2' : ''}`}>
        <div className="rounded-[20px] border border-lime bg-surface p-4">
          <p className="text-sm text-muted">Same habits</p><p className="tnum my-1 font-display text-[22px] font-semibold">{same}</p><p className="text-xs text-muted">{sameNote}</p>
        </div>
        {full && (
          <div className="rounded-[20px] border border-hair bg-surface p-4">
            <p className="text-sm text-muted">Full plan</p><p className="tnum my-1 font-display text-[22px] font-semibold">{full}</p><p className="text-xs text-muted">{fullNote}</p>
          </div>
        )}
      </div>
      {full === same && <p className="mx-6 mt-2 text-xs text-muted">Both are the same because you are close to completing your plan.</p>}
      {!full && planDone && <p className="mx-6 mt-2 text-xs text-muted">You already complete your plan, so there is one outcome.</p>}
    </>
  );
}

const perWeekText = (n: number) => { const r = Math.round(n * 2) / 2; return r < 1 ? 'Less than 1 workout a week' : `About ${r} ${r === 1 ? 'workout' : 'workouts'} a week`; };
const planText = (n: number) => `${n} ${n === 1 ? 'workout' : 'workouts'} a week`;

function Strength({ lifts, units, today, result, planned }: { lifts: LiftProjection[]; units: Units; today: Date; result: Result; planned: number }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const l = lifts.find((x) => x.exerciseId === chosen) ?? lifts[0]!;
  const name = EXERCISE_BY_ID.get(l.exerciseId)?.name ?? 'Exercise';
  const end = l.same[l.same.length - 1]!;
  const now = `${round(l.nowKg, units)} ${units}`;
  const t0 = today.getTime();
  const points: ProjectionPoint[] = [
    ...l.points.map((p) => ({ t: new Date(p.date).getTime(), full: `${formatDayMonth(new Date(p.date))}, from your logged sets`, value: toDisplay(p.kg, units) })),
    { t: t0, full: 'Today', range: [toDisplay(l.nowKg, units), toDisplay(l.nowKg, units)] as [number, number] },
    ...l.same.map((o) => ({ t: addDays(today, o.weeks * 7).getTime(), full: `${formatDayMonth(addDays(today, o.weeks * 7))}, estimate`, range: [toDisplay(o.low, units), toDisplay(o.high, units)] as [number, number] }))
  ];
  return (
    <>
      <Hero label={`${name} in ${HORIZON_WEEKS} weeks`} value={kgRange(end, units)} note={`Now ${now}. This is your best single lift, worked out from your logged sets.`}>
        <div className="mt-4">
          <ProjectionChart data={points} today={t0} label={`${name}: now ${now}, estimated ${kgRange(end, units)} in ${HORIZON_WEEKS} weeks`}
            format={(p) => (p.value !== undefined ? `${p.value} ${units}` : `${p.range![0]}–${p.range![1]} ${units}`)} />
        </div>
        <p className="mt-2 text-xs text-muted">Line: what you logged. Shaded area: estimated range.</p>
        {l.flat && <p className="mt-2 text-xs text-muted">This lift has not gone up in the last few weeks, so the range starts at no change.</p>}
        {lifts.length > 1 && (
          <div className="nobar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1" role="group" aria-label="Exercise">
            {lifts.map((x) => <Chip key={x.exerciseId} selected={x.exerciseId === l.exerciseId} onClick={() => setChosen(x.exerciseId)}>{EXERCISE_BY_ID.get(x.exerciseId)?.name ?? 'Exercise'}</Chip>)}
          </div>
        )}
      </Hero>
      <Timeline today={today} now={now} rows={l.same.map((o) => ({ weeks: o.weeks, text: kgRange(o, units) }))} />
      <Outcomes same={kgRange(end, units)} full={l.full ? kgRange(l.full[l.full.length - 1]!, units) : null}
        sameNote={perWeekText(result.habits.perWeek)} fullNote={planText(planned)} planDone={planned > 0} />
    </>
  );
}

function Counted({ c, unit, today, planned, days }: { c: CountProjection; unit: string; today: Date; planned: boolean; days: number }) {
  const end = c.same[c.same.length - 1]!;
  return (
    <>
      <Timeline today={today} now={`${c.now} in ${days === 28 ? '4 weeks' : `${days} days`}`} rows={c.same.map((o) => ({ weeks: o.weeks, text: `${countRange(o)} more` }))} />
      <Outcomes same={countRange(end)} full={c.full === null ? null : `About ${c.full}`} sameNote={unit} fullNote={unit} planDone={planned} />
    </>
  );
}

function Muscle({ result, today }: { result: Result; today: Date }) {
  return (
    <>
      <Hero label="Sets a week" estimate={false} value={String(Math.round(result.setsPerWeek))} note="Your recent average, by muscle group.">
        <div className="mt-5"><RankBars rows={result.muscles.map((m) => ({ label: MUSCLE_LABEL[m.muscle], value: Math.round(m.perWeek) }))} /></div>
        <p className="mt-4 text-xs text-muted">Studies link more weekly sets with more muscle growth. Low numbers still help.</p>
      </Hero>
      <Counted c={result.sets} unit="sets" today={today} planned={result.habits.planned !== null} days={result.habits.windowDays} />
      <Card as="section" className="mx-6 mt-4 p-[18px]">
        <h2 className="font-semibold">What studies found</h2>
        <p className="mt-2 text-sm text-muted">Men who trained with weights gained about 1.5 kg of muscle on average across 111 studies. Studies of women also found muscle growth.</p>
        <p className="mt-2 text-sm text-muted">These are averages, not your result. FORME cannot measure muscle, so it does not predict yours.</p>
      </Card>
    </>
  );
}

function Fitness({ result, today }: { result: Result; today: Date }) {
  const h = result.habits;
  const max = Math.max(1, ...h.weekly, h.perWeek);
  const days = Math.round(h.daysPerWeek * 10) / 10;
  const end = result.workouts.same[result.workouts.same.length - 1]!;
  return (
    <>
      <Hero label={`Workouts in the next ${HORIZON_WEEKS} weeks`} value={countRange(end)} note={`Based on ${h.workouts} workouts in the last ${h.windowDays} days.`}>
        <div className="mt-5" role="img" aria-label={`Workouts in each of the last 4 weeks: ${h.weekly.join(', ')}. Estimated about ${Math.round(h.perWeek * 10) / 10} a week after that.`}>
          <div className="flex h-24 items-end gap-1.5">
            {h.weekly.map((n, i) => <span key={i} className="flex-1 rounded-t-[4px] bg-lime" style={{ height: n ? `${(n / max) * 100}%` : 2 }} />)}
            <span className="mx-0.5 h-full border-l border-dashed border-muted" />
            {Array.from({ length: HORIZON_WEEKS }, (_, i) => <span key={i} className="flex-1 rounded-t-[4px] border border-dashed border-lime/60 bg-lime/20" style={{ height: `${(h.perWeek / max) * 100}%` }} />)}
          </div>
          <p className="mt-2 flex justify-between text-xs text-muted"><span>Last 4 weeks</span><span>Next {HORIZON_WEEKS} weeks</span></p>
        </div>
      </Hero>
      <SectionLabel>Weekly activity</SectionLabel>
      <Card className="mx-6 p-[18px]">
        <Row label="Strength days" value={`${days} a week`} share={days / 2}
          note="WHO advises 2 or more strength days a week, plus 150 minutes of activity such as brisk walking. FORME does not track walking." />
      </Card>
      <Counted c={result.workouts} unit="workouts" today={today} planned={h.planned !== null} days={h.windowDays} />
    </>
  );
}

function Habits({ result }: { result: Result }) {
  const h = result.habits;
  return (
    <>
      <SectionLabel>{h.windowDays === 28 ? 'Your last 4 weeks' : `Your last ${h.windowDays} days`}</SectionLabel>
      <Card as="section" className="mx-6 flex flex-col gap-4 p-[18px]">
        {h.planned ? <Row label="Workouts" value={`${h.workouts} of ${h.planned} planned`} share={h.workouts / h.planned} /> : <Row label="Workouts" value={String(h.workouts)} />}
        {h.foodDays === 0 ? <Row label="Meals" value="Not logged" />
          : h.proteinDays === null ? <Row label="Meals logged" value={`${h.foodDays} ${h.foodDays === 1 ? 'day' : 'days'}`} />
          : <Row label="Enough protein" value={`${h.proteinDays} of ${h.foodDays} logged ${h.foodDays === 1 ? 'day' : 'days'}`} share={h.proteinDays / h.foodDays} note="Today and days without food logged are not counted." />}
        {h.sleepHours === null ? <Row label="Sleep" value="Not logged" />
          : <Row label="Sleep" value={`${h.sleepHours} h average`} share={h.sleepHours / 7} note={`From ${h.sleepDays} ${h.sleepDays === 1 ? 'check-in' : 'check-ins'}. Adults need at least 7 h.`} />}
      </Card>
    </>
  );
}

function How({ goal }: { goal: FocusGoal }) {
  return (
    <details className="mx-6 mt-4 rounded-[20px] border border-hair bg-surface p-[18px] text-sm">
      <summary className="cursor-pointer font-medium">How this is worked out</summary>
      <div className="mt-3 flex flex-col gap-2 leading-relaxed text-muted">
        {goal === 'strength' ? (
          <>
            <p>FORME starts from your best logged sets in the last 4 weeks. In one large study, people gained about 30–50% in their first year and then levelled off. FORME uses the same slowing curve, with a wider and lower range.</p>
            <p>No study gives an exact formula for one person. The low end, the range for experienced lifters and the changes below are FORME's own cautious choices.</p>
            <p>Fewer workouts than you planned lower the range. A lift that has not gone up starts at no change. Low protein or short sleep lowers the high end.</p>
            <p>In a 12-week study of arm training, strength gains ranged from 0 to 250%, so your result can fall outside this range.</p>
          </>
        ) : goal === 'muscle' ? (
          <p>FORME counts the sets you completed and carries the same weekly number forward, plus or minus 10%. It does not turn sets into kilograms of muscle.</p>
        ) : (
          <p>FORME counts the workouts you completed and carries the same weekly number forward, plus or minus 10%.</p>
        )}
        <ul className="mt-1 flex flex-col gap-1.5">
          {SOURCES[goal].map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noreferrer" className="text-lime underline-offset-2 hover:underline">{s.label}</a></li>)}
        </ul>
        <p className="mt-1 text-xs">General guidance, not medical advice.</p>
      </div>
    </details>
  );
}
