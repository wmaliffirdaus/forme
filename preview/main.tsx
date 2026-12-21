// Design preview of the exercise visuals, built from the same components
// the app will use. Not part of the app build.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './preview.css';
import { ExerciseDemo } from '../src/demo/ExerciseDemo';
import { MuscleMap } from '../src/demo/MuscleMap';
import { DEMOS } from '../src/demo/specs';
import { musclesFor } from '../src/demo/muscles';
import { EXERCISES, exerciseBySlug } from '../src/data/exercises';

const EQUIP: Record<string, string> = { dumbbells: 'Dumbbells', barbells: 'Barbell', machines: 'Machine', cables: 'Cable', bodyweight: 'Bodyweight' };
const GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs', 'glutes', 'core'] as const;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function Preview() {
  const [slug, setSlug] = useState('dumbbell-bench-press');
  const ex = exerciseBySlug(slug);
  const demo = DEMOS.find((d) => d.slug === slug);
  return (
    <main className="mx-auto max-w-[520px] px-5 pb-16 pt-8">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-lime">Design preview · v2</p>
      <h1 className="mt-2 text-[28px] font-semibold leading-tight">Muscle map and demonstrations</h1>
      <p className="mt-2 text-sm text-muted">Muscle maps for all 40 exercises. Animated demonstrations for 5 samples (marked ▶), drawn in the same line-art style.</p>

      <label className="mt-6 block text-xs uppercase tracking-[0.12em] text-muted" htmlFor="ex">Exercise</label>
      <select id="ex" value={slug} onChange={(e) => setSlug(e.target.value)}
        className="mt-2 min-h-12 w-full rounded-field border border-line bg-surface px-4 text-base text-ink">
        {GROUPS.map((g) => (
          <optgroup key={g} label={cap(g)}>
            {EXERCISES.filter((e) => e.muscle === g).map((e) => (
              <option key={e.slug} value={e.slug}>{e.name}{DEMOS.some((d) => d.slug === e.slug) ? '  ▶' : ''}</option>
            ))}
          </optgroup>
        ))}
      </select>

      <section className="mt-6">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-semibold">{ex.name}</h2>
          <span className="shrink-0 text-xs text-muted">{EQUIP[ex.equipment]}</span>
        </div>
        <div className="rounded-card border border-hair bg-surface px-4 pb-5 pt-4">
          <MuscleMap key={slug} use={musclesFor(slug)} />
        </div>

        {demo ? (
          <>
            <h3 className="mt-7 text-xs font-medium uppercase tracking-[0.14em] text-muted">How it moves</h3>
            <div className="mt-3"><ExerciseDemo key={slug} demo={demo} compact /></div>
            <h3 className="mt-7 text-xs font-medium uppercase tracking-[0.14em] text-muted">How to use it</h3>
            <ol className="mt-3 divide-y divide-hair overflow-hidden rounded-card border border-hair bg-surface">
              {demo.setup.map((s, i) => (
                <li key={s.title} className="flex gap-3 p-4">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs tabular-nums text-muted">{i + 1}</span>
                  <div><p className="text-sm font-medium">{s.title}</p><p className="mt-0.5 text-sm text-muted">{s.text}</p></div>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <>
            <h3 className="mt-7 text-xs font-medium uppercase tracking-[0.14em] text-muted">Steps</h3>
            <ol className="mt-3 divide-y divide-hair overflow-hidden rounded-card border border-hair bg-surface">
              {ex.steps.map((s, i) => (
                <li key={s} className="flex gap-3 p-4 text-sm">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs tabular-nums text-muted">{i + 1}</span>{s}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-muted">The animated demonstration for this exercise comes after approval.</p>
          </>
        )}

        <h3 className="mt-7 text-xs font-medium uppercase tracking-[0.14em] text-muted">Common mistakes</h3>
        <ul className="mt-3 space-y-2">
          {ex.mistakes.map((m) => (
            <li key={m} className="flex gap-3 rounded-field border border-hair bg-surface p-3 text-sm">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-alert" />{m}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
