import { addDays, localDate, startOfWeek } from '../lib/dates';
import { countedSets } from './history';
import { currentPhase, programWeek } from './program';
import type { Program, ProgramWorkout, RecoveryCheckin, SessionSet, WorkoutSession } from './types';

export interface WeeklyReport {
  start: Date;
  end: Date;
  workouts: number;
  planned: number;
  minutes: number;
  exercises: { exerciseId: string; sets: number }[];
  totalSets: number;
  /** Weeks with at least one workout, out of the 4 weeks ending this one. */
  activeWeeksOf4: number;
  improvements: { exerciseId: string; beforeKg: number; afterKg: number }[];
  firsts: string[];
  recovery: { days: number; energy: number | null; soreness: number | null; sleepHours: number | null };
  suggestions: string[];
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

/** A summary of one calendar week (Monday to Sunday) from the user's records. */
export function weeklyReport(
  weekStart: Date,
  data: { sessions: WorkoutSession[]; sets: SessionSet[]; checkins: RecoveryCheckin[]; workouts: ProgramWorkout[]; program: Program | null }
): WeeklyReport {
  const start = startOfWeek(weekStart);
  const end = addDays(start, 7);
  const inWeek = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= start.getTime() && t < end.getTime();
  };
  const completed = data.sessions.filter((s) => s.status === 'completed' && !s.deleted_at);
  const week = completed.filter((s) => inWeek(s.started_at));
  const weekIds = new Set(week.map((s) => s.id));
  const counted = countedSets(data.sets, data.sessions);
  const weekSets = counted.filter((x) => weekIds.has(x.session_id));
  const sessionDate = new Map(completed.map((s) => [s.id, s.started_at]));

  const perExercise = new Map<string, number>();
  for (const x of weekSets) perExercise.set(x.exercise_id, (perExercise.get(x.exercise_id) ?? 0) + 1);

  // Strength: this week's heaviest set vs the heaviest before this week.
  const improvements: WeeklyReport['improvements'] = [];
  const firsts: string[] = [];
  for (const exerciseId of perExercise.keys()) {
    const before = counted.filter((x) => x.exercise_id === exerciseId && new Date(sessionDate.get(x.session_id) ?? 0) < start);
    const now = weekSets.filter((x) => x.exercise_id === exerciseId);
    const bestNow = Math.max(...now.map((x) => Number(x.weight_kg)));
    if (!before.length) {
      firsts.push(exerciseId);
      continue;
    }
    const bestBefore = Math.max(...before.map((x) => Number(x.weight_kg)));
    if (bestNow > bestBefore) improvements.push({ exerciseId, beforeKg: bestBefore, afterKg: bestNow });
  }

  const activeWeeksOf4 = [0, 1, 2, 3].filter((n) => {
    const s = addDays(start, -7 * n).getTime();
    return completed.some((x) => {
      const t = new Date(x.started_at).getTime();
      return t >= s && t < s + 7 * 86_400_000;
    });
  }).length;

  const days = data.checkins.filter((c) => c.kind === 'daily' && !c.deleted_at && c.day >= localDate(start) && c.day < localDate(end));
  const recovery = {
    days: days.length,
    energy: avg(days.flatMap((c) => (c.energy != null ? [c.energy] : []))),
    soreness: avg(days.flatMap((c) => (c.soreness != null ? [c.soreness] : []))),
    sleepHours: avg(days.flatMap((c) => (c.sleep_minutes != null ? [c.sleep_minutes / 60] : [])))
  };

  const planned = data.workouts.filter((w) => w.weekday !== null && !w.deleted_at).length;
  const suggestions: string[] = [];
  if (week.length === 0) {
    suggestions.push('Start next week with a single session. Any workout is a win, and the first one is the hardest.');
  } else if (planned && week.length < planned) {
    suggestions.push(`You trained ${week.length} of ${planned} planned days. Keep the same plan, or move a workout to a day that suits you better.`);
  } else if (planned) {
    suggestions.push('You completed your plan. Keep the same schedule next week; the coach will suggest small weight increases when you are ready.');
  }
  if (recovery.soreness != null && recovery.soreness >= 3.5) {
    suggestions.push('Soreness was high this week. Keep weights the same next week and protect your sleep.');
  } else if (recovery.energy != null && recovery.energy <= 2.5) {
    suggestions.push('Energy was low this week. Shorter sessions with fewer sets are fine; consistency matters more than volume.');
  }
  if (recovery.sleepHours != null && recovery.sleepHours < 7) {
    suggestions.push(`You averaged ${recovery.sleepHours} hours of sleep. Aiming for 7 or more helps recovery more than anything in the gym.`);
  }
  if (recovery.days < 2) suggestions.push('Try a few 20-second recovery check-ins next week so the coach can tailor its advice.');
  if (data.program?.kind === 'comeback') {
    const next = addDays(end, 1);
    const nextWeek = programWeek(data.program, next);
    if (nextWeek <= data.program.total_weeks && programWeek(data.program, start) < data.program.total_weeks) {
      const phase = currentPhase(data.program, next);
      suggestions.push(`Next week is week ${nextWeek} of your comeback (${phase.name} phase). ${phase.effort}`);
    }
  }

  return {
    start,
    end: addDays(end, -1),
    workouts: week.length,
    planned,
    minutes: Math.round(week.reduce((t, s) => t + (s.duration_seconds ?? 0), 0) / 60),
    exercises: [...perExercise.entries()].map(([exerciseId, n]) => ({ exerciseId, sets: n })).sort((a, b) => b.sets - a.sets),
    totalSets: weekSets.length,
    activeWeeksOf4,
    improvements,
    firsts,
    recovery,
    suggestions
  };
}
