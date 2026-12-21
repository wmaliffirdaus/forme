import { Chip } from './ui';
import { PROTECT_LABEL } from '../domain/program';
import type { ComebackAssessment, ProtectArea } from '../domain/types';

export type AssessmentAnswers = Omit<ComebackAssessment, 'ease_weeks'>;

export const DEFAULT_ANSWERS: AssessmentAnswers = { away: '3_to_12_months', activity: 'some', protect: [] };

const AWAY: { value: AssessmentAnswers['away']; label: string }[] = [
  { value: 'under_3_months', label: 'Less than 3 months' },
  { value: '3_to_12_months', label: '3 to 12 months' },
  { value: 'over_year', label: 'More than a year' },
  { value: 'never', label: "I've never trained regularly" }
];
const ACTIVITY: { value: AssessmentAnswers['activity']; label: string; body: string }[] = [
  { value: 'low', label: 'Mostly sitting', body: 'Little walking or exercise in a typical week.' },
  { value: 'some', label: 'Somewhat active', body: 'Regular walking, occasional sport or exercise.' },
  { value: 'active', label: 'Active', body: 'Exercise or physical work most days.' }
];

function Option({ selected, onClick, title, body }: { selected: boolean; onClick(): void; title: string; body?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`flex min-h-13 flex-col justify-center rounded-[14px] border px-4 py-3 text-left ${selected ? 'border-lime bg-raised' : 'border-hair bg-surface hover:bg-raised'}`}
    >
      <span className="font-medium">{title}</span>
      {body && <span className="mt-0.5 text-sm text-muted">{body}</span>}
    </button>
  );
}

/** The Gym Comeback fitness check: three short questions. */
export function AssessmentForm({ value, onChange }: { value: AssessmentAnswers; onChange(v: AssessmentAnswers): void }) {
  const toggle = (a: ProtectArea) =>
    onChange({ ...value, protect: value.protect.includes(a) ? value.protect.filter((x) => x !== a) : [...value.protect, a] });
  return (
    <div className="flex flex-col gap-7">
      <div>
        <p className="mb-3 text-sm font-medium text-muted">When did you last train regularly?</p>
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="When did you last train regularly?">
          {AWAY.map((o) => <Option key={o.value} selected={value.away === o.value} onClick={() => onChange({ ...value, away: o.value })} title={o.label} />)}
        </div>
      </div>
      <div>
        <p className="mb-3 text-sm font-medium text-muted">How active are you day to day?</p>
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="How active are you day to day?">
          {ACTIVITY.map((o) => <Option key={o.value} selected={value.activity === o.value} onClick={() => onChange({ ...value, activity: o.value })} title={o.label} body={o.body} />)}
        </div>
      </div>
      <div>
        <p className="mb-3 text-sm font-medium text-muted">Any areas to take care of? (optional)</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Areas to take care of">
          {(Object.keys(PROTECT_LABEL) as ProtectArea[]).map((a) => (
            <Chip key={a} selected={value.protect.includes(a)} onClick={() => toggle(a)}>{PROTECT_LABEL[a]}</Chip>
          ))}
        </div>
        <p className="mt-3 text-sm text-muted">We'll leave out exercises that load these areas. If you have an injury or a medical condition, check with a doctor or physiotherapist before you start.</p>
      </div>
    </div>
  );
}
