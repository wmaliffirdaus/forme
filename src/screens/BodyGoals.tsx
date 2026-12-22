// Progress › Body & goals: weight log and trend, profile details, and how targets are worked out.
import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, Empty, Header, IconButton, SectionLabel, Sheet, Spinner } from '../components/ui';
import { TrendLine, type Datum } from '../components/charts';
import { NumberField, fmt } from '../components/nutrition';
import { useProfile } from '../lib/hooks';
import { deleteWeight, logWeight, useWeights } from '../lib/nutrition';
import { addDays, formatDayMonth, localDate, parseLocalDate } from '../lib/dates';
import { formatWeight, fromDisplay, toDisplay } from '../lib/units';
import { ACTIVITY_LABEL, GOAL_LABEL, ageOn, targetsFor, weightTrend } from '../domain/nutrition';

const SOURCES = [
  { label: 'Resting energy: Mifflin-St Jeor equation (Frankenfield et al., 2005)', href: 'https://doi.org/10.1016/j.jada.2005.02.005' },
  { label: 'Protein 1.4–2.0 g per kg for people who train (ISSN position stand, 2017)', href: 'https://pubmed.ncbi.nlm.nih.gov/28642676/' },
  { label: 'Fat 20–35% of energy (Institute of Medicine, Dietary Reference Intakes, 2005)', href: 'https://doi.org/10.17226/10490' },
  { label: 'Water 2.0 L (women) and 2.5 L (men) a day from all sources (EFSA, 2010)', href: 'https://doi.org/10.2903/j.efsa.2010.1459' }
];

