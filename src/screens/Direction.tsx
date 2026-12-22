// Progress › Goal projection: choose a fitness direction, see it as a 3D figure, and follow it with your own logs.
// The figure is inspiration only. It never changes with the user's progress and is never compared with their body.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, Chip, Field, Header, SectionLabel, Spinner } from '../components/ui';
import { NotReady, Row } from '../components/projection';
import { Figure3D, type FigureState } from '../figure/Figure3D';
import { useActivePlan, useAllSets, useCheckins, useProfile, useSessions } from '../lib/hooks';
import { latestWeight, useFoodRange, useWeights } from '../lib/nutrition';
import { getMeta, setMeta } from '../lib/db';
import { saveRows } from '../lib/repo';
import { addDays, localDate } from '../lib/dates';
import { targetsFor } from '../domain/nutrition';
import { projectGoals, type FocusGoal } from '../domain/projection';
import {
  DIRECTIONS, OWN_MAX, directionEstimate, directionInfo, goalsFor, neutralFigure, progressRows, savedDirection,
  type DirectionKey, type Region
} from '../domain/direction';
import type { Sex } from '../domain/types';

const FIGURE_KEY = 'figure';
const TRACK: { key: FocusGoal; label: string }[] = [{ key: 'fitness', label: 'Workouts' }, { key: 'strength', label: 'Strength' }, { key: 'muscle', label: 'Sets' }];
const segment = (on: boolean) => `h-10 rounded-full text-sm font-semibold ${on ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`;

