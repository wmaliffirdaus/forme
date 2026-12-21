import { useMemo, useState } from 'react';
import { EXERCISES } from '../data/exercises';
import { MUSCLES, type Equipment, type Exercise, type Muscle } from '../domain/types';
import { Icon } from './Icon';
import { Chip } from './ui';

export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', legs: 'Legs', glutes: 'Glutes', core: 'Core'
};
export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  dumbbells: 'Dumbbells', barbells: 'Barbell', machines: 'Machine', cables: 'Cable', bodyweight: 'Bodyweight'
};

/** Search + muscle filter. Used by the library tab and by "add exercise" sheets. */
export function useExerciseFilter(only?: Equipment[]) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const have = only ? new Set<Equipment>([...only, 'bodyweight']) : null;
    return EXERCISES.filter(
      (e) =>
        (!muscle || e.muscle === muscle) &&
        (!have || have.has(e.equipment)) &&
        (!q || e.name.toLowerCase().includes(q) || e.muscle.includes(q) || e.secondary.some((s) => s.includes(q)))
    );
  }, [query, muscle, only]);
  return { query, setQuery, muscle, setMuscle, results };
}

export function SearchBox({ value, onChange }: { value: string; onChange(v: string): void }) {
  return (
    <label className="flex h-12 items-center gap-3 rounded-[14px] border border-control bg-surface px-4 focus-within:border-lime">
      <Icon name="search" size={20} className="text-muted" />
      <span className="sr-only">Search exercises</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search exercises"
        className="h-full w-full bg-transparent text-[16px] placeholder:text-muted focus:outline-none"
      />
    </label>
  );
}

export function MuscleChips({ value, onChange }: { value: Muscle | null; onChange(m: Muscle | null): void }) {
  return (
    <div className="nobar -mx-6 flex gap-2 overflow-x-auto px-6 py-1">
      <Chip selected={value === null} onClick={() => onChange(null)}>All</Chip>
      {MUSCLES.map((m) => (
        <Chip key={m} selected={value === m} onClick={() => onChange(value === m ? null : m)}>
          {MUSCLE_LABEL[m]}
        </Chip>
      ))}
    </div>
  );
}

export function ExerciseRow({ exercise, onClick, right }: { exercise: Exercise; onClick?: () => void; right?: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left hover:bg-raised">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised text-xs font-semibold text-muted">
        {MUSCLE_LABEL[exercise.muscle].slice(0, 2)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{exercise.name}</span>
        <span className="block truncate text-sm text-muted">
          {MUSCLE_LABEL[exercise.muscle]} · {EQUIPMENT_LABEL[exercise.equipment]}
          {exercise.beginner ? ' · Beginner friendly' : ''}
        </span>
      </span>
      {right ?? <Icon name="next" size={18} className="text-muted" />}
    </button>
  );
}

/** The list used inside sheets to pick an exercise. */
export function ExercisePicker({ onPick, equipment }: { onPick(e: Exercise): void; equipment?: Equipment[] }) {
  const f = useExerciseFilter(equipment);
  return (
    <div>
      <SearchBox value={f.query} onChange={f.setQuery} />
      <div className="mt-3">
        <MuscleChips value={f.muscle} onChange={f.setMuscle} />
      </div>
      <ul className="-mx-6 mt-3">
        {f.results.map((e) => (
          <li key={e.id} className="border-t border-hair">
            <ExerciseRow exercise={e} onClick={() => onPick(e)} right={<Icon name="plus" size={20} className="text-lime" />} />
          </li>
        ))}
        {!f.results.length && <li className="px-6 py-8 text-center text-muted">No exercises match.</li>}
      </ul>
    </div>
  );
}
