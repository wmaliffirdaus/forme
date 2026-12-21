import { addDays, localDate, startOfWeek } from '../lib/dates';
import { countedSets } from './history';
import { programWeek } from './program';
import type { JournalEntry, Program, ProgramWorkout, RecoveryCheckin, SessionSet, WorkoutSession } from './types';

// Achievements reward showing up, consistency over time, records and
// self-care. None of them depends on an unbroken streak: a missed workout or
// a rest day never takes anything away.

export type AchievementCategory = 'milestone' | 'consistency' | 'record' | 'comeback' | 'wellbeing' | 'challenge';

export interface AchievementDef {
  key: string;
  category: AchievementCategory;
  title: string;
  description: string;
  target: number;
}

export interface AchievementStatus extends AchievementDef {
  current: number;
  /** When the target was first reached, from the records; null if not yet. */
  earnedAt: string | null;
}

export interface AchievementData {
  sessions: WorkoutSession[];
  sets: SessionSet[];
  checkins: RecoveryCheckin[];
  journal: JournalEntry[];
  program: Program | null;
  workouts: ProgramWorkout[];
}

const milestone = (n: number, title: string): AchievementDef => ({
  key: `workouts_${n}`, category: 'milestone', title, description: n === 1 ? 'Complete your first workout.' : `Complete ${n} workouts.`, target: n
});
const weeks = (n: number, title: string): AchievementDef => ({
  key: `weeks_${n}`, category: 'consistency', title, description: `Train in ${n} different weeks. They don't need to be in a row.`, target: n
});

export const ACHIEVEMENTS: AchievementDef[] = [
  milestone(1, 'First step'),
  milestone(5, 'Finding the rhythm'),
  milestone(10, 'Ten down'),
  milestone(25, 'Regular'),
  milestone(50, 'Committed'),
  milestone(100, 'Century'),
  weeks(2, 'Back again'),
  weeks(4, 'A month of training'),
  weeks(8, 'Two months strong'),
  weeks(12, 'Habit formed'),
  { key: 'records_1', category: 'record', title: 'New best', description: 'Beat one of your previous best sets.', target: 1 },
  { key: 'records_5', category: 'record', title: 'Getting stronger', description: 'Set 5 personal records.', target: 5 },
  { key: 'records_15', category: 'record', title: 'Record breaker', description: 'Set 15 personal records.', target: 15 },
  { key: 'comeback_started', category: 'comeback', title: 'The comeback begins', description: 'Complete a workout in your Gym Comeback plan.', target: 1 },
  { key: 'comeback_halfway', category: 'comeback', title: 'Halfway there', description: 'Train in 4 different weeks of your comeback plan.', target: 4 },
  { key: 'comeback_complete', category: 'comeback', title: 'Comeback complete', description: 'Train in 6 of the 8 weeks of your comeback plan.', target: 6 },
  { key: 'checkins_7', category: 'wellbeing', title: 'Listening to your body', description: 'Do 7 recovery check-ins.', target: 7 },
  { key: 'journal_1', category: 'wellbeing', title: 'Dear diary', description: 'Write your first journal entry.', target: 1 },
  { key: 'journal_10', category: 'wellbeing', title: 'Reflective', description: 'Write 10 journal entries.', target: 10 }
];

/** Dates at which each successive item happened, oldest first. */
function nth(dates: string[], n: number): string | null {
  return dates.length >= n ? [...dates].sort()[n - 1]! : null;
}

/** Every set that beat the previous best for its exercise (the first log of an exercise does not count). */
export function recordEvents(sessions: WorkoutSession[], sets: SessionSet[]): { set: SessionSet; date: string; previousKg: number; previousReps: number }[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const best = new Map<string, { w: number; r: number }>();
  const events: { set: SessionSet; date: string; previousKg: number; previousReps: number }[] = [];
  const ordered = countedSets(sets, sessions)
    .map((x) => ({ x, date: byId.get(x.session_id)!.started_at }))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.x.completed_at ?? '').localeCompare(b.x.completed_at ?? ''));
  for (const { x, date } of ordered) {
    const w = Number(x.weight_kg);
    if (x.reps <= 0) continue;
    const b = best.get(x.exercise_id);
    if (!b) {
      best.set(x.exercise_id, { w, r: x.reps });
    } else if (w > b.w || (w === b.w && x.reps > b.r)) {
      if (w > 0) events.push({ set: x, date, previousKg: b.w, previousReps: b.r });
      best.set(x.exercise_id, { w, r: x.reps });
    }
  }
  return events;
}

/** The first workout date of each distinct calendar week trained, oldest first. */
function weekFirsts(sessions: WorkoutSession[]): string[] {
  const firstByWeek = new Map<string, string>();
  for (const s of sessions) {
    const k = localDate(startOfWeek(new Date(s.started_at)));
    const cur = firstByWeek.get(k);
    if (!cur || s.started_at < cur) firstByWeek.set(k, s.started_at);
  }
  return [...firstByWeek.values()].sort();
}

