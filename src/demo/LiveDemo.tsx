// The looping demonstration on the live workout card. Loaded on demand,
// so the workout screen itself stays light.
import { useCallback, useState, type ReactNode } from 'react';
import type { Exercise } from '../domain/types';
import { Demo3D } from '../demo3d/Demo3D';
import { hasWebGL } from '../lib/webgl';
import { ExerciseDemo } from './ExerciseDemo';
import { demoFor } from './specs';

export default function LiveDemo({ exercise, aside }: { exercise: Exercise; aside?: ReactNode }) {
  const demo = demoFor(exercise.slug);
  const [flat, setFlat] = useState(() => !hasWebGL());
  const toFlat = useCallback(() => setFlat(true), []);
  if (!demo) return null;
  return flat
    ? <ExerciseDemo key={exercise.slug} demo={demo} mini aside={aside} />
    : <Demo3D key={exercise.slug} demo={demo} exercise={exercise} mini aside={aside} onFlat={toFlat} />;
}
