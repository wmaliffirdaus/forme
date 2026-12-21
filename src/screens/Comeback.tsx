import { useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, Header, Notice, SectionLabel, Sheet, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { AssessmentForm, DEFAULT_ANSWERS, type AssessmentAnswers } from '../components/AssessmentForm';
import { AdviceCard } from '../components/AdviceCard';
import { useActivePlan, useCheckins, useProfile, useSessions } from '../lib/hooks';
import { saveAssessment } from '../lib/smart';
import { assessComeback, comebackPhases, currentPhase, programWeek, PROTECT_LABEL } from '../domain/program';
import { recoveryAdvice } from '../domain/analytics';
import { addDays, formatDayMonth, localDate, parseLocalDate } from '../lib/dates';

const AWAY_LABEL = { under_3_months: 'under 3 months', '3_to_12_months': '3–12 months', over_year: 'over a year', never: 'new to regular training' } as const;
const ACTIVITY_LABEL = { low: 'mostly sitting', some: 'somewhat active', active: 'active' } as const;

export default function Comeback() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const plan = useActivePlan();
  const sessions = useSessions();
  const checkins = useCheckins();
  const [editing, setEditing] = useState(false);
  const [answers, setAnswers] = useState<AssessmentAnswers>(DEFAULT_ANSWERS);
  const [swaps, setSwaps] = useState<{ from: string; to: string }[] | null>(null);
  const today = new Date();

  const perWeek = useMemo(() => {
    const program = plan?.program;
    if (!program || !sessions) return [];
    return Array.from({ length: program.total_weeks }, (_, i) => {
      const start = addDays(parseLocalDate(program.start_date), i * 7);
      const end = addDays(start, 7);
      return sessions.filter((s) => s.status === 'completed' && s.program_id === program.id && new Date(s.started_at) >= start && new Date(s.started_at) < end).length;
    });
  }, [plan, sessions]);

  if (!profile || !plan || !sessions || !checkins) return <Spinner />;
  const program = plan.program;
  if (!program || program.kind !== 'comeback') return <Navigate to="/workout" replace />;
  const week = programWeek(program, today);
  const phases = comebackPhases(program);
  const phase = currentPhase(program, today);
  const a = program.assessment ?? null;
  const advice = recoveryAdvice(checkins.find((c) => c.kind === 'daily' && c.day === localDate(today)) ?? null);

  return (
    <div className="pb-10">
      <Header back title="Gym Comeback" />
      <div className="px-6">
        <p className="text-sm text-muted">Week {week} of {program.total_weeks} · started {formatDayMonth(parseLocalDate(program.start_date))}</p>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight">{phase.name} phase</h1>
        <p className="mt-2 text-[15px] text-muted">{phase.focus}</p>

        {/* 8-week track: filled = trained that week, ring = current week. */}
        <ol className="mt-6 grid grid-cols-8 gap-1.5" aria-label="Weeks of your comeback">
          {perWeek.map((n, i) => {
            const w = i + 1;
            const p = phases.find((x) => w >= x.weeks[0] && w <= x.weeks[1])!;
            return (
              <li key={w} aria-label={`Week ${w}, ${p.name}: ${n} workout${n === 1 ? '' : 's'}${w === week ? ', current week' : ''}`} className="flex flex-col items-center gap-1.5">
                <span className={`h-10 w-full rounded-[10px] border ${w === week ? 'border-lime' : 'border-transparent'} ${n > 0 ? 'bg-lime' : w < week ? 'bg-raised' : 'bg-surface'}`} />
                <span className={`tnum text-[11px] ${w === week ? 'font-semibold text-ink' : 'text-muted'}`}>{w}</span>
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs text-muted">Filled weeks have at least one workout. Weeks off are fine; the plan simply continues.</p>
      </div>

      <SectionLabel>The three phases</SectionLabel>
      <ol className="flex flex-col gap-3 px-6">
        {phases.map((p) => (
          <Card as="li" key={p.index} className={`p-4 ${p.index === phase.index ? 'border-lime/50' : ''}`}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-semibold">{p.name}</h3>
              <span className="tnum text-xs text-muted">Week {p.weeks[0]}{p.weeks[1] > p.weeks[0] ? `–${p.weeks[1]}` : ''}</span>
            </div>
            <p className="mt-1 text-sm text-muted">{p.focus}</p>
            <p className="mt-2 text-sm"><span className="text-muted">Effort: </span>{p.effort}</p>
          </Card>
        ))}
      </ol>

      <SectionLabel>Recovery</SectionLabel>
      <div className="px-6">
        {advice ? (
          <Link to="/recovery" className="block"><AdviceCard advice={advice} /></Link>
        ) : (
          <Link to="/recovery" className="flex h-14 items-center gap-3 rounded-[14px] border border-hair bg-surface px-4 font-medium hover:bg-raised">
            <Icon name="moon" size={20} className="text-lime" />
            <span className="flex-1">Check in today so the plan can adapt</span>
            <Icon name="next" size={18} className="text-muted" />
          </Link>
        )}
        <Link to="/coach" className="mt-3 flex h-14 items-center gap-3 rounded-[14px] border border-hair bg-surface px-4 font-medium hover:bg-raised">
          <Icon name="spark" size={20} className="text-lime" />
          <span className="flex-1">This week's adjustments</span>
          <Icon name="next" size={18} className="text-muted" />
        </Link>
      </div>

      <SectionLabel>Your starting point</SectionLabel>
      <div className="px-6">
        <Card className="p-4">
          {a ? (
            <>
              <p className="text-[15px]">
                Away {AWAY_LABEL[a.away]}, {ACTIVITY_LABEL[a.activity]} day to day.
                {a.protect.length ? ` Taking care of: ${a.protect.map((x) => PROTECT_LABEL[x].toLowerCase()).join(', ')}.` : ''}
              </p>
              <p className="mt-2 text-sm text-muted">Your plan eases in with 2 sets per exercise for the first {a.ease_weeks} week{a.ease_weeks === 1 ? '' : 's'}.</p>
            </>
          ) : (
            <p className="text-[15px] text-muted">Take the 1-minute fitness check so your plan matches where you are starting from.</p>
          )}
          <Button
            variant={a ? 'secondary' : 'primary'}
            size="sm"
            className="mt-4"
            onClick={() => { setAnswers(a ? { away: a.away, activity: a.activity, protect: a.protect } : DEFAULT_ANSWERS); setSwaps(null); setEditing(true); }}
          >
            {a ? 'Update my answers' : 'Take the fitness check'}
          </Button>
        </Card>
        {swaps && (
          <div className="mt-3">
            <Notice>
              {swaps.length
                ? <>Plan updated: {swaps.map((s) => `${s.from} → ${s.to}`).join('; ')}. Weights for the new exercises start empty.</>
                : 'Saved. No exercises in your plan needed changing.'}
            </Notice>
          </div>
        )}
      </div>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Fitness check">
        <AssessmentForm value={answers} onChange={setAnswers} />
        <Button
          size="lg"
          block
          className="mt-6"
          onClick={async () => {
            const made = await saveAssessment(program, assessComeback(answers), profile.equipment);
            setSwaps(made);
            setEditing(false);
          }}
        >
          Save
        </Button>
        <p className="mt-3 text-sm text-muted">Saving can change how long the easy start lasts and swap out exercises for areas you want to protect. It never adds weight or sets beyond your plan.</p>
      </Sheet>
    </div>
  );
}