export function evaluateAchievements(data: AchievementData): AchievementStatus[] {
  const completed = data.sessions.filter((s) => s.status === 'completed' && !s.deleted_at);
  const sessionDates = completed.map((s) => s.started_at);
  const weekDates = weekFirsts(completed);
  const records = recordEvents(data.sessions, data.sets).map((e) => e.date);
  const comeback = data.program?.kind === 'comeback' ? data.program : null;
  const comebackSessions = comeback ? completed.filter((s) => s.program_id === comeback.id) : [];
  const comebackWeeks = new Map<number, string>();
  if (comeback) {
    for (const s of comebackSessions) {
      const w = programWeek(comeback, new Date(s.started_at));
      const cur = comebackWeeks.get(w);
      if (!cur || s.started_at < cur) comebackWeeks.set(w, s.started_at);
    }
  }
  const checkinDates = data.checkins.filter((c) => c.kind === 'daily' && !c.deleted_at).map((c) => c.created_at);
  const journalDates = data.journal.filter((j) => !j.deleted_at).map((j) => j.created_at);

  const source = (key: string): string[] => {
    if (key.startsWith('workouts_')) return sessionDates;
    if (key.startsWith('weeks_')) return weekDates;
    if (key.startsWith('records_')) return records;
    if (key === 'comeback_started') return comebackSessions.map((s) => s.started_at);
    if (key.startsWith('comeback_')) return [...comebackWeeks.values()];
    if (key.startsWith('checkins_')) return checkinDates;
    if (key.startsWith('journal_')) return journalDates;
    return [];
  };

  return ACHIEVEMENTS.filter((a) => a.category !== 'comeback' || comeback).map((a) => {
    const dates = source(a.key);
    return { ...a, current: Math.min(dates.length, a.target), earnedAt: nth(dates, a.target) };
  });
}

// ---------------------------------------------------------------------------
// Weekly challenge
// ---------------------------------------------------------------------------

export interface WeeklyChallenge extends AchievementStatus {
  weekStart: string;
}

/**
 * One gentle challenge per week, rotating: complete your planned workouts,
 * check in on 3 days, or write a journal entry. The target never exceeds
 * what the user planned.
 */
export function weeklyChallenge(today: Date, data: AchievementData): WeeklyChallenge {
  const start = startOfWeek(today);
  const end = addDays(start, 7);
  const weekStart = localDate(start);
  const inWeek = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= start.getTime() && t < end.getTime();
  };
  const index = Math.floor(start.getTime() / (7 * 86_400_000)) % 3;
  const planned = data.workouts.filter((w) => w.weekday !== null && !w.deleted_at).length;
  let def: AchievementDef;
  let dates: string[];
  if (index === 0 && planned > 0) {
    const target = Math.min(planned, 3);
    def = { key: `challenge:${weekStart}:train`, category: 'challenge', title: 'Show up this week', description: `Complete ${target} workout${target === 1 ? '' : 's'} this week.`, target };
    dates = data.sessions.filter((s) => s.status === 'completed' && !s.deleted_at && inWeek(s.started_at)).map((s) => s.started_at);
  } else if (index === 2) {
    def = { key: `challenge:${weekStart}:journal`, category: 'challenge', title: 'Reflect on your week', description: 'Write a journal entry this week.', target: 1 };
    dates = data.journal.filter((j) => !j.deleted_at && j.entry_date >= weekStart && j.entry_date < localDate(end)).map((j) => j.created_at);
  } else {
    def = { key: `challenge:${weekStart}:checkin`, category: 'challenge', title: 'Check in with yourself', description: 'Do a recovery check-in on 3 days this week.', target: 3 };
    dates = data.checkins.filter((c) => c.kind === 'daily' && !c.deleted_at && c.day >= weekStart && c.day < localDate(end)).map((c) => c.created_at);
  }
  return { ...def, weekStart, current: Math.min(dates.length, def.target), earnedAt: nth(dates, def.target) };
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

export interface TimelineEvent {
  id: string;
  date: string;
  kind: 'start' | 'first' | 'achievement' | 'record' | 'challenge';
  title: string;
  detail?: string;
  link?: string;
}

/** The user's journey, newest first. Everything comes from their records. */
export function buildTimeline(data: AchievementData, earnedChallenges: { key: string; earned_at: string; meta: Record<string, unknown> }[], exerciseName: (id: string) => string, formatKg: (kg: number) => string): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const completed = data.sessions.filter((s) => s.status === 'completed' && !s.deleted_at).sort((a, b) => a.started_at.localeCompare(b.started_at));
  if (data.program) {
    events.push({
      id: `start:${data.program.id}`, date: data.program.created_at, kind: 'start',
      title: data.program.kind === 'comeback' ? 'Started the Gym Comeback' : `Started ${data.program.name}`,
      detail: `${data.program.days_per_week} days a week`
    });
  }
  const first = completed[0];
  if (first) events.push({ id: `first:${first.id}`, date: first.started_at, kind: 'first', title: 'First workout', detail: first.name, link: `/progress/session/${first.id}` });
  for (const a of evaluateAchievements(data)) {
    if (!a.earnedAt || a.key === 'workouts_1') continue;
    events.push({ id: `ach:${a.key}`, date: a.earnedAt, kind: 'achievement', title: a.title, detail: a.description });
  }
  for (const e of recordEvents(data.sessions, data.sets)) {
    events.push({
      id: `pr:${e.set.id}`, date: e.date, kind: 'record',
      title: `Personal record: ${exerciseName(e.set.exercise_id)}`,
      detail: `${formatKg(Number(e.set.weight_kg))} × ${e.set.reps} (was ${formatKg(e.previousKg)} × ${e.previousReps})`,
      link: `/progress/session/${e.set.session_id}`
    });
  }
  for (const c of earnedChallenges) {
    events.push({ id: `ch:${c.key}`, date: c.earned_at, kind: 'challenge', title: `Weekly challenge: ${String(c.meta.title ?? 'completed')}`, detail: String(c.meta.description ?? '') });
  }
  return events.sort((a, b) => b.date.localeCompare(a.date));
}
