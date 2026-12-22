// What the (i) button shows during a workout: the demonstration with
// replay, the muscles worked, the equipment and short instructions.
// Loaded on demand, so the workout screen stays light.
import { useCallback, useState } from 'react';
import { Demo3D } from '../demo3d/Demo3D';
import { hasWebGL } from '../lib/webgl';
import { ExerciseDemo } from './ExerciseDemo';
import { MuscleMap } from './MuscleMap';
import { demoFor } from './specs';
import { musclesFor } from './muscles';
import type { Exercise } from '../domain/types';
import { EQUIPMENT_LABEL } from '../components/ExercisePicker';

export default function WorkoutInfo({ exercise }: { exercise: Exercise }) {
  const demo = demoFor(exercise.slug);
  const [flat, setFlat] = useState(() => !hasWebGL());
  const toFlat = useCallback(() => setFlat(true), []);
  const moving = demo && !flat;
  return (
    <div className="flex flex-col gap-5 text-[15px]">
      <p className="-mt-1 text-sm text-muted">Equipment: <span className="text-ink">{EQUIPMENT_LABEL[exercise.equipment]}</span></p>
      {moving ? <Demo3D demo={demo} exercise={exercise} stick="top-[68px]" onFlat={toFlat} /> : demo ? <ExerciseDemo demo={demo} compact /> : null}
      {/* The 3D demonstration has its own muscles and set-up. */}
      {moving ? null : <><div className="rounded-card border border-hair bg-bg px-3 pb-4 pt-3">
        <MuscleMap use={musclesFor(exercise.slug)} paper="#0b0b0c" size="sm" />
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold text-muted">How to do it</h3>
        <ol className="flex flex-col gap-2">
          {exercise.steps.map((s, i) => (
            <li key={s} className="flex gap-3"><span className="tnum grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs font-semibold">{i + 1}</span><span>{s}</span></li>
          ))}
        </ol>
      </div></>}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-muted">Key cues</h3>
        <ul className="flex list-disc flex-col gap-1.5 pl-5">{exercise.cues.map((c) => <li key={c}>{c}</li>)}</ul>
      </div>
    </div>
  );
}
