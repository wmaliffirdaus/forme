import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Card, SectionLabel, Spinner } from '../components/ui';
import { Icon } from '../components/Icon';
import { useActivePlan, useAllSets, useCheckins, useInProgressSession, useProfile, useSessions } from '../lib/hooks';
import { recoveryAdvice } from '../domain/analytics';
import { AdviceCard } from '../components/AdviceCard';
import { addDays, DAY_LETTER, DAY_SHORT, formatLongDate, formatMinutes, greeting, localDate, startOfWeek, WEEK_ORDER } from '../lib/dates';
import { countedSets, sessionsThisWeek } from '../domain/history';
import { programWeek, setsForWeek } from '../domain/program';
import { estimateMinutes, useStartWorkout } from '../lib/useStartWorkout';
import { SyncBadge } from './SyncBadge';
import { EXERCISE_BY_ID } from '../data/exercises';
import { useCoach } from '../lib/useCoach';
import { recordAchievements } from '../lib/smart';
import { RecommendationCard } from '../components/RecommendationCard';

export function Home() {
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const plan = useActivePlan();
  const sessions = useSessions();
  const sets = useAllSets();
  const live = useInProgressSession();
  const checkins = useCheckins();
  const start = useStartWorkout();
  const coach = useCoach();
  // Badges are saved quietly when earned; this never removes any.
  useEffect(() => {
    if (userId && sessions) void recordAchievements(userId).catch(() => undefined);
  }, [userId, sessions?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = new Date();
  const today = now.getDay();

  const week = useMemo(() => {
    if (!sessions || !sets) return null;
    const done = sessionsThisWeek(sessions, now);
    const doneIds = new Set(done.map((s) => s.id));
    const weekSets = countedSets(sets, sessions).filter((s) => doneIds.has(s.session_id));
    const doneDays = new Set(done.map((s) => localDate(new Date(s.started_at))));
    return {
      count: done.length,
      sets: weekSets.length,
      seconds: done.reduce((t, s) => t + (s.duration_seconds ?? 0), 0),
      doneDays
    };
  }, [sessions, sets]);

  if (!profile || !plan || !week || live === undefined || !checkins) return <Spinner />;

  const { program, workouts, exercisesByWorkout } = plan;
  const todayCheckin = checkins.find((c) => c.kind === 'daily' && c.day === localDate(now)) ?? null;
  const advice = recoveryAdvice(todayCheckin);
  const todays = workouts.find((w) => w.weekday === today) ?? null;
  const todaysExercises = todays ? exercisesByWorkout.get(todays.id) ?? [] : [];
  const doneToday = week.doneDays.has(localDate(now));
  const planned = workouts.filter((w) => w.weekday !== null).length;
  const monday = startOfWeek(now);
  const nextWorkout = (() => {
    for (let i = 1; i <= 7; i++) {
      const d = (today + i) % 7;
      const w = workouts.find((x) => x.weekday === d);
      if (w) return { workout: w, day: d, inDays: i };
    }
    return null;
  })();

  return (
    <div>
      <div className="pt-safe flex items-start justify-between px-6 pb-2 pt-6">
        <div>
          <p className="text-sm text-muted">{formatLongDate(now)}</p>
          <h1 className="mt-1 text-[28px] font-semibold leading-tight">
            {greeting(now)}, {profile.display_name || 'there'}
          </h1>
        </div>
        <SyncBadge />
      </div>

      {/* Week strip */}
      <div className="mt-4 grid grid-cols-7 gap-1.5 px-6" aria-label="This week">
        {WEEK_ORDER.map((d, i) => {
          const date = addDays(monday, i);
          const isToday = d === today;
          const done = week.doneDays.has(localDate(date));
          const hasWorkout = workouts.some((w) => w.weekday === d);
          return (
            <div
              key={d}
              aria-label={`${DAY_SHORT[d]} ${date.getDate()}${done ? ', trained' : hasWorkout ? ', workout planned' : ', rest day'}`}
              className={`flex h-[68px] flex-col items-center justify-center gap-1 rounded-[14px] border ${isToday ? 'border-lime' : 'border-transparent'} ${done ? 'bg-lime text-bg' : 'bg-surface'}`}
            >
              <span className={`text-[11px] font-medium ${done ? 'text-bg/70' : 'text-muted'}`}>{DAY_LETTER[d]}</span>
              <span className="tnum font-display text-[17px] font-semibold">{date.getDate()}</span>
              <span className={`h-1 w-1 rounded-full ${done ? 'bg-bg' : hasWorkout ? 'bg-lime' : 'bg-transparent'}`} />
            </div>
          );
        })}
      </div>

      {program?.kind === 'comeback' && (
        <Link to="/comeback" className="mx-6 mt-4 flex items-center gap-3 rounded-[14px] border border-hair bg-surface px-4 py-3 text-sm">
          <span className="h-2 w-2 rounded-full bg-lime" />
          <span className="flex-1">
            Gym Comeback · Week {programWeek(program, now)} of {program.total_weeks}
          </span>
          <Icon name="next" size={18} className="text-muted" />
        </Link>
      )}

      <SectionLabel>Today</SectionLabel>
      <div className="px-6">
        {live ? (
          <Card className="p-5">
            <p className="text-sm text-lime">Workout in progress</p>
            <h2 className="mt-1 text-[22px] font-semibold">{live.name}</h2>
            <p className="mt-1 text-sm text-muted">Your sets are saved. Pick up where you left off.</p>
            <Link to={`/live/${live.id}`} className="mt-5 flex h-12 items-center justify-center gap-2 rounded-full bg-lime font-semibold text-bg">
              <Icon name="play" size={18} /> Resume workout
            </Link>
          </Card>
        ) : todays && !doneToday ? (
          <Card className="p-5">
            <p className="text-sm text-muted">{DAY_SHORT[today]} · {todaysExercises.length} exercises · about {estimateMinutes(todaysExercises)} min</p>
            <h2 className="mt-1 text-[24px] font-semibold">{todays.name}</h2>
            <ul className="mt-4 flex flex-col gap-2 text-[15px]">
              {todaysExercises.slice(0, 4).map((e) => (
                <ExerciseLine key={e.id} exerciseId={e.exercise_id} detail={`${setsForWeek(e.sets, program, programWeek(program!, now))} × ${e.reps}`} />
              ))}
              {todaysExercises.length > 4 && <li className="text-sm text-muted">+ {todaysExercises.length - 4} more</li>}
            </ul>
            <div className="mt-5 flex gap-3">
              <Button className="flex-1" icon="play" onClick={() => start(program, todays, todaysExercises)} disabled={!todaysExercises.length}>
                Start workout
              </Button>
              <Link to={`/workout/${todays.id}`} aria-label="Edit workout" className="grid h-12 w-12 place-items-center rounded-full border border-control hover:bg-raised">
                <Icon name="edit" size={20} />
              </Link>
            </div>
          </Card>
        ) : (
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-raised text-lime">
                <Icon name={doneToday ? 'check' : 'moon'} size={20} />
              </span>
              <div>
                <h2 className="text-[20px] font-semibold">{doneToday ? 'Done for today' : 'Rest day'}</h2>
                <p className="text-sm text-muted">{doneToday ? 'Nice work. Recovery starts now.' : 'Recovery is part of training.'}</p>
              </div>
            </div>
            {nextWorkout && (
              <p className="mt-4 text-sm text-muted">
                Next: <span className="text-ink">{nextWorkout.workout.name}</span> {nextWorkout.inDays === 1 ? 'tomorrow' : `on ${DAY_SHORT[nextWorkout.day]}`}
              </p>
            )}
            {!doneToday && workouts.length > 0 && (
              <Link to="/workout" className="mt-4 inline-flex h-10 items-center rounded-full border border-control px-4 text-sm font-semibold hover:bg-raised">
                Train anyway
              </Link>
            )}
            {workouts.length === 0 && (
              <Link to="/workout" className="mt-4 inline-flex h-10 items-center rounded-full bg-lime px-4 text-sm font-semibold text-bg">
                Plan your week
              </Link>
            )}
          </Card>
        )}
      </div>

      <SectionLabel right={<Link to="/recovery" className="text-sm font-semibold text-lime">{todayCheckin ? 'Edit' : ''}</Link>}>Recovery</SectionLabel>
      <div className="px-6">
        {advice ? (
          <Link to="/recovery" className="block">
            <AdviceCard advice={advice} />
          </Link>
        ) : (
          <Link to="/recovery" className="flex items-center gap-3 rounded-[20px] border border-hair bg-surface p-4 hover:bg-raised">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-raised text-lime"><Icon name="moon" size={20} /></span>
            <span className="flex-1">
              <span className="block font-semibold">How are you feeling today?</span>
              <span className="block text-sm text-muted">A 20-second check-in: energy, soreness, sleep.</span>
            </span>
            <Icon name="next" size={18} className="text-muted" />
          </Link>
        )}
      </div>

      {coach && coach.length > 0 && (
        <>
          <SectionLabel right={<Link to="/coach" className="text-sm font-semibold text-lime">{coach.length > 1 ? `All ${coach.length}` : 'Coach'}</Link>}>Smart Coach</SectionLabel>
          <div className="px-6">
            <RecommendationCard rec={coach[0]!} compact />
          </div>
        </>
      )}

      <SectionLabel>This week</SectionLabel>
      <div className="grid grid-cols-3 gap-3 px-6">
        <Stat value={`${week.count}${planned ? `/${planned}` : ''}`} label="Workouts" />
        <Stat value={String(week.sets)} label="Sets" />
        <Stat value={week.seconds ? formatMinutes(week.seconds) : '0 min'} label="Time" />
      </div>
      {week.count === 0 && <p className="px-6 pt-3 text-sm text-muted">Your numbers appear here after your first workout this week.</p>}

      <SectionLabel>Quick actions</SectionLabel>
      <div className="grid grid-cols-2 gap-3 px-6 pb-8">
        <QuickLink to="/workout" icon="calendar" label="Plan my week" />
        <QuickLink to="/exercises" icon="book" label="Exercise library" />
        <QuickLink to="/achievements" icon="medal" label="Achievements" />
        <button
          type="button"
          onClick={() => start(program, null, [], 'Quick workout')}
          className="flex h-[76px] flex-col items-start justify-between rounded-[20px] border border-hair bg-surface p-4 text-left text-sm font-semibold hover:bg-raised"
        >
          <Icon name="plus" size={20} className="text-lime" />
          Quick workout
        </button>
      </div>
    </div>
  );
}


function ExerciseLine({ exerciseId, detail }: { exerciseId: string; detail: string }) {
  const e = EXERCISE_BY_ID.get(exerciseId);
  return (
    <li className="flex items-center justify-between gap-3">
      <span className="truncate">{e?.name ?? 'Exercise'}</span>
      <span className="tnum shrink-0 text-sm text-muted">{detail}</span>
    </li>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Card className="px-4 py-4">
      <p className="tnum font-display text-[22px] font-semibold leading-none">{value}</p>
      <p className="mt-2 text-xs text-muted">{label}</p>
    </Card>
  );
}

function QuickLink({ to, icon, label }: { to: string; icon: 'calendar' | 'book' | 'clock' | 'medal'; label: string }) {
  return (
    <Link to={to} className="flex h-[76px] flex-col justify-between rounded-[20px] border border-hair bg-surface p-4 text-sm font-semibold hover:bg-raised">
      <Icon name={icon} size={20} className="text-lime" />
      {label}
    </Link>
  );
}
