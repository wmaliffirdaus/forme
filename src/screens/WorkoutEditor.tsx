import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, Empty, Field, Header, IconButton, Sheet, Spinner, Stepper } from '../components/ui';
import { Icon } from '../components/Icon';
import { ExercisePicker, ExerciseRow } from '../components/ExercisePicker';
import { useActivePlan, useProfile } from '../lib/hooks';
import {
  addExerciseToWorkout, deleteWorkout, moveProgramExercise, removeProgramExercise, scheduleWorkout, updateProgramExercise, updateWorkout
} from '../lib/plan';
import { availableAlternatives, programWeek } from '../domain/program';
import { EXERCISE_BY_ID } from '../data/exercises';
import { DAY_SHORT, WEEK_ORDER } from '../lib/dates';
import { formatWeight, fromDisplay, stepWeight, toDisplay } from '../lib/units';
import { estimateMinutes, useStartWorkout } from '../lib/useStartWorkout';
import type { ProgramExercise, Units } from '../domain/types';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export default function WorkoutEditor() {
  const { workoutId } = useParams();
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const plan = useActivePlan();
  const navigate = useNavigate();
  const start = useStartWorkout();
  const [editing, setEditing] = useState<ProgramExercise | null>(null);
  const [swapping, setSwapping] = useState<ProgramExercise | null>(null);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [name, setName] = useState('');

  if (!profile || !plan) return <Spinner />;
  const workout = plan.workouts.find((w) => w.id === workoutId);
  if (!workout || !plan.program) return <Navigate to="/workout" replace />;
  const program = plan.program;
  const exercises = plan.exercisesByWorkout.get(workout.id) ?? [];
  const units = profile.units;

  return (
    <div className="pb-[calc(96px+env(safe-area-inset-bottom))]">
      <Header
        back="/workout"
        right={
          <IconButton
            icon="edit"
            label="Rename workout"
            onClick={() => {
              setName(workout.name);
              setRenaming(true);
            }}
          />
        }
      />
      <div className="px-6 pb-4">
        <h1 className="text-[28px] font-semibold leading-tight">{workout.name}</h1>
        <p className="mt-1 text-sm text-muted">
          {exercises.length} exercises{exercises.length ? ` · about ${estimateMinutes(exercises)} min` : ''}
        </p>
        {program.kind === 'comeback' && programWeek(program, new Date()) <= 2 && (
          <p className="mt-3 text-sm text-lime">Weeks 1–2 of your comeback: at most 2 sets per exercise.</p>
        )}
        <div className="nobar -mx-6 mt-5 flex gap-2 overflow-x-auto px-6" role="group" aria-label="Training day">
          {WEEK_ORDER.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={workout.weekday === d}
              onClick={() => scheduleWorkout(program, plan.workouts, workout.weekday === d ? null : workout.id, d)}
              className={`h-10 min-w-12 shrink-0 rounded-full border px-3 text-sm font-semibold ${workout.weekday === d ? 'border-lime bg-lime text-bg' : 'border-control text-muted hover:bg-raised'}`}
            >
              {DAY_SHORT[d]}
            </button>
          ))}
        </div>
      </div>

      {exercises.length === 0 ? (
        <Empty icon="dumbbell" title="No exercises" body="Add exercises to build this workout." />
      ) : (
        <ol className="flex flex-col gap-3 px-6">
          {exercises.map((row, i) => {
            const ex = EXERCISE_BY_ID.get(row.exercise_id);
            return (
              <Card as="li" key={row.id} className="p-4">
                <div className="flex items-start gap-3">
                  <span className="tnum mt-0.5 w-5 text-sm font-semibold text-muted">{i + 1}</span>
                  <button type="button" onClick={() => setEditing(row)} className="min-w-0 flex-1 text-left">
                    <span className="block font-semibold">{ex?.name ?? 'Unknown exercise'}</span>
                    <span className="tnum mt-0.5 block text-sm text-muted">
                      {row.sets} × {row.reps}
                      {row.weight_kg ? ` · ${formatWeight(row.weight_kg, units)}` : ''} · rest {row.rest_seconds}s
                    </span>
                  </button>
                </div>
                <div className="mt-3 flex items-center gap-1 border-t border-hair pt-2">
                  <IconButton icon="up" label="Move up" disabled={i === 0} onClick={() => moveProgramExercise(exercises, i, -1)} />
                  <IconButton icon="down" label="Move down" disabled={i === exercises.length - 1} onClick={() => moveProgramExercise(exercises, i, 1)} />
                  <IconButton icon="swap" label="Swap exercise" onClick={() => setSwapping(row)} />
                  <IconButton icon="edit" label="Edit sets and reps" onClick={() => setEditing(row)} />
                  <span className="flex-1" />
                  <IconButton icon="trash" label="Remove exercise" className="text-muted" onClick={() => removeProgramExercise(row)} />
                </div>
              </Card>
            );
          })}
        </ol>
      )}

      <div className="mt-4 flex flex-col gap-3 px-6 pb-6">
        <Button variant="secondary" icon="plus" block onClick={() => setAdding(true)}>
          Add exercise
        </Button>
        <Button variant="danger" icon="trash" block onClick={() => setConfirmDelete(true)}>
          Delete workout
        </Button>
      </div>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-hair bg-bg/95 backdrop-blur">
        <div className="mx-auto max-w-[520px] px-6 py-3">
          <Button size="lg" block icon="play" disabled={!exercises.length} onClick={() => start(program, workout, exercises)}>
            Start workout
          </Button>
        </div>
      </div>

      <EditSheet row={editing} units={units} onClose={() => setEditing(null)} />

      <Sheet open={!!swapping} onClose={() => setSwapping(null)} title="Swap exercise">
        {swapping && (
          <>
            <p className="mb-2 text-sm text-muted">Alternatives for {EXERCISE_BY_ID.get(swapping.exercise_id)?.name} that suit your equipment.</p>
            <ul className="-mx-6">
              {availableAlternatives(EXERCISE_BY_ID.get(swapping.exercise_id)!, profile.equipment).map((alt) => (
                <li key={alt.id} className="border-t border-hair">
                  <ExerciseRow
                    exercise={alt}
                    right={<Icon name="swap" size={20} className="text-lime" />}
                    onClick={async () => {
                      await updateProgramExercise(swapping, { exercise_id: alt.id, weight_kg: null });
                      setSwapping(null);
                    }}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </Sheet>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add exercise">
        <ExercisePicker
          equipment={profile.equipment}
          onPick={async (e) => {
            await addExerciseToWorkout(workout, e.id, profile.experience);
            setAdding(false);
          }}
        />
      </Sheet>

      <Sheet open={renaming} onClose={() => setRenaming(false)} title="Rename workout">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            await updateWorkout(workout, { name: name.trim().slice(0, 60) });
            setRenaming(false);
          }}
          className="flex flex-col gap-4"
        >
          <Field label="Name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button type="submit" block disabled={!name.trim()}>Save</Button>
        </form>
      </Sheet>

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this workout?">
        <p className="text-muted">{workout.name} will be removed from your plan. Workouts you already logged stay in your history.</p>
        <div className="mt-6 flex flex-col gap-3">
          <Button
            variant="danger"
            block
            onClick={async () => {
              await deleteWorkout(workout);
              navigate('/workout', { replace: true });
            }}
          >
            Delete workout
          </Button>
          <Button variant="ghost" block onClick={() => setConfirmDelete(false)}>Cancel</Button>
        </div>
      </Sheet>
    </div>
  );
}

function EditSheet({ row, units, onClose }: { row: ProgramExercise | null; units: Units; onClose(): void }) {
  const [draft, setDraft] = useState<ProgramExercise | null>(null);
  const [weightText, setWeightText] = useState('');
  if (row && draft?.id !== row.id) {
    setDraft(row);
    setWeightText(row.weight_kg ? String(toDisplay(row.weight_kg, units)) : '');
  }
  const d = draft && row ? draft : null;
  const ex = d ? EXERCISE_BY_ID.get(d.exercise_id) : null;

  return (
    <Sheet open={!!row} onClose={() => { setDraft(null); onClose(); }} title={ex?.name ?? 'Edit exercise'}>
      {d && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3">
            <Stepper label="Sets" inputMode="numeric" value={String(d.sets)}
              onMinus={() => setDraft({ ...d, sets: clamp(d.sets - 1, 1, 10) })}
              onPlus={() => setDraft({ ...d, sets: clamp(d.sets + 1, 1, 10) })}
              onChange={(v) => setDraft({ ...d, sets: clamp(parseInt(v, 10) || 1, 1, 10) })} />
            <Stepper label="Reps" inputMode="numeric" value={String(d.reps)}
              onMinus={() => setDraft({ ...d, reps: clamp(d.reps - 1, 1, 50) })}
              onPlus={() => setDraft({ ...d, reps: clamp(d.reps + 1, 1, 50) })}
              onChange={(v) => setDraft({ ...d, reps: clamp(parseInt(v, 10) || 1, 1, 50) })} />
          </div>
          <Stepper label="Target weight" unit={units} value={weightText}
            onMinus={() => { const kg = stepWeight(d.weight_kg ?? 0, -1, units); setDraft({ ...d, weight_kg: kg || null }); setWeightText(kg ? String(toDisplay(kg, units)) : ''); }}
            onPlus={() => { const kg = stepWeight(d.weight_kg ?? 0, 1, units); setDraft({ ...d, weight_kg: kg }); setWeightText(String(toDisplay(kg, units))); }}
            onChange={(v) => { setWeightText(v); const n = parseFloat(v.replace(',', '.')); setDraft({ ...d, weight_kg: Number.isFinite(n) && n > 0 ? fromDisplay(Math.min(n, 999), units) : null }); }} />
          <p className="-mt-3 text-sm text-muted">Leave empty to start from your last weight.</p>
          <Stepper label="Rest" unit="seconds" inputMode="numeric" value={String(d.rest_seconds)}
            onMinus={() => setDraft({ ...d, rest_seconds: clamp(d.rest_seconds - 15, 15, 600) })}
            onPlus={() => setDraft({ ...d, rest_seconds: clamp(d.rest_seconds + 15, 15, 600) })}
            onChange={(v) => setDraft({ ...d, rest_seconds: clamp(parseInt(v, 10) || 90, 15, 600) })} />
          <Button
            block
            size="lg"
            onClick={async () => {
              await updateProgramExercise(row!, { sets: d.sets, reps: d.reps, weight_kg: d.weight_kg, rest_seconds: d.rest_seconds });
              setDraft(null);
              onClose();
            }}
          >
            Save
          </Button>
        </div>
      )}
    </Sheet>
  );
}
