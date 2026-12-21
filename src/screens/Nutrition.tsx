// Nutrition tab: today's energy, macros, water and meals.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Card, IconButton, PageTitle, SectionLabel, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { AddFoodSheet, MEAL_LABEL, PlateGuide, RangeBar, Ring, fmt, mealForNow } from '../components/nutrition';
import { useProfile, useSessions } from '../lib/hooks';
import { addWater, deleteFood, latestWeight, markEaten, undoWater, useFoodDay, useWaterDay, useWeights } from '../lib/nutrition';
import { balanceOf, targetsFor, totalsOf, waterOf } from '../domain/nutrition';
import { addDays, formatLongDate, localDate, parseLocalDate } from '../lib/dates';
import { MEALS, type FoodEntry, type Meal } from '../domain/types';

export default function Nutrition() {
  const { userId } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const today = localDate();
  const day = params.get('day') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('day')!) ? params.get('day')! : today;
  const profile = useProfile(userId);
  const weights = useWeights();
  const sessions = useSessions();
  const food = useFoodDay(day);
  const water = useWaterDay(day);
  const [adding, setAdding] = useState<Meal | null>(null);

  const trainingDay = useMemo(() => !!sessions?.some((s) => s.status !== 'discarded' && localDate(new Date(s.started_at)) === day), [sessions, day]);
  if (!userId || profile === undefined || !weights || !food || !water || !sessions) return <Spinner />;

  const t = targetsFor(profile, latestWeight(weights), parseLocalDate(day), trainingDay);
  const totals = totalsOf(food);
  const drank = waterOf(water);
  const isToday = day === today;
  const setDay = (d: string) => setParams(d === today ? {} : { day: d }, { replace: true });
  const notSetUp = !profile?.nutrition_goal;
  const balance = balanceOf(totals);

  return (
    <div className="pb-8">
      <PageTitle
        eyebrow={isToday ? formatLongDate(parseLocalDate(day)) : 'Looking back'}
        title="Nutrition"
        right={<Link to={`/nutrition/scan?meal=${mealForNow()}${isToday ? '' : `&day=${day}`}`} className="mb-1 flex h-11 items-center gap-2 rounded-full bg-lime px-4 text-sm font-semibold text-bg"><Icon name="camera" size={18} /> Scan</Link>}
      />

      <div className="mx-6 -mt-2 mb-4 flex items-center justify-between rounded-full border border-hair bg-surface px-1">
        <IconButton icon="back" label="Previous day" onClick={() => setDay(localDate(addDays(parseLocalDate(day), -1)))} />
        <span className="text-sm font-medium">{isToday ? 'Today' : formatLongDate(parseLocalDate(day))}{trainingDay ? ' · training day' : ''}</span>
        <IconButton icon="next" label="Next day" disabled={isToday} onClick={() => setDay(localDate(addDays(parseLocalDate(day), 1)))} />
      </div>

      {notSetUp && (
        <Link to="/nutrition/setup" className="mx-6 mb-3 flex items-center gap-3 rounded-[20px] border border-lime/40 bg-surface p-4">
          <Icon name="spark" className="shrink-0 text-lime" />
          <span className="min-w-0 flex-1 text-sm"><span className="block font-medium">Set your goal (1 minute)</span><span className="text-muted">Get energy, protein and water ranges that fit you.</span></span>
          <Icon name="next" size={18} className="text-muted" />
        </Link>
      )}

      <Card className="mx-6 p-5">
        {t.mode === 'numbers' && t.kcal ? (
          <>
            <div className="flex items-center gap-5">
              <div className="relative grid place-items-center">
                <Ring value={totals.kcal} target={(t.kcal[0] + t.kcal[1]) / 2} />
                <div className="absolute text-center">
                  <p className="tnum font-display text-[26px] font-semibold leading-none">{fmt(totals.kcal)}</p>
                  <p className="mt-1 text-[11px] text-muted">kcal eaten</p>
                </div>
              </div>
              <div className="min-w-0 text-sm">
                <p className="text-muted">Today's energy</p>
                <p className="tnum mt-0.5 text-[17px] font-semibold">{fmt(t.kcal[0])}–{fmt(t.kcal[1])} kcal</p>
                <p className="mt-2 leading-snug text-muted">{energyLine(totals.kcal, t.kcal)}</p>
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-4 border-t border-hair pt-4">
              <RangeBar label="Protein" value={totals.protein_g} range={t.protein!} unit="g" hint={totals.protein_g < t.protein![0] ? 'Aim for 20–40 g at each meal to support recovery.' : undefined} />
              <RangeBar label="Carbohydrates" value={totals.carbs_g} range={t.carbs!} unit="g" />
              <RangeBar label="Fat" value={totals.fat_g} range={t.fat!} unit="g" />
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">Today's plate</p>
            <p className="mt-1 text-[17px] font-semibold">{food.some((e) => !e.planned) ? balance.label : 'Build balanced meals'}</p>
            <p className="mt-1 text-sm text-muted">{food.some((e) => !e.planned) ? balance.tip : 'Aim for this at most meals:'}</p>
            <div className="mt-4"><PlateGuide /></div>
            {t.reason && <p className="mt-4 border-t border-hair pt-3 text-xs text-muted">{t.reason}</p>}
          </>
        )}
      </Card>

      <Card className="mx-6 mt-3 p-5" as="section" aria-label="Water">
        <div className="flex items-baseline justify-between">
          <p className="flex items-center gap-2 text-sm font-medium"><Icon name="drop" size={18} className="text-lime" /> Water</p>
          <p className="tnum text-sm text-muted"><span className="text-ink">{(drank / 1000).toFixed(2).replace(/0$/, '')}</span> / {(t.waterMl / 1000).toFixed(1)} L</p>
        </div>
        <div className="mt-3 grid grid-cols-10 gap-1.5" aria-hidden>
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className={`h-9 rounded-[8px] ${drank >= ((i + 1) / 10) * t.waterMl - 1 ? 'bg-lime' : 'border border-control'}`} />
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => addWater(userId, day, 250)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-raised text-sm active:bg-control"><Icon name="plus" size={16} /> 250 ml</button>
          <button type="button" onClick={() => addWater(userId, day, 500)} className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-raised text-sm active:bg-control"><Icon name="plus" size={16} /> 500 ml</button>
          <button type="button" aria-label="Undo last drink" disabled={!water.length} onClick={() => undoWater(water)} className="grid size-11 place-items-center rounded-full bg-raised text-muted disabled:opacity-40"><Icon name="minus" size={16} /></button>
        </div>
        {trainingDay && <p className="mt-2 text-xs text-muted">+0.5 L added because you trained today.</p>}
      </Card>

      <SectionLabel right={<Link to="/nutrition/plan" className="text-sm text-lime">Meal plan</Link>}>Meals</SectionLabel>
      <ul className="mx-6 overflow-hidden rounded-[20px] border border-hair bg-surface" aria-label="Meals">
        {MEALS.map((m, i) => {
          const eaten = food.filter((e) => e.meal === m && !e.planned);
          const plannedHere = food.filter((e) => e.meal === m && e.planned);
          const sum = totalsOf(eaten);
          return (
            <li key={m} className={i ? 'border-t border-hair' : ''}>
              <div className="flex items-center gap-3 px-4 pt-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{MEAL_LABEL[m]}</p>
                  <p className="tnum text-xs text-muted">{eaten.length ? `${fmt(sum.kcal)} kcal · ${fmt(sum.protein_g)} g protein` : 'Nothing logged yet'}</p>
                </div>
                <button type="button" aria-label={`Add to ${MEAL_LABEL[m].toLowerCase()}`} onClick={() => setAdding(m)}
                  className={`grid size-10 shrink-0 place-items-center rounded-full ${eaten.length ? 'bg-raised' : 'bg-lime text-bg'}`}><Icon name="plus" size={18} /></button>
              </div>
              <ul className="px-4 pb-3 pt-1">
                {eaten.map((e) => <EntryRow key={e.id} e={e} />)}
                {plannedHere.map((e) => <EntryRow key={e.id} e={e} planned />)}
              </ul>
            </li>
          );
        })}
      </ul>

      {trainingDay && t.mode === 'numbers' && (
        <>
          <SectionLabel>For your recovery</SectionLabel>
          <div className="mx-6 flex gap-3 rounded-[20px] border border-lime/30 bg-surface p-4">
            <Icon name="leaf" className="mt-0.5 shrink-0 text-lime" />
            <p className="text-sm leading-snug">You trained today. A meal with <span className="font-medium">protein and carbs</span> in the next few hours, such as rice with fish or chicken and vegetables, helps your muscles refuel.</p>
          </div>
        </>
      )}

      <div className="mx-6 mt-8 grid grid-cols-2 gap-3">
        <Link to="/nutrition/week" className="flex items-center gap-3 rounded-[20px] border border-hair bg-surface p-4"><Icon name="report" className="text-lime" /><span className="text-sm font-medium">Weekly report</span></Link>
        <Link to="/progress/body" className="flex items-center gap-3 rounded-[20px] border border-hair bg-surface p-4"><Icon name="chart" className="text-lime" /><span className="text-sm font-medium">Body & goals</span></Link>
      </div>

      {adding && <AddFoodSheet open onClose={() => setAdding(null)} userId={userId} day={day} meal={adding}
        onScan={() => navigate(`/nutrition/scan?meal=${adding}${isToday ? '' : `&day=${day}`}`)} />}
    </div>
  );
}

