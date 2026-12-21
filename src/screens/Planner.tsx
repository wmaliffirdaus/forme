import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, Empty, Notice, PageTitle, SectionLabel, Sheet, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { useActivePlan, useProfile } from '../lib/hooks';
import { addWorkoutFromTemplate, createCustomProgram, scheduleWorkout } from '../lib/plan';
import { DAY_SHORT, WEEK_ORDER, localDate } from '../lib/dates';
import { CATEGORY_TEMPLATES, programWeek } from '../domain/program';
import { estimateMinutes, useStartWorkout } from '../lib/useStartWorkout';

const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Planner() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const plan = useActivePlan();
  const navigate = useNavigate();
  const start = useStartWorkout();
  const [params, setParams] = useSearchParams();
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  if (!profile || !plan) return <Spinner />;
  const { program, workouts, exercisesByWorkout } = plan;

  if (!program)
    return (
      <>
        <PageTitle title="Workout" right={<Link to="/exercises" className="mb-1 flex h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm"><Icon name="book" size={16} /> Exercises</Link>} />
        <Empty
          icon="calendar"
          title="No plan yet"
          body="Create a plan, then add workouts and choose which days you train."
          action={<Button onClick={() => userId && createCustomProgram(userId, localDate())}>Create a plan</Button>}
        />
      </>
    );

  const today = new Date().getDay();

  async function addFromTemplate(template: string) {
    if (!program || !profile) return;
    const id = await addWorkoutFromTemplate(program, profile, template, workouts.length);
    setAdding(false);
    navigate(`/workout/${id}`);
  }

  return (
    <div>
      <PageTitle
        eyebrow={program.kind === 'comeback' ? `Gym Comeback · Week ${programWeek(program, new Date())} of ${program.total_weeks}` : program.name}
        title="Your week"
        right={<Link to="/exercises" className="mb-1 flex h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm"><Icon name="book" size={16} /> Exercises</Link>}
      />

      {params.get('welcome') && (
        <div className="px-6">
          <Notice>
            <span className="block font-semibold text-ink">Your plan is ready.</span>
            Weeks 1–2 use two sets per exercise so you can ease back in. Weights start empty: pick a weight that feels manageable in your first session.
            <button type="button" className="mt-2 block font-semibold text-lime" onClick={() => setParams({}, { replace: true })}>
              Got it
            </button>
          </Notice>
        </div>
      )}

      <ul className="mx-6 mt-2 overflow-hidden rounded-[20px] border border-hair bg-surface" aria-label="Weekly schedule">
        {WEEK_ORDER.map((d, i) => {
          const w = workouts.find((x) => x.weekday === d);
          return (
            <li key={d} className={i ? 'border-t border-hair' : ''}>
              <button type="button" onClick={() => setEditingDay(d)} className="flex h-14 w-full items-center gap-4 px-4 text-left hover:bg-raised">
                <span className={`w-10 text-sm font-semibold ${d === today ? 'text-lime' : 'text-muted'}`}>{DAY_SHORT[d]}</span>
                <span className={`flex-1 truncate ${w ? 'font-medium' : 'text-muted'}`}>{w ? w.name : 'Rest'}</span>
                <Icon name="next" size={18} className="text-muted" />
              </button>
            </li>
          );
        })}
      </ul>

      <SectionLabel
        right={
          <button type="button" onClick={() => setAdding(true)} className="flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-lime hover:bg-raised">
            <Icon name="plus" size={18} /> New
          </button>
        }
      >
        Workouts
      </SectionLabel>
      {workouts.length === 0 ? (
        <Empty icon="dumbbell" title="No workouts yet" body="Add a workout from a template, then adjust its exercises." action={<Button onClick={() => setAdding(true)}>Add a workout</Button>} />
      ) : (
        <ul className="flex flex-col gap-3 px-6 pb-8">
          {workouts.map((w) => {
            const ex = exercisesByWorkout.get(w.id) ?? [];
            return (
              <Card as="li" key={w.id} className="flex items-center gap-3 p-4">
                <Link to={`/workout/${w.id}`} className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-semibold">{w.name}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {w.weekday !== null ? DAY_SHORT[w.weekday] : 'Not scheduled'} · {ex.length} exercises{ex.length ? ` · ~${estimateMinutes(ex)} min` : ''}
                  </p>
                </Link>
                <button
                  type="button"
                  aria-label={`Start ${w.name}`}
                  disabled={!ex.length}
                  onClick={() => start(program, w, ex)}
                  className="grid h-11 w-11 place-items-center rounded-full bg-lime text-bg disabled:bg-control disabled:text-muted"
                >
                  <Icon name="play" size={18} />
                </button>
              </Card>
            );
          })}
        </ul>
      )}

      <Sheet open={editingDay !== null} onClose={() => setEditingDay(null)} title={editingDay !== null ? `Plan ${DAY_LONG[editingDay]}` : ''}>
        <div className="flex flex-col gap-2">
          {[{ id: null as string | null, name: 'Rest day' }, ...workouts.map((w) => ({ id: w.id as string | null, name: w.name }))].map((opt) => {
            const current = workouts.find((w) => w.weekday === editingDay)?.id ?? null;
            const selected = current === opt.id;
            return (
              <button
                key={opt.id ?? 'rest'}
                type="button"
                aria-pressed={selected}
                onClick={async () => {
                  if (editingDay === null) return;
                  if (opt.id === null) {
                    const w = workouts.find((x) => x.weekday === editingDay);
                    if (w) await scheduleWorkout(program, workouts, null, editingDay);
                  } else {
                    await scheduleWorkout(program, workouts, opt.id, editingDay);
                  }
                  setEditingDay(null);
                }}
                className={`flex h-14 items-center justify-between rounded-[14px] border px-4 text-left font-medium ${selected ? 'border-lime bg-raised' : 'border-hair hover:bg-raised'}`}
              >
                {opt.name}
                {selected && <Icon name="check" className="text-lime" />}
              </button>
            );
          })}
          <p className="mt-2 text-sm text-muted">Choosing a workout moves it to this day. Rest days are part of the plan.</p>
        </div>
      </Sheet>

      <Sheet open={adding} onClose={() => setAdding(false)} title="New workout">
        <p className="mb-4 text-sm text-muted">Start from a template. You can change every exercise afterwards.</p>
        <div className="grid grid-cols-2 gap-3">
          {CATEGORY_TEMPLATES.map((c) => (
            <button key={c.category} type="button" onClick={() => addFromTemplate(c.template)} className="h-14 rounded-[14px] border border-control font-semibold hover:bg-raised">
              {c.label}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
