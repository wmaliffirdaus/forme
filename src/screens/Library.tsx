import { useNavigate } from 'react-router';
import { Header } from '../components/ui';
import { ExerciseRow, MuscleChips, SearchBox, useExerciseFilter } from '../components/ExercisePicker';

export default function Library() {
  const navigate = useNavigate();
  const f = useExerciseFilter();
  return (
    <div>
      <Header back="/workout" title="Exercise library" sub={`${f.results.length} exercises`} />
      <div className="px-6">
        <SearchBox value={f.query} onChange={f.setQuery} />
        <div className="mt-3">
          <MuscleChips value={f.muscle} onChange={f.setMuscle} />
        </div>
      </div>
      <ul className="mx-6 mb-8 mt-4 overflow-hidden rounded-[20px] border border-hair bg-surface">
        {f.results.map((e, i) => (
          <li key={e.id} className={i ? 'border-t border-hair' : ''}>
            <ExerciseRow exercise={e} onClick={() => navigate(`/exercises/${e.slug}`)} />
          </li>
        ))}
        {!f.results.length && <li className="px-6 py-10 text-center text-muted">No exercises match your search.</li>}
      </ul>
    </div>
  );
}
