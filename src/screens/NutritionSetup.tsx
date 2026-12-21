// Four short steps that personalise nutrition targets. Every step can be skipped.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Header, Spinner } from '../components/ui';
import { NumberField } from '../components/nutrition';
import { useProfile } from '../lib/hooks';
import { latestWeight, logWeight, useWeights } from '../lib/nutrition';
import { saveRows } from '../lib/repo';
import { localDate } from '../lib/dates';
import { fromDisplay, toDisplay } from '../lib/units';
import { ACTIVITY_LABEL, GOAL_LABEL } from '../domain/nutrition';
import type { Activity, BodyWeight, NutritionGoal, Profile, Sex } from '../domain/types';

const GOALS: NutritionGoal[] = ['build', 'maintain', 'lose', 'energy'];
const ACTIVITIES: Activity[] = ['low', 'moderate', 'high'];

function Option({ selected, title, body, onClick }: { selected: boolean; title: string; body?: string; onClick(): void }) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onClick}
      className={`w-full rounded-[18px] border p-4 text-left ${selected ? 'border-lime bg-lime/10' : 'border-hair bg-surface'}`}>
      <span className="block text-[15px] font-medium">{title}</span>
      {body && <span className="mt-0.5 block text-sm text-muted">{body}</span>}
    </button>
  );
}

export default function NutritionSetup() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const weights = useWeights();
  if (!userId || !profile || !weights) return <Spinner />;
  return <SetupFlow userId={userId} profile={profile} weights={weights} />;
}

function SetupFlow({ userId, profile, weights }: { userId: string; profile: Profile; weights: BodyWeight[] }) {
  const navigate = useNavigate();
  const units = profile.units;
  const startKg = latestWeight(weights);
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<NutritionGoal | null>(profile.nutrition_goal ?? null);
  const [height, setHeight] = useState(profile.height_cm ? String(profile.height_cm) : '');
  const [weight, setWeight] = useState(startKg ? String(Math.round(toDisplay(startKg, units) * 10) / 10) : '');
  const [year, setYear] = useState(profile.birth_year ? String(profile.birth_year) : '');
  const [sex, setSex] = useState<Sex | null>(profile.sex ?? null);
  const [activity, setActivity] = useState<Activity | null>(profile.activity ?? null);
  const [caution, setCaution] = useState(!!profile.nutrition_caution);

  const thisYear = new Date().getFullYear();
  const n = (v: string) => Number(v.replace(',', '.'));
  const h = n(height), w = n(weight), y = n(year);
  const hOk = !height || (h >= 100 && h <= 250);
  const wKg = weight ? fromDisplay(w, units) : null;
  const wOk = !weight || (wKg !== null && wKg >= 20 && wKg <= 400);
  const yOk = !year || (Number.isInteger(y) && y >= thisYear - 100 && y <= thisYear - 10);

  async function finish() {
    await saveRows('profiles', [{
      ...profile, nutrition_goal: goal ?? 'energy', height_cm: height && hOk ? h : profile.height_cm ?? null,
      birth_year: year && yOk ? y : profile.birth_year ?? null, sex: sex ?? profile.sex ?? null,
      activity: activity ?? profile.activity ?? null, nutrition_caution: caution
    }]);
    if (wKg !== null && wOk && Math.abs(wKg - (startKg ?? 0)) > 0.05) await logWeight(userId, localDate(), wKg);
    navigate('/nutrition', { replace: true });
  }

  const steps = [
    {
      title: 'What would you like food to help with?',
      body: (
        <div role="radiogroup" aria-label="Goal" className="flex flex-col gap-2">
          {GOALS.map((g) => <Option key={g} selected={goal === g} title={GOAL_LABEL[g].title} body={GOAL_LABEL[g].body} onClick={() => setGoal(g)} />)}
        </div>
      ),
      ok: true
    },
    {
      title: 'About your body',
      body: (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">Used only to work out your ranges. It stays in your account and you can change or delete it any time.</p>
          <NumberField label="Height" unit="cm" value={height} onChange={setHeight} error={hOk ? null : 'Enter 100–250 cm'} />
          <NumberField label="Weight" unit={units} value={weight} onChange={setWeight} error={wOk ? null : 'Check this weight'} step="0.1" />
          <NumberField label="Year of birth" value={year} onChange={setYear} error={yOk ? null : `Enter a year between ${thisYear - 100} and ${thisYear - 10}`} />
          <div>
            <p className="mb-2 text-sm font-medium">Body used for the energy formula</p>
            <div role="radiogroup" aria-label="Sex" className="grid grid-cols-2 gap-2">
              <Option selected={sex === 'female'} title="Female" onClick={() => setSex('female')} />
              <Option selected={sex === 'male'} title="Male" onClick={() => setSex('male')} />
            </div>
          </div>
        </div>
      ),
      ok: hOk && wOk && yOk
    },
    {
      title: 'How active is your day?',
      body: (
        <div role="radiogroup" aria-label="Activity" className="flex flex-col gap-2">
          {ACTIVITIES.map((a) => <Option key={a} selected={activity === a} title={ACTIVITY_LABEL[a].title} body={ACTIVITY_LABEL[a].body} onClick={() => setActivity(a)} />)}
        </div>
      ),
      ok: true
    },
    {
      title: 'One last thing',
      body: (
        <div className="flex flex-col gap-4">
          <label className="flex gap-3 rounded-[18px] border border-hair bg-surface p-4">
            <input type="checkbox" checked={caution} onChange={(e) => setCaution(e.target.checked)} className="mt-1 size-5 shrink-0 accent-lime" />
            <span className="text-sm leading-snug">
              <span className="block font-medium">Hide calorie numbers for me</span>
              <span className="text-muted">Choose this if you are pregnant or breastfeeding, have a medical condition that affects eating, or if counting food has felt stressful. FORME will show plate balance instead.</span>
            </span>
          </label>
          <p className="text-xs leading-relaxed text-muted">FORME gives general guidance, not medical advice. For a health condition, speak to a doctor or dietitian.</p>
        </div>
      ),
      ok: true
    }
  ];
  const s = steps[step]!;
  const last = step === steps.length - 1;

  return (
    <div className="flex min-h-dvh flex-col pb-8">
      <Header back={step === 0 ? '/nutrition' : undefined} title="Set your goal" sub={`Step ${step + 1} of ${steps.length}`} />
      {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="mx-6 -mt-1 mb-2 self-start text-sm text-muted">← Back</button>}
      <div className="mx-6 flex-1">
        <h2 className="mb-4 font-display text-[22px] font-semibold leading-tight">{s.title}</h2>
        {s.body}
      </div>
      <div className="mx-6 mt-6 flex flex-col gap-2">
        <Button disabled={!s.ok} onClick={() => (last ? finish() : setStep(step + 1))}>{last ? 'Show my targets' : 'Continue'}</Button>
        {!last && <button type="button" onClick={() => setStep(step + 1)} className="h-11 text-sm text-muted">Skip this step</button>}
      </div>
    </div>
  );
}
