import { db } from './db';
import { nowIso } from './ids';
import { saveRows } from './repo';
import { derivedId } from './wellbeing';
import { evaluateAchievements, weeklyChallenge, type AchievementData, type AchievementStatus } from '../domain/achievements';
import type { CoachAction } from '../domain/coach';
import type { ComebackAssessment, Program, ProgramExercise, UserAchievement } from '../domain/types';
import { avoidedSlugs, chooseExercise } from '../domain/program';
import { EXERCISE_BY_ID } from '../data/exercises';

export async function loadAchievementData(): Promise<AchievementData> {
  const [sessions, sets, checkins, journal, programs, workouts] = await Promise.all([
    db.workout_sessions.toArray(), db.session_sets.toArray(), db.recovery_checkins.toArray(),
    db.journal_entries.toArray(), db.programs.toArray(), db.program_workouts.toArray()
  ]);
  const program = programs.filter((p) => !p.deleted_at && p.is_active).sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
  return {
    sessions: sessions.filter((s) => !s.deleted_at),
    sets: sets.filter((s) => !s.deleted_at),
    checkins, journal, program,
    workouts: workouts.filter((w) => !w.deleted_at && w.program_id === program?.id)
  };
}

/**
 * Saves any achievement (and this week's challenge) that the records show is
 * earned but is not stored yet. Earned badges are never removed. The row id
 * comes from (user, key), so two devices write the same row.
 */
export async function recordAchievements(userId: string, today = new Date()): Promise<AchievementStatus[]> {
  const data = await loadAchievementData();
  const statuses = [...evaluateAchievements(data), weeklyChallenge(today, data)];
  const stored = new Set((await db.user_achievements.toArray()).filter((a) => !a.deleted_at).map((a) => a.key));
  const fresh = statuses.filter((s) => s.earnedAt && !stored.has(s.key));
  if (!fresh.length) return [];
  const ts = nowIso();
  const rows: UserAchievement[] = await Promise.all(
    fresh.map(async (s) => ({
      id: await derivedId(`forme:achievement:${userId}:${s.key}`),
      user_id: userId, created_at: ts, updated_at: ts, deleted_at: null,
      key: s.key, earned_at: s.earnedAt!, meta: { title: s.title, description: s.description, category: s.category }
    }))
  );
  await saveRows('user_achievements', rows);
  return fresh;
}

// ---------------------------------------------------------------------------
// Coach
// ---------------------------------------------------------------------------

const DISMISSED = 'coach-dismissed';

export async function dismissedRecommendations(): Promise<Set<string>> {
  const raw = (await db.meta.get(DISMISSED))?.value;
  return new Set(raw ? (JSON.parse(raw) as string[]) : []);
}

export async function dismissRecommendation(id: string): Promise<void> {
  const set = await dismissedRecommendations();
  set.add(id);
  // Keep the list short; old ids no longer match anything.
  await db.meta.put({ key: DISMISSED, value: JSON.stringify([...set].slice(-200)) });
}

/** Applies a suggestion the user accepted. Only ever called from a tap. */
export async function applyCoachAction(action: CoachAction): Promise<void> {
  if (action.type === 'link') return;
  const row = await db.program_exercises.get(action.programExerciseId);
  if (!row || row.deleted_at) return;
  if (action.type === 'set_weight') await saveRows('program_exercises', [{ ...row, weight_kg: action.weightKg }]);
  if (action.type === 'set_reps') await saveRows('program_exercises', [{ ...row, reps: action.reps }]);
  if (action.type === 'swap') await saveRows('program_exercises', [{ ...row, exercise_id: action.exerciseId, weight_kg: null }]);
}

// ---------------------------------------------------------------------------
// Comeback assessment
// ---------------------------------------------------------------------------

/**
 * Saves a (re)taken assessment on the programme, and swaps out plan
 * exercises that load an area the user wants to protect. Returns the swaps
 * made so the screen can say what changed.
 */
export async function saveAssessment(program: Program, assessment: ComebackAssessment, equipment: Parameters<typeof chooseExercise>[1]): Promise<{ from: string; to: string }[]> {
  const avoid = avoidedSlugs(assessment);
  const workouts = (await db.program_workouts.where('program_id').equals(program.id).toArray()).filter((w) => !w.deleted_at);
  const swaps: { from: string; to: string }[] = [];
  const changed: ProgramExercise[] = [];
  for (const w of workouts) {
    const rows = (await db.program_exercises.where('program_workout_id').equals(w.id).toArray()).filter((e) => !e.deleted_at);
    const taken = new Set(rows.map((r) => EXERCISE_BY_ID.get(r.exercise_id)?.slug ?? ''));
    for (const r of rows) {
      const ex = EXERCISE_BY_ID.get(r.exercise_id);
      if (!ex || !avoid.has(ex.slug)) continue;
      const next = chooseExercise(ex.slug, equipment, avoid, taken);
      if (next.id === ex.id) continue;
      taken.add(next.slug);
      swaps.push({ from: ex.name, to: next.name });
      changed.push({ ...r, exercise_id: next.id, weight_kg: null });
    }
  }
  await db.transaction('rw', [db.programs, db.program_exercises, db.outbox], async () => {
    await saveRows('programs', [{ ...program, assessment }]);
    if (changed.length) await saveRows('program_exercises', changed);
  });
  return swaps;
}
