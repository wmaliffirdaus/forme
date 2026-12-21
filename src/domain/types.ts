// Row shapes mirror the Supabase tables column for column (snake_case), so
// the same object is stored in IndexedDB and upserted to the server.

export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'legs' | 'glutes' | 'core';
export type Equipment = 'dumbbells' | 'barbells' | 'machines' | 'cables' | 'bodyweight';
export type Category = 'push' | 'pull' | 'legs' | 'upper' | 'lower' | 'full';
export type Experience = 'new' | 'returning' | 'experienced';
export type Units = 'kg' | 'lb';

export const MUSCLES: Muscle[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs', 'glutes', 'core'];
export const EQUIPMENT: Equipment[] = ['dumbbells', 'barbells', 'machines', 'cables', 'bodyweight'];

export interface Exercise {
  id: string;
  slug: string;
  name: string;
  muscle: Muscle;
  secondary: string[];
  equipment: Equipment;
  steps: string[];
  cues: string[];
  mistakes: string[];
  alternatives: string[];
  beginner: boolean;
  media_url: string | null;
}

/** Columns every synced, user-owned row carries. */
export interface SyncedRow {
  id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface Profile extends SyncedRow {
  display_name: string;
  experience: Experience;
  goals: string[];
  equipment: Equipment[];
  training_days: number[];
  units: Units;
  theme: 'dark' | 'system';
  reminders: boolean;
  onboarded: boolean;
}

/** Answers from the Gym Comeback assessment. */
export interface ComebackAssessment {
  away: 'never' | 'under_3_months' | '3_to_12_months' | 'over_year';
  activity: 'low' | 'some' | 'active';
  protect: ProtectArea[];
  /** Weeks at reduced volume before the full plan; set from the answers. */
  ease_weeks: number;
}
export type ProtectArea = 'shoulders' | 'knees' | 'lower_back';

export interface Program extends SyncedRow {
  name: string;
  kind: 'comeback' | 'custom';
  goal: string | null;
  days_per_week: number;
  total_weeks: number;
  start_date: string;
  is_active: boolean;
  /** Only on comeback programmes; absent on rows from older versions. */
  assessment?: ComebackAssessment | null;
}

export interface ProgramWorkout extends SyncedRow {
  program_id: string;
  name: string;
  category: Category;
  weekday: number | null;
  position: number;
}

export interface ProgramExercise extends SyncedRow {
  program_workout_id: string;
  exercise_id: string;
  position: number;
  sets: number;
  reps: number;
  weight_kg: number | null;
  rest_seconds: number;
}

export type SessionStatus = 'in_progress' | 'completed' | 'discarded';

export interface WorkoutSession extends SyncedRow {
  program_id: string | null;
  program_workout_id: string | null;
  name: string;
  status: SessionStatus;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  notes: string | null;
}

export interface SessionSet extends SyncedRow {
  session_id: string;
  exercise_id: string;
  exercise_position: number;
  set_number: number;
  weight_kg: number;
  reps: number;
  completed_at: string | null;
}

export interface RecoveryCheckin extends SyncedRow {
  day: string;
  kind: 'daily' | 'pre_workout' | 'post_workout';
  session_id: string | null;
  /** 1–5 scales; null when not answered. */
  energy: number | null;
  soreness: number | null;
  mood: number | null;
  sleep_minutes: number | null;
  water_glasses: number | null;
  note: string | null;
}

export interface JournalEntry extends SyncedRow {
  entry_date: string;
  body: string;
  energy: number | null;
  tags: string[];
  session_id: string | null;
}

export interface UserAchievement extends SyncedRow {
  key: string;
  earned_at: string;
  meta: Record<string, unknown>;
}

export type TableName =
  | 'profiles'
  | 'programs'
  | 'program_workouts'
  | 'program_exercises'
  | 'workout_sessions'
  | 'session_sets'
  | 'recovery_checkins'
  | 'journal_entries'
  | 'user_achievements';

export interface RowByTable {
  profiles: Profile;
  programs: Program;
  program_workouts: ProgramWorkout;
  program_exercises: ProgramExercise;
  workout_sessions: WorkoutSession;
  session_sets: SessionSet;
  recovery_checkins: RecoveryCheckin;
  journal_entries: JournalEntry;
  user_achievements: UserAchievement;
}

/** Parents before children, so foreign keys hold during upload. */
export const SYNC_ORDER: TableName[] = [
  'profiles',
  'programs',
  'program_workouts',
  'program_exercises',
  'workout_sessions',
  'session_sets',
  'recovery_checkins',
  'journal_entries',
  'user_achievements'
];
