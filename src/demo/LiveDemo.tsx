// The looping demonstration on the live workout card. Loaded on demand,
// so the workout screen itself stays light.
import type { ReactNode } from 'react';
import { ExerciseDemo } from './ExerciseDemo';
import { demoFor } from './specs';

export default function LiveDemo({ slug, aside }: { slug: string; aside?: ReactNode }) {
  const demo = demoFor(slug);
  return demo ? <ExerciseDemo key={slug} demo={demo} mini aside={aside} /> : null;
}