export default function BodyGoals() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const weights = useWeights();
  const [logging, setLogging] = useState(false);
  const [value, setValue] = useState('');
  const [range, setRange] = useState<30 | 90 | 365>(90);

  if (!userId || !profile || !weights) return <Spinner />;
  const units = profile.units;
  const today = localDate();
  const trend = weightTrend(weights);
  const from = localDate(addDays(new Date(), -range));
  const shown = trend.filter((w) => w.day >= from);
  const data: Datum[] = shown.map((w) => ({ label: formatDayMonth(parseLocalDate(w.day)), full: `${formatDayMonth(parseLocalDate(w.day))} · logged ${formatWeight(w.kg, units)}`, value: Math.round(toDisplay(w.trend, units) * 10) / 10 }));
  const latest = trend[trend.length - 1];
  const t = targetsFor(profile, latest?.kg ?? null, new Date(), false);
  const kg = fromDisplay(Number(value.replace(',', '.')), units);
  const valid = value !== '' && kg >= 20 && kg <= 400;

  async function save() {
    if (!valid) return;
    await logWeight(userId!, today, kg);
    setLogging(false);
    setValue('');
  }

  return (
    <div className="pb-10">
      <Header back="/progress" title="Body & goals" right={<Button className="mr-2 h-10 px-4 text-sm" onClick={() => setLogging(true)}>Log weight</Button>} />

      <SectionLabel>Weight</SectionLabel>
      {weights.length === 0 ? (
        <div className="mx-6"><Empty icon="chart" title="No weight logged yet" body="Weigh yourself in the morning, a few times a week. FORME shows an average, because weight changes from day to day." /></div>
      ) : (
        <Card className="mx-6 p-5">
          <div className="flex items-baseline justify-between">
            <p className="tnum font-display text-[28px] font-semibold">{formatWeight(latest!.trend, units)}</p>
            <p className="text-xs text-muted">7-entry average</p>
          </div>
          <div className="mb-3 mt-3 flex gap-1" role="group" aria-label="Chart range">
            {([30, 90, 365] as const).map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}
                className={`h-8 rounded-full px-3 text-xs ${range === r ? 'bg-raised text-ink' : 'text-muted'}`}>{r === 365 ? '1 year' : `${r} days`}</button>
            ))}
          </div>
          {data.length >= 2
            ? <TrendLine data={data} format={(v) => `${v} ${units}`} valueLabel={`Weight trend (${units})`} />
            : <p className="text-sm text-muted">Log on another day to see your trend.</p>}
          <ul className="mt-3 border-t border-hair" aria-label="Weight log">
            {[...weights].reverse().slice(0, 7).map((w) => (
              <li key={w.id} className="flex items-center justify-between border-b border-hair/60 py-1.5 text-sm last:border-0">
                <span className="text-muted">{formatDayMonth(parseLocalDate(w.day))}</span>
                <span className="flex items-center gap-1"><span className="tnum">{formatWeight(w.kg, units)}</span>
                  <IconButton icon="trash" label={`Delete weight for ${formatDayMonth(parseLocalDate(w.day))}`} onClick={() => deleteWeight(w.id)} className="text-muted" /></span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <SectionLabel right={<Link to="/nutrition/setup" className="text-sm text-lime">Edit</Link>}>Your details</SectionLabel>
      <Card className="mx-6 divide-y divide-hair px-5">
        <Row label="Goal" value={profile.nutrition_goal ? GOAL_LABEL[profile.nutrition_goal].title : 'Not set'} />
        <Row label="Height" value={profile.height_cm ? `${profile.height_cm} cm` : 'Not set'} />
        <Row label="Age" value={profile.birth_year ? `${ageOn(profile.birth_year, new Date())}` : 'Not set'} />
        <Row label="Activity" value={profile.activity ? ACTIVITY_LABEL[profile.activity].title : 'Not set'} />
        <Row label="Calorie numbers" value={profile.nutrition_caution ? 'Hidden' : 'Shown'} />
      </Card>

      <SectionLabel>Your daily targets</SectionLabel>
      <Card className="mx-6 p-5 text-sm">
        {t.mode === 'numbers' && t.kcal ? (
          <dl className="grid grid-cols-2 gap-y-3">
            <dt className="text-muted">Energy</dt><dd className="tnum text-right">{fmt(t.kcal[0])}–{fmt(t.kcal[1])} kcal</dd>
            <dt className="text-muted">Protein</dt><dd className="tnum text-right">{t.protein![0]}–{t.protein![1]} g</dd>
            <dt className="text-muted">Carbohydrates</dt><dd className="tnum text-right">{t.carbs![0]}–{t.carbs![1]} g</dd>
            <dt className="text-muted">Fat</dt><dd className="tnum text-right">{t.fat![0]}–{t.fat![1]} g</dd>
            <dt className="text-muted">Water (drinks)</dt><dd className="tnum text-right">{(t.waterMl / 1000).toFixed(1)} L, +0.5 L on training days</dd>
          </dl>
        ) : (
          <p className="text-muted">{t.reason ?? 'Plate guidance only.'} Water: {(t.waterMl / 1000).toFixed(1)} L from drinks, +0.5 L on training days.</p>
        )}
      </Card>

      <details className="mx-6 mt-3 rounded-[20px] border border-hair bg-surface p-5 text-sm">
        <summary className="cursor-pointer font-medium">How your targets are worked out</summary>
        <div className="mt-3 flex flex-col gap-2 leading-relaxed text-muted">
          <p>Resting energy comes from your weight, height, age and sex. It is multiplied by your activity level to estimate what you use in a day.</p>
          <p>Build muscle adds about 250 kcal. Lose fat gently takes away up to 400 kcal (no more than 15%), and never goes below your resting energy. Every formula is an estimate, so FORME shows ranges. Check them against your weight trend over 2–3 weeks.</p>
          <p>Protein is set per kg of body weight. Fat is 20–35% of energy, and carbohydrates fill the rest to fuel training. The water target covers drinks only, about 80% of your daily water. Food provides the rest.</p>
          <ul className="mt-1 flex flex-col gap-1.5">
            {SOURCES.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noreferrer" className="text-lime underline-offset-2 hover:underline">{s.label}</a></li>)}
          </ul>
          <p className="mt-1 text-xs">General guidance, not medical advice.</p>
        </div>
      </details>

      <Sheet open={logging} onClose={() => setLogging(false)} title="Log today's weight">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <NumberField label="Weight" unit={units} value={value} onChange={setValue} error={value && !valid ? 'Check this weight' : null} />
          <p className="text-xs text-muted">Logging again today replaces today's entry.</p>
          <Button type="submit" disabled={!valid}>Save</Button>
        </form>
      </Sheet>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
