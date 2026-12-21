import Dexie, { type EntityTable } from 'dexie';
import type {
  BodyWeight, FoodEntry, SavedMeal, WaterLog,
  JournalEntry, Profile, Program, ProgramExercise, ProgramWorkout, RecoveryCheckin, SessionSet, TableName, UserAchievement, WorkoutSession
} from '../domain/types';

/** One pending upload. Keyed by table + row id, so only the latest edit is kept. */
export interface OutboxEntry {
  key: string;
  table: TableName;
  row_id: string;
  payload: Record<string, unknown>;
  queued_at: string;
  /** Unique per edit: an upload only clears the entry if no newer edit replaced it. */
  rev: string;
  /** Set when the server rejected the row for a reason a retry cannot fix. */
  failed?: { code: string; message: string; at: string };
}

export interface MetaEntry {
  key: string;
  value: string;
}

export class FormeDB extends Dexie {
  profiles!: EntityTable<Profile, 'id'>;
  programs!: EntityTable<Program, 'id'>;
  program_workouts!: EntityTable<ProgramWorkout, 'id'>;
  program_exercises!: EntityTable<ProgramExercise, 'id'>;
  workout_sessions!: EntityTable<WorkoutSession, 'id'>;
  session_sets!: EntityTable<SessionSet, 'id'>;
  recovery_checkins!: EntityTable<RecoveryCheckin, 'id'>;
  journal_entries!: EntityTable<JournalEntry, 'id'>;
  user_achievements!: EntityTable<UserAchievement, 'id'>;
  body_weights!: EntityTable<BodyWeight, 'id'>;
  food_entries!: EntityTable<FoodEntry, 'id'>;
  water_logs!: EntityTable<WaterLog, 'id'>;
  saved_meals!: EntityTable<SavedMeal, 'id'>;
  outbox!: EntityTable<OutboxEntry, 'key'>;
  meta!: EntityTable<MetaEntry, 'key'>;

  constructor(name = 'forme') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      programs: 'id, start_date',
      program_workouts: 'id, program_id',
      program_exercises: 'id, program_workout_id',
      workout_sessions: 'id, status, started_at',
      session_sets: 'id, session_id, exercise_id',
      outbox: 'key, table, queued_at',
      meta: 'key'
    });
    // Phase 2: recovery check-ins and the training journal.
    this.version(2).stores({
      recovery_checkins: 'id, day',
      journal_entries: 'id, entry_date'
    });
    // Phase 3: achievements (the comeback assessment lives on programmes).
    this.version(3).stores({
      user_achievements: 'id, key'
    });
    // Nutrition & body metrics.
    this.version(4).stores({
      body_weights: 'id, day',
      food_entries: 'id, day',
      water_logs: 'id, day',
      saved_meals: 'id'
    });
  }
}

export const db = new FormeDB();

export const outboxKey = (table: TableName, id: string) => `${table}:${id}`;

export async function getMeta(key: string): Promise<string | undefined> {
  return (await db.meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

/** Removes every local row. Used on sign-out and when another user signs in. */
export async function clearLocalData(database: FormeDB = db): Promise<void> {
  await database.transaction('rw', database.tables, async () => {
    await Promise.all(database.tables.map((t) => t.clear()));
  });
}