function energyLine(eaten: number, [lo, hi]: [number, number]): string {
  if (eaten < 50) return 'Nothing logged yet. Breakfast is a good start.';
  if (eaten < lo) return `About ${fmt(Math.round((lo - eaten) / 50) * 50)} kcal still to eat to reach your range.`;
  if (eaten <= hi) return 'You are in your range. Well fuelled.';
  return 'Above your range today. That is fine now and then, especially after hard training.';
}

function EntryRow({ e, planned = false }: { e: FoodEntry; planned?: boolean }) {
  return (
    <li className="flex items-center gap-2 border-t border-hair/60 py-2 first:border-0">
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[15px] ${planned ? 'text-muted' : ''}`}>{planned ? 'Planned: ' : ''}{e.name}{e.source === 'scan' ? ' ·  AI estimate' : ''}</p>
        <p className="tnum truncate text-xs text-muted">{e.amount ? `${e.amount} · ` : ''}{fmt(e.kcal)} kcal · {fmt(e.protein_g)} P · {fmt(e.carbs_g)} C · {fmt(e.fat_g)} F</p>
      </div>
      {planned
        ? <button type="button" onClick={() => markEaten(e)} className="h-9 shrink-0 rounded-full border border-line px-3 text-xs">Eaten</button>
        : <IconButton icon="trash" label={`Remove ${e.name}`} onClick={() => deleteFood(e.id)} className="-mr-2 text-muted" />}
    </li>
  );
}
