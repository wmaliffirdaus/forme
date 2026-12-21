import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Chip, Field, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { useProfile } from '../lib/hooks';
import { completeOnboarding } from '../lib/plan';
import { DAY_SHORT, WEEK_ORDER, localDate } from '../lib/dates';
import { nowIso } from '../lib/ids';
import { assessComeback, COMEBACK_MAX_DAYS } from '../domain/program';
import { AssessmentForm, DEFAULT_ANSWERS, type AssessmentAnswers } from '../components/AssessmentForm';
import type { Equipment, Experience, Profile } from '../domain/types';

const EXPERIENCE: { value: Experience; title: string; body: string }[] = [
  { value: 'new', title: 'New to the gym', body: 'I want to learn the basics with simple, safe exercises.' },
  { value: 'returning', title: 'Coming back after a break', body: 'I trained before and want to rebuild consistency.' },
  { value: 'experienced', title: 'Training regularly', body: 'I know the main lifts and want a clear structure.' }
];

const GOALS = ['Get back into a routine', 'Build strength', 'Build muscle', 'Improve general fitness', 'Lose body fat'];

const EQUIPMENT_LABEL: Record<Equipment, string> = {
  dumbbells: 'Dumbbells',
  barbells: 'Barbells',
  machines: 'Machines',
  cables: 'Cables',
  bodyweight: 'Bodyweight'
};

const STEPS = 5;

