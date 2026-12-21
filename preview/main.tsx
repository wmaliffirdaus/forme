// Design preview of the exercise visuals, built from the same components
// the app will use. Not part of the app build.
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './preview.css';
import { ExerciseDemo } from '../src/demo/ExerciseDemo';
import { MuscleMap } from '../src/demo/MuscleMap';
import { DEMOS } from '../src/demo/specs';
import { musclesFor } from '../src/demo/muscles';
import { exerciseBySlug } from '../src/data/exercises';
import { Sheet } from '../src/components/ui';
import { Icon } from '../src/components/Icon';
import { EQUIPMENT_LABEL, MUSCLE_LABEL, MuscleChips, SearchBox, useExerciseFilter } from '../src/components/ExercisePicker';
import { MUSCLES } from '../src/domain/types';

const hasDemo = (slug: string) => DEMOS.some((d) => d.slug === slug);

/** Exercise chooser: a field that opens FORME's bottom sheet with search and muscle filters. */
function ExerciseSelect({ value, onChange }: { value: string; onChange(slug: string): void }) {
  const [open, setOpen] = useState(false);
  const f = useExerciseFilter();
  const ex = exerciseBySlug(value);
  const close = () => { setOpen(false); f.setQuery(''); };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="flex min-h-16 w-full items-center gap-3 rounded-field border border-control bg-surface px-4 py-3 text-left transition-colors active:bg-raised">
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] uppercase tracking-[0.12em] text-muted">Exercise</span>
          <span className="mt-0.5 block truncate text-base font-medium">{ex.name}</span>
        </span>
        <Icon name="chevronDown" size={20} className="shrink-0 text-muted" />
      </button>
      <Sheet open={open} onClose={close} title="Choose exercise">
        <div className="min-h-[70dvh]">
        <div className="sticky top-[60px] z-10 -mx-6 space-y-3 bg-surface px-6 pb-3">
          <SearchBox value={f.query} onChange={f.setQuery} />
          <MuscleChips value={f.muscle} onChange={f.setMuscle} />
        </div>
        {f.results.length === 0 ? <p className="py-10 text-center text-sm text-muted">No exercises match.</p> : null}
        {MUSCLES.map((m) => {
          const list = f.results.filter((e) => e.muscle === m);
          if (!list.length) return null;
          return (
            <section key={m} className="mt-4">
              <h3 className="px-1 pb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{MUSCLE_LABEL[m]}</h3>
              <ul className="overflow-hidden rounded-card border border-hair">
                {list.map((e) => {
                  const sel = e.slug === value;
                  return (
                    <li key={e.slug} className="border-b border-hair last:border-b-0">
                      <button type="button" aria-current={sel ? 'true' : undefined}
                        onClick={() => { onChange(e.slug); close(); }}
                        className={`flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors active:bg-raised ${sel ? 'bg-raised' : ''}`}>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[15px] ${sel ? 'font-semibold text-lime' : 'font-medium'}`}>{e.name}</span>
                          <span className="block truncate text-xs text-muted">{EQUIPMENT_LABEL[e.equipment]}{hasDemo(e.slug) ? ' · Animated demo' : ''}</span>
                        </span>
                        {sel ? <Icon name="check" size={18} className="shrink-0 text-lime" /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        </div>
      </Sheet>
    </>
  );
}

function Preview() {
  const [slug, setSlug] = useState(() => new URLSearchParams(location.search).get('ex') ?? 'dumbbell-bench-press');
  const ex = exerciseBySlug(slug);
  const demo = DEMOS.find((d) => d.slug === slug);
  return (
    <main className="mx-auto max-w-[520px] px-5 pb-16 pt-8">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-lime">Design preview · v2</p>
      <h1 className="mt-2 text-[28px] font-semibold leading-tight">Muscle map and demonstrations</h1>
      <p className="mt-2 text-sm text-muted">Muscle maps for all 40 exercises. Every exercise has an animated demonstration drawn in the same line-art style.</p>

      <div className="mt-6"><ExerciseSelect value={slug} onChange={setSlug} /></div>

      <section className="mt-6">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-semibold">{ex.name}</h2>
          <span className="shrink-0 text-xs text-muted">{EQUIPMENT_LABEL[ex.equipment]}</span>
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