export default function Direction() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const sessions = useSessions();
  const sets = useAllSets();
  const checkins = useCheckins();
  const plan = useActivePlan();
  const weights = useWeights();
  const figure = useLiveQuery(async () => (await getMeta(FIGURE_KEY)) ?? null);
  const today = useMemo(() => new Date(), []);
  const food = useFoodRange(localDate(addDays(today, -28)), localDate(today));
  const [params, setParams] = useSearchParams();
  const [lit, setLit] = useState<Region[]>([]);
  const [own, setOwn] = useState<string | null>(null);
  const [track, setTrack] = useState<FocusGoal | null>(null);
  const [state, setState] = useState<FigureState>('loading');
  const onState = useCallback((s: FigureState) => setState(s), []);
  const chips = useRef<HTMLDivElement>(null);

  const result = useMemo(() => {
    if (!profile || !sessions || !sets || !checkins || !plan || !weights || !food) return null;
    return projectGoals({
      today, experience: profile.experience, sessions, sets, checkins, food,
      targets: targetsFor(profile, latestWeight(weights), today),
      plannedPerWeek: plan.workouts.filter((w) => w.weekday !== null).length,
      protect: plan.program?.assessment?.protect
    });
  }, [profile, sessions, sets, checkins, plan, weights, food, today]);

  const saved = savedDirection(profile?.goals);
  const key: DirectionKey = DIRECTIONS.find((d) => d.key === params.get('d'))?.key ?? saved.key;
  const loaded = !!profile && !!result && figure !== undefined;

  // Keeps the chosen chip in view without moving the page.
  useEffect(() => {
    const row = chips.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && chip) row.scrollLeft = chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.clientWidth) / 2;
  }, [key, loaded]);

  if (!profile || !result || figure === undefined) return <Spinner />;

  const info = directionInfo(key);
  const sex: Sex = figure === 'female' || figure === 'male' ? figure : profile.sex ?? 'male';
  const neutral = neutralFigure(profile, today);
  const shape = neutral || key === 'own' ? 'balanced' : key;
  const isSaved = saved.chosen && saved.key === key;
  const ownText = own ?? (saved.chosen && saved.key === 'own' ? saved.name : '');
  const focus = key === 'own' ? track ?? (isSaved ? saved.focus : 'fitness') : info.focus;
  const done = isSaved && (key !== 'own' || (ownText.trim() === saved.name && focus === saved.focus));
  const estimate = directionEstimate(focus, result, profile.units);
  const canLight = state === 'ready';

  return (
    <div className="pb-10">
      <Header back="/progress" title="Your direction" right={(
        <div role="group" aria-label="Figure" className="mr-4 grid w-[152px] shrink-0 grid-cols-2 rounded-full border border-hair bg-surface p-0.5">
          {(['female', 'male'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={sex === s} onClick={() => void setMeta(FIGURE_KEY, s)} className={segment(sex === s)}>{s === 'female' ? 'Female' : 'Male'}</button>
          ))}
        </div>
      )} />

      <Figure3D sex={sex} shape={shape} lit={lit} label={neutral ? `${sex} figure` : `${sex} figure, ${info.label}`} onState={onState} />

      <div ref={chips} role="group" aria-label="Fitness direction" className="nobar flex gap-2 overflow-x-auto px-6 pb-1 pt-4">
        {DIRECTIONS.map((d) => (
          <Chip key={d.key} className="shrink-0" selected={key === d.key} onClick={() => { setLit([]); setParams({ d: d.key }, { replace: true }); }}>{d.label}</Chip>
        ))}
      </div>

      <section className="mx-6 mt-5" aria-live="polite">
        <h2 className="text-[26px] font-semibold leading-tight">{key === 'own' && isSaved ? saved.name : info.label}</h2>
        <p className="mt-1.5 text-muted">{key === 'lean' && neutral ? 'Build or keep muscle with regular training and regular meals.' : info.body}</p>
      </section>

      {key === 'own' ? (
        <section className="mx-6 mt-5">
          <Field label="Your goal" value={ownText} maxLength={OWN_MAX} placeholder="Do my first pull-up" onChange={(e) => setOwn(e.target.value)} />
          <p className="mb-2 mt-5 text-sm font-medium text-muted" id="track">What should FORME track for it?</p>
          <div role="group" aria-labelledby="track" className="grid grid-cols-3 rounded-full border border-hair bg-surface p-1">
            {TRACK.map((t) => <button key={t.key} type="button" aria-pressed={focus === t.key} onClick={() => setTrack(t.key)} className={segment(focus === t.key)}>{t.label}</button>)}
          </div>
        </section>
      ) : (
        <>
          <SectionLabel>{canLight ? 'Suggested muscle focus. Tap to see it.' : 'Suggested muscle focus'}</SectionLabel>
          <div className="mx-6 flex flex-wrap gap-2" role={canLight ? 'group' : undefined} aria-label={canLight ? 'Show muscles on the figure' : undefined}>
            {info.regions.map((r) => (canLight ? (
              <button key={r} type="button" aria-pressed={lit.includes(r)} onClick={() => setLit((xs) => (xs.includes(r) ? xs.filter((x) => x !== r) : [...xs, r]))}
                className={`h-11 rounded-[14px] border px-4 text-sm ${lit.includes(r) ? 'border-lime text-lime' : 'border-control hover:bg-raised'}`}>{r}</button>
            ) : <span key={r} className="grid h-11 place-items-center rounded-[14px] border border-hair px-4 text-sm">{r}</span>))}
          </div>
          <SectionLabel>What it involves</SectionLabel>
          <Card className="mx-6 divide-y divide-hair px-[18px]">
            {[['Training', info.training], ['Food', neutral ? 'Regular meals with protein, carbs and vegetables' : info.food], ['Recovery', info.recovery]].map(([a, b]) => (
              <div key={a} className="py-3.5"><p className="font-semibold">{a}</p><p className="text-sm text-muted">{b}</p></div>
            ))}
          </Card>
        </>
      )}

      <div className="mx-6 mt-5" aria-live="polite">
        {done ? (
          <p className="grid h-[54px] place-items-center rounded-full border border-lime font-semibold text-lime">This is your direction</p>
        ) : (
          <Button className="w-full" disabled={key === 'own' && !ownText.trim()}
            onClick={() => void saveRows('profiles', [{ ...profile, goals: goalsFor(key, ownText, focus) }])}>{key === 'own' ? 'Save my goal' : `Choose ${info.label.toLowerCase()}`}</Button>
        )}
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Your direction decides what this page tracks. It does not change your <Link to="/workout" className="text-ink underline underline-offset-2">workouts</Link> or <Link to="/nutrition" className="text-ink underline underline-offset-2">food targets</Link>.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {neutral ? 'The figure is the same for every direction. It is a 3D illustration, not a prediction of your body.'
            : 'The figure is a 3D illustration for inspiration, not a prediction of your body. Genetics, age, health and training history shape every body differently. No direction is better than another.'}
        </p>
      </div>

      <SectionLabel>{result.habits.windowDays === 28 ? 'Your progress, last 4 weeks' : `Your progress, last ${result.habits.windowDays} days`}</SectionLabel>
      {!result.readiness.ready ? <NotReady result={result} goal="fitness" /> : (
        <Card as="section" className="mx-6 flex flex-col gap-4 p-[18px]">
          {progressRows(key, focus, result, profile.units).map((r) => <Row key={r.label} {...r} />)}
          {estimate && (
            <div className="border-t border-hair pt-4">
              <p className="flex items-center justify-between gap-3 text-sm text-muted">{estimate.label}<span className="shrink-0 rounded-full border border-control px-2.5 py-0.5 text-xs">Estimate</span></p>
              <p className="tnum mt-1 font-display text-[28px] font-semibold leading-tight tracking-tight">{estimate.value}</p>
              <p className="mt-1 text-xs text-muted">Based on your recent workouts, not a guaranteed result.{focus === 'muscle' && ' FORME does not predict muscle gain.'}</p>
            </div>
          )}
        </Card>
      )}
      <Link to={`/progress/goal/estimate?goal=${focus}`} className="mx-6 mt-3 grid h-12 place-items-center rounded-full border border-control text-sm font-semibold hover:bg-raised">See the full projection</Link>

      <details className="mx-6 mt-4 rounded-[20px] border border-hair bg-surface p-[18px] text-sm">
        <summary className="cursor-pointer font-medium">About the 3D figures</summary>
        <div className="mt-3 flex flex-col gap-2 leading-relaxed text-muted">
          <p>The figures are adults built from public-domain <a href="https://static.makehumancommunity.org/" target="_blank" rel="noreferrer" className="text-lime underline underline-offset-2">MakeHuman</a> data and drawn with <a href="https://threejs.org/" target="_blank" rel="noreferrer" className="text-lime underline underline-offset-2">three.js</a>. They show general differences in muscle and body size. They are not health advice.</p>
          <p>FORME never compares your body with a figure, and the figure does not change with your progress.</p>
        </div>
      </details>
    </div>
  );
}
