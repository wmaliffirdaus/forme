// Design preview of the exercise demonstrations, built from the same
// components the app will use. Not part of the app build.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './preview.css';
import { ExerciseDemo } from '../src/demo/ExerciseDemo';
import { DEMOS } from '../src/demo/specs';
import { exerciseBySlug } from '../src/data/exercises';

const EQUIP: Record<string, string> = { dumbbells: 'Dumbbells', barbells: 'Barbell', machines: 'Machine', cables: 'Cable', bodyweight: 'Bodyweight' };

function Preview() {
  const [slug, setSlug] = useState(DEMOS[0].slug);
  const demo = DEMOS.find((d) => d.slug === slug)!;
  const ex = exerciseBySlug(slug);
  return (
    <main className="mx-auto max-w-[520px] px-5 pb-16 pt-8">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-lime">Design preview</p>
      <h1 className="mt-2 text-[28px] font-semibold leading-tight">Exercise demonstrations</h1>
      <p className="mt-2 text-sm text-muted">5 sample exercises. Once the style is approved, all 40 get one, in the exercise library and during a workout.</p>

      <div className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="Exercise">
        {DEMOS.map((d) => (
          <button key={d.slug} type="button" role="tab" aria-selected={d.slug === slug} onClick={() => setSlug(d.slug)}
            className={`min-h-10 shrink-0 rounded-full border px-4 text-sm ${d.slug === slug ? 'border-lime bg-lime text-bg' : 'border-line text-ink'}`}>
            {exerciseBySlug(d.slug).name}
          </button>
        ))}
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-xl font-semibold">{ex.name}</h2>
          <span className="text-xs text-muted">{EQUIP[ex.equipment]}{ex.beginner ? ' · Beginner friendly' : ''}</span>
        </div>
        <ExerciseDemo key={slug} demo={demo} />

        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-field border border-hair bg-surface p-3">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted">Start</p>
            <p className="mt-1 text-sm">{demo.positions.start}</p>
          </div>
          <div className="rounded-field border border-hair bg-surface p-3">
            <p className="text-[11px] uppercase tracking-[0.12em] text-lime">Finish</p>
            <p className="mt-1 text-sm">{demo.positions.finish}</p>
          </div>
        </div>

        <h3 className="mt-7 text-xs font-medium uppercase tracking-[0.14em] text-muted">How to use it</h3>
        <ol className="mt-3 divide-y divide-hair overflow-hidden rounded-card border border-hair bg-surface">
          {demo.setup.map((s, i) => (
            <li key={s.title} className="flex gap-3 p-4">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs tabular-nums text-muted">{i + 1}</span>
              <div><p className="text-sm font-medium">{s.title}</p><p className="mt-0.5 text-sm text-muted">{s.text}</p></div>
            </li>
          ))}
        </ol>

        <h3 className="mt-7 text-xs font-medium uppercase tracking-[0.14em] text-muted">Tempo</h3>
        <p className="mt-2 text-sm text-muted">
          {demo.tempo.out.label}: <span className="text-ink">{demo.tempo.out.seconds} s</span> · {demo.tempo.back.label}: <span className="text-ink">{demo.tempo.back.seconds} s</span>
        </p>

        <h3 className="mt-7 text-xs font-medium uppercase tracking-[0.14em] text-muted">Common mistakes</h3>
        <ul className="mt-3 space-y-2">
          {ex.mistakes.map((m) => (
            <li key={m} className="flex gap-3 rounded-field border border-hair bg-surface p-3 text-sm">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-alert" />{m}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-xs text-muted">Stop if you feel sharp pain. Discomfort from effort is normal; pain in a joint is not.</p>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>);