export default function Onboarding() {
  const { userId, session } = useAuth();
  const existing = useProfile(userId);
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [experience, setExperience] = useState<Experience>('returning');
  const [days, setDays] = useState<number[]>([1, 4, 6]);
  const [equipment, setEquipment] = useState<Equipment[]>(['dumbbells', 'machines', 'cables', 'bodyweight']);
  const [goal, setGoal] = useState(GOALS[0]!);
  const [answers, setAnswers] = useState<AssessmentAnswers>(DEFAULT_ANSWERS);
  const [answersTouched, setAnswersTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fromSignUp = session?.user.user_metadata?.display_name;
    if (existing?.display_name) setName(existing.display_name);
    else if (typeof fromSignUp === 'string') setName(fromSignUp);
  }, [existing, session]);

  if (existing?.onboarded && !busy) return <Navigate to="/" replace />;

  const toggleDay = (d: number) => setDays((xs) => (xs.includes(d) ? xs.filter((x) => x !== d) : [...xs, d]));
  const toggleEq = (e: Equipment) => setEquipment((xs) => (xs.includes(e) ? xs.filter((x) => x !== e) : [...xs, e]));

  const canNext = [name.trim().length > 0, days.length > 0, true, true, true][step];
  // A sensible starting answer from the experience step, until the user picks their own.
  const shownAnswers: AssessmentAnswers = answersTouched
    ? answers
    : { ...answers, away: experience === 'new' ? 'never' : experience === 'experienced' ? 'under_3_months' : answers.away };

  async function finish() {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      const ts = nowIso();
      const profile: Profile = {
        id: userId, user_id: userId, created_at: existing?.created_at ?? ts, updated_at: ts, deleted_at: null,
        display_name: name.trim().slice(0, 60), experience, goals: [goal],
        equipment: [...new Set<Equipment>([...equipment, 'bodyweight'])], training_days: [...days].sort((a, b) => a - b),
        units: existing?.units ?? 'kg', theme: 'dark', reminders: false, onboarded: true
      };
      await completeOnboarding(profile, localDate(), assessComeback(shownAnswers));
      navigate('/workout?welcome=1', { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className="pt-safe pb-safe flex min-h-dvh flex-col">
      <div className="flex items-center gap-3 px-6 pt-6">
        {step > 0 ? (
          <button type="button" aria-label="Back" onClick={() => setStep(step - 1)} className="-ml-3 grid h-11 w-11 place-items-center rounded-full hover:bg-raised">
            <Icon name="back" />
          </button>
        ) : (
          <span className="h-11" />
        )}
        <div className="flex flex-1 gap-1.5" aria-label={`Step ${step + 1} of ${STEPS}`} role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1}>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-lime' : 'bg-raised'}`} />
          ))}
        </div>
      </div>

      <div className="flex-1 px-6 pt-8">
        {step === 0 && (
          <>
            <h1 className="text-[28px] font-semibold leading-tight">Let's set up your training</h1>
            <p className="mt-2 text-muted">This shapes your first plan. You can change everything later.</p>
            <Field className="mt-8" label="What should we call you?" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            <p className="mb-3 mt-8 text-sm font-medium text-muted">Where are you starting from?</p>
            <div className="flex flex-col gap-3" role="radiogroup" aria-label="Experience">
              {EXPERIENCE.map((x) => (
                <button
                  key={x.value}
                  type="button"
                  role="radio"
                  aria-checked={experience === x.value}
                  onClick={() => setExperience(x.value)}
                  className={`rounded-[20px] border p-4 text-left transition-colors ${experience === x.value ? 'border-lime bg-raised' : 'border-hair bg-surface hover:bg-raised'}`}
                >
                  <span className="flex items-center justify-between font-semibold">
                    {x.title}
                    {experience === x.value && <Icon name="check" className="text-lime" />}
                  </span>
                  <span className="mt-1 block text-sm text-muted">{x.body}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 className="text-[28px] font-semibold leading-tight">Which days can you train?</h1>
            <p className="mt-2 text-muted">Pick the days that realistically fit your week.</p>
            <div className="mt-8 grid grid-cols-7 gap-2">
              {WEEK_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={days.includes(d)}
                  onClick={() => toggleDay(d)}
                  className={`flex h-16 flex-col items-center justify-center rounded-[14px] border text-sm font-semibold ${days.includes(d) ? 'border-lime bg-lime text-bg' : 'border-control hover:bg-raised'}`}
                >
                  {DAY_SHORT[d]}
                </button>
              ))}
            </div>
            <div className="mt-6">
              {days.length > COMEBACK_MAX_DAYS ? (
                <Notice>
                  Your comeback plan starts with {COMEBACK_MAX_DAYS} gym days a week so your body can adapt. The extra days become rest days; you can add workouts later.
                </Notice>
              ) : days.length > 0 ? (
                <Notice>
                  {days.length} {days.length === 1 ? 'day' : 'days'} a week. Rest days are part of the plan, not a missed workout.
                </Notice>
              ) : null}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="text-[28px] font-semibold leading-tight">What equipment do you have?</h1>
            <p className="mt-2 text-muted">We'll only choose exercises you can actually do.</p>
            <div className="mt-8 flex flex-wrap gap-2">
              {(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((e) => (
                <Chip key={e} selected={e === 'bodyweight' || equipment.includes(e)} disabled={e === 'bodyweight'} onClick={() => toggleEq(e)}>
                  {EQUIPMENT_LABEL[e]}
                </Chip>
              ))}
            </div>
            <p className="mt-4 text-sm text-muted">Bodyweight exercises are always included.</p>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="text-[28px] font-semibold leading-tight">Your starting point</h1>
            <p className="mt-2 text-muted">Three quick questions so the first weeks feel manageable, not punishing.</p>
            <div className="mt-6">
              <AssessmentForm value={shownAnswers} onChange={(v) => { setAnswers(v); setAnswersTouched(true); }} />
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h1 className="text-[28px] font-semibold leading-tight">What's your main goal?</h1>
            <p className="mt-2 text-muted">
              Your plan starts gently either way: the first {assessComeback(shownAnswers).ease_weeks === 1 ? 'week uses' : `${assessComeback(shownAnswers).ease_weeks} weeks use`} fewer sets.
            </p>
            <div className="mt-8 flex flex-col gap-3" role="radiogroup" aria-label="Goal">
              {GOALS.map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={goal === g}
                  onClick={() => setGoal(g)}
                  className={`flex h-14 items-center justify-between rounded-[14px] border px-4 text-left font-medium ${goal === g ? 'border-lime bg-raised' : 'border-hair bg-surface hover:bg-raised'}`}
                >
                  {g}
                  {goal === g && <Icon name="check" className="text-lime" />}
                </button>
              ))}
            </div>
            {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
          </>
        )}
      </div>

      <div className="px-6 pb-6 pt-6">
        {step < STEPS - 1 ? (
          <Button size="lg" block disabled={!canNext} onClick={() => setStep(step + 1)}>
            Continue
          </Button>
        ) : (
          <Button size="lg" block disabled={busy} onClick={finish}>
            {busy ? 'Building your plan…' : 'Build my plan'}
          </Button>
        )}
      </div>
    </div>
  );
}
