import { useCallback, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Card, Header, Notice, SectionLabel, Spinner } from '../components/ui';
import { EQUIPMENT_LABEL, MUSCLE_LABEL } from '../components/ExercisePicker';
import { EXERCISE_BY_SLUG } from '../data/exercises';
import { useAllSets, useProfile, useSessions } from '../lib/hooks';
import { bestSet, previousPerformance, summariseSets } from '../domain/history';
import { formatDayMonth } from '../lib/dates';
import { formatWeight } from '../lib/units';
import { ExerciseDemo } from '../demo/ExerciseDemo';
import { Demo3D } from '../demo3d/Demo3D';
import { hasWebGL } from '../lib/webgl';
import { MuscleMap } from '../demo/MuscleMap';
import { demoFor } from '../demo/specs';
import { musclesFor } from '../demo/muscles';

export default function ExerciseDetail() {
  const { slug = '' } = useParams();
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const sessions = useSessions();
  const sets = useAllSets();
  const exercise = EXERCISE_BY_SLUG.get(slug);

  const [flat, setFlat] = useState(() => !hasWebGL());
  const toFlat = useCallback(() => setFlat(true), []);

  const mine = useMemo(() => {
    if (!exercise || !sessions || !sets) return null;
    return {
      last: previousPerformance(exercise.id, sets, sessions),
      best: bestSet(exercise.id, sets, sessions)
    };
  }, [exercise, sessions, sets]);

  if (!exercise) return <Navigate to="/exercises" replace />;
  if (!profile || !mine) return <Spinner />;
  const units = profile.units;
  const demo = demoFor(exercise.slug);
  const moving = demo && !flat;
  const alternatives = exercise.alternatives.map((s) => EXERCISE_BY_SLUG.get(s)).filter((e) => !!e);

  return (
    <div className="pb-10">
      <Header back />
      <div className="px-6">
        <p className="text-sm text-muted">
          {MUSCLE_LABEL[exercise.muscle]} · {EQUIPMENT_LABEL[exercise.equipment]}
        </p>
        <h1 className="mt-1 text-[30px] font-semibold leading-tight">{exercise.name}</h1>
        {exercise.beginner && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-lime/15 px-3 py-1 font-semibold text-lime">Beginner friendly</span>
          </div>
        )}
      </div>

      {/* The 3D demonstration has its own muscles, set-up and mistakes. Without 3D they are shown below. */}
      {moving ? (
        <div className="mt-5 px-6"><Demo3D key={slug} demo={demo} exercise={exercise} onFlat={toFlat} /></div>
      ) : (
        <>
          <SectionLabel>Muscles worked</SectionLabel>
          <div className="px-6">
            <Card className="px-4 pb-5 pt-4">
              <MuscleMap use={musclesFor(exercise.slug)} />
            </Card>
          </div>

          {demo && (
            <>
              <SectionLabel>How it moves</SectionLabel>
              <div className="px-6">
                <ExerciseDemo demo={demo} compact />
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Card className="p-4">
                    <p className="text-xs uppercase tracking-[0.12em] text-muted">Start</p>
                    <p className="mt-1 text-sm">{demo.positions.start}</p>
                  </Card>
                  <Card className="p-4">
                    <p className="text-xs uppercase tracking-[0.12em] text-lime">Finish</p>
                    <p className="mt-1 text-sm">{demo.positions.finish}</p>
                  </Card>
                </div>
              </div>
            </>
          )}
        </>
      )}

      <SectionLabel>Your history</SectionLabel>
      <div className="grid grid-cols-2 gap-3 px-6">
        <Card className="p-4">
          <p className="text-xs text-muted">Last time{mine.last ? ` · ${formatDayMonth(new Date(mine.last.date))}` : ''}</p>
          <p className="tnum mt-2 font-semibold">{mine.last ? summariseSets(mine.last.sets, (kg) => formatWeight(kg, units)) : 'Not logged yet'}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Best set</p>
          <p className="tnum mt-2 font-semibold">{mine.best ? `${formatWeight(mine.best.weight_kg, units)} × ${mine.best.reps}` : 'Not logged yet'}</p>
        </Card>
      </div>

      {moving ? null : <>
      <SectionLabel>{demo ? 'How to set up and move' : 'How to do it'}</SectionLabel>
      <ol className="flex flex-col gap-3 px-6">
        {(demo ? demo.setup : exercise.steps.map((text) => ({ title: '', text }))).map((s, i) => (
          <li key={s.text} className="flex gap-4">
            <span className="tnum grid h-7 w-7 shrink-0 place-items-center rounded-full bg-raised text-sm font-semibold">{i + 1}</span>
            <span className="pt-0.5 text-[15px]">
              {s.title ? <span className="block font-semibold">{s.title}</span> : null}
              <span className={s.title ? 'text-muted' : ''}>{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      </>}

      <SectionLabel>Key cues</SectionLabel>
      <ul className="flex list-disc flex-col gap-2 px-6 pl-11 text-[15px]">
        {exercise.cues.map((c) => <li key={c}>{c}</li>)}
      </ul>

      {moving ? null : <>
      <SectionLabel>Common mistakes</SectionLabel>
      <ul className="flex list-disc flex-col gap-2 px-6 pl-11 text-[15px] text-muted">
        {exercise.mistakes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      </>}

      <div className="mt-6 px-6">
        <Notice>Stop if you feel sharp or unusual pain, and choose an alternative instead.</Notice>
      </div>

      {alternatives.length > 0 && (
        <>
          <SectionLabel>Alternatives</SectionLabel>
          <div className="nobar flex gap-2 overflow-x-auto px-6">
            {alternatives.map((a) => (
              <Link key={a.id} to={`/exercises/${a.slug}`} replace className="flex h-10 shrink-0 items-center rounded-full border border-control px-4 text-sm font-medium hover:bg-raised">
                {a.name}
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
