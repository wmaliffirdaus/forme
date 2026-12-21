import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Button, Header, Notice, Spinner, Stepper } from '../components/ui';
import { ChartFrame, TrendLine, type Datum } from '../components/charts';
import { useCheckins } from '../lib/hooks';
import { saveDailyCheckin } from '../lib/wellbeing';
import { recoveryAdvice, recoveryTrend } from '../domain/analytics';
import { AdviceCard } from '../components/AdviceCard';
import { formatDayMonth, localDate, parseLocalDate } from '../lib/dates';

const SCALES = {
  energy: { label: 'Energy', low: 'Drained', high: 'Full of energy' },
  soreness: { label: 'Muscle soreness', low: 'None', high: 'Very sore' },
  mood: { label: 'Mood', low: 'Low', high: 'Great' }
} as const;
type ScaleKey = keyof typeof SCALES;

function Scale({ k, value, onChange }: { k: ScaleKey; value: number | null; onChange(v: number | null): void }) {
  const s = SCALES[k];
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-muted">{s.label}</legend>
      <div className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            aria-label={`${s.label} ${n} of 5${n === 1 ? ` (${s.low})` : n === 5 ? ` (${s.high})` : ''}`}
            onClick={() => onChange(value === n ? null : n)}
            className={`tnum h-12 rounded-[14px] border font-display text-lg font-semibold ${value === n ? 'border-lime bg-lime text-bg' : 'border-control hover:bg-raised'}`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted">
        <span>{s.low}</span>
        <span>{s.high}</span>
      </div>
    </fieldset>
  );
}

export default function Recovery() {
  const { userId } = useAuth();
  const checkins = useCheckins();
  const today = localDate();
  const current = checkins?.find((c) => c.kind === 'daily' && c.day === today) ?? null;
  const [energy, setEnergy] = useState<number | null>(null);
  const [soreness, setSoreness] = useState<number | null>(null);
  const [mood, setMood] = useState<number | null>(null);
  const [sleep, setSleep] = useState<number | null>(null); // hours
  const [water, setWater] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (current && current.id !== loadedId) {
      setLoadedId(current.id);
      setEnergy(current.energy);
      setSoreness(current.soreness);
      setMood(current.mood);
      setSleep(current.sleep_minutes != null ? current.sleep_minutes / 60 : null);
      setWater(current.water_glasses);
      setNote(current.note ?? '');
    }
  }, [current, loadedId]);

  const trend = useMemo(() => (checkins ? recoveryTrend(checkins, new Date(), 14) : []), [checkins]);
  if (!checkins || !userId) return <Spinner />;

  const advice = recoveryAdvice(current);
  const hasAny = energy != null || soreness != null || mood != null || sleep != null || water != null || note.trim() !== '';
  const toData = (key: 'energy' | 'soreness' | 'sleepHours'): Datum[] =>
    trend.map((d) => ({ label: String(parseLocalDate(d.day).getDate()), full: formatDayMonth(parseLocalDate(d.day)), value: d[key] }));
  const logged = trend.filter((d) => d.energy != null || d.soreness != null || d.sleepHours != null).length;

  async function save() {
    await saveDailyCheckin(userId!, today, {
      energy, soreness, mood,
      sleep_minutes: sleep != null ? Math.round(sleep * 60) : null,
      water_glasses: water,
      note
    });
    setSaved(true);
  }

  return (
    <div className="pb-10">
      <Header back title="Recovery" />
      <div className="flex flex-col gap-6 px-6">
        {advice && <AdviceCard advice={advice} />}

        <section aria-label="Today's check-in" className="rounded-[20px] border border-hair bg-surface p-5">
          <h2 className="text-lg font-semibold">{current ? "Today's check-in" : 'How are you feeling today?'}</h2>
          <p className="mt-1 text-sm text-muted">Answer what you like; everything is optional.</p>
          <div className="mt-5 flex flex-col gap-5">
            <Scale k="energy" value={energy} onChange={(v) => { setEnergy(v); setSaved(false); }} />
            <Scale k="soreness" value={soreness} onChange={(v) => { setSoreness(v); setSaved(false); }} />
            <Scale k="mood" value={mood} onChange={(v) => { setMood(v); setSaved(false); }} />
            <div className="grid grid-cols-2 gap-3">
              <Stepper label="Sleep" unit="h" value={sleep == null ? '' : String(sleep)}
                onMinus={() => { setSleep((s) => Math.max(0, (s ?? 7.5) - 0.5)); setSaved(false); }}
                onPlus={() => { setSleep((s) => Math.min(24, (s ?? 7) + 0.5)); setSaved(false); }}
                onChange={(v) => { const n = parseFloat(v.replace(',', '.')); setSleep(Number.isFinite(n) ? Math.min(24, Math.max(0, n)) : null); setSaved(false); }} />
              <Stepper label="Water" unit="glasses" inputMode="numeric" value={water == null ? '' : String(water)}
                onMinus={() => { setWater((w) => Math.max(0, (w ?? 1) - 1)); setSaved(false); }}
                onPlus={() => { setWater((w) => Math.min(30, (w ?? 0) + 1)); setSaved(false); }}
                onChange={(v) => { const n = parseInt(v, 10); setWater(Number.isFinite(n) ? Math.min(30, Math.max(0, n)) : null); setSaved(false); }} />
            </div>
            <div>
              <label htmlFor="checkin-note" className="mb-2 block text-sm font-medium text-muted">Note (optional)</label>
              <textarea id="checkin-note" rows={2} maxLength={1000} value={note} onChange={(e) => { setNote(e.target.value); setSaved(false); }}
                className="w-full rounded-[14px] border border-control bg-bg p-3 text-[16px] focus:border-lime focus:outline-none" />
            </div>
            <Notice>Soreness is normal after training. Sharp, joint or lasting pain is not: rest and get it checked by a professional.</Notice>
            <Button size="lg" block disabled={!hasAny || saved} onClick={save}>
              {saved ? 'Saved' : current ? 'Update check-in' : 'Save check-in'}
            </Button>
          </div>
        </section>

        <h2 className="-mb-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Last 14 days</h2>
        {logged < 2 ? (
          <p className="text-sm text-muted">Check in on a few days to see how your energy, soreness and sleep change over time.</p>
        ) : (
          <>
            <ChartFrame title="Energy"><TrendLine data={toData('energy')} format={(v) => `${v} of 5`} valueLabel="Energy (1–5)" domain={[1, 5]} height={140} /></ChartFrame>
            <ChartFrame title="Muscle soreness"><TrendLine data={toData('soreness')} format={(v) => `${v} of 5`} valueLabel="Soreness (1–5)" domain={[1, 5]} height={140} /></ChartFrame>
            <ChartFrame title="Sleep"><TrendLine data={toData('sleepHours')} format={(v) => `${v} h`} valueLabel="Sleep (hours)" height={140} /></ChartFrame>
          </>
        )}
      </div>
    </div>
  );
}
