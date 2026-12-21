// Reading and writing the nutrition tables on this device (they sync like
// every other table). Screens use these hooks and actions only.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { newId, nowIso } from './ids';
import { saveRows, softDelete } from './repo';
import { derivedId } from './wellbeing';
import { addNutrients, scaleNutrients, ZERO } from '../domain/nutrition';
import type { BodyWeight, FoodEntry, Meal, MealItem, Nutrients, SavedMeal, ScanDetail, WaterLog } from '../domain/types';

const alive = <T extends { deleted_at: string | null }>(r: T) => !r.deleted_at;

function stamp(userId: string) {
  const ts = nowIso();
  return { user_id: userId, created_at: ts, updated_at: ts, deleted_at: null };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
function clean(n: Nutrients): Nutrients {
  return { kcal: Math.round(n.kcal), protein_g: r1(n.protein_g), carbs_g: r1(n.carbs_g), fat_g: r1(n.fat_g) };
}

// ---------------------------------------------------------------- reads

export function useFoodDay(day: string): FoodEntry[] | undefined {
  return useLiveQuery(async () => (await db.food_entries.where('day').equals(day).toArray()).filter(alive).sort((a, b) => a.created_at.localeCompare(b.created_at)), [day]);
}

export function useFoodRange(from: string, to: string): FoodEntry[] | undefined {
  return useLiveQuery(async () => (await db.food_entries.where('day').between(from, to, true, true).toArray()).filter(alive), [from, to]);
}

export function useWaterDay(day: string): WaterLog[] | undefined {
  return useLiveQuery(async () => (await db.water_logs.where('day').equals(day).toArray()).filter(alive).sort((a, b) => a.created_at.localeCompare(b.created_at)), [day]);
}

export function useWaterRange(from: string, to: string): WaterLog[] | undefined {
  return useLiveQuery(async () => (await db.water_logs.where('day').between(from, to, true, true).toArray()).filter(alive), [from, to]);
}

export function useWeights(): BodyWeight[] | undefined {
  return useLiveQuery(async () => (await db.body_weights.toArray()).filter(alive).sort((a, b) => a.day.localeCompare(b.day)));
}

export function useSavedMeals(): SavedMeal[] | undefined {
  return useLiveQuery(async () => (await db.saved_meals.toArray()).filter(alive)
    .sort((a, b) => (b.last_used_at ?? b.created_at).localeCompare(a.last_used_at ?? a.created_at)));
}

/** Recently eaten foods, newest first, one per name (for "Recent"). */
export function useRecentFoods(limit = 20): FoodEntry[] | undefined {
  return useLiveQuery(async () => {
    const all = (await db.food_entries.orderBy('day').reverse().limit(300).toArray()).filter((e) => alive(e) && !e.planned);
    all.sort((a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at));
    const seen = new Set<string>();
    const out: FoodEntry[] = [];
    for (const e of all) {
      const k = `${e.name}|${e.amount}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(e);
      if (out.length >= limit) break;
    }
    return out;
  });
}

export function latestWeight(weights: BodyWeight[] | undefined): number | null {
  return weights?.length ? weights[weights.length - 1]!.kg : null;
}

// ---------------------------------------------------------------- writes

export interface NewFood extends Nutrients {
  name: string;
  amount: string;
  servings?: number;
  source: FoodEntry['source'];
  food_key?: string | null;
  detail?: ScanDetail | null;
}

/** Logs a food. Nutrients are for ONE serving; the row stores the total. */
export async function logFood(userId: string, day: string, meal: Meal, f: NewFood, planned = false): Promise<FoodEntry> {
  const servings = f.servings ?? 1;
  const row: FoodEntry = {
    id: newId(), ...stamp(userId), day, meal, name: f.name.slice(0, 120), amount: f.amount.slice(0, 80), servings,
    ...clean(scaleNutrients(f, servings)), source: f.source, food_key: f.food_key ?? null, planned, detail: f.detail ?? null
  };
  const [saved] = await saveRows('food_entries', [row]);
  return saved!;
}

export async function deleteFood(id: string): Promise<void> {
  await softDelete('food_entries', [id]);
}

/** A planned meal was eaten: it moves into the log for that day. */
export async function markEaten(entry: FoodEntry): Promise<void> {
  await saveRows('food_entries', [{ ...entry, planned: false }]);
}

export async function addWater(userId: string, day: string, ml: number): Promise<void> {
  await saveRows('water_logs', [{ id: newId(), ...stamp(userId), day, ml }]);
}

/** Undo the most recent drink of the day. */
export async function undoWater(logs: WaterLog[]): Promise<void> {
  const last = [...logs].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (last) await softDelete('water_logs', [last.id]);
}

/** One weight per day: the id comes from (user, day), so a second save replaces the first. */
export async function logWeight(userId: string, day: string, kg: number): Promise<void> {
  const id = await derivedId(`forme:body-weight:${userId}:${day}`);
  const existing = await db.body_weights.get(id);
  const base = existing ?? { id, ...stamp(userId), day };
  await saveRows('body_weights', [{ ...base, deleted_at: null, kg: Math.round(kg * 100) / 100 }]);
}

export async function deleteWeight(id: string): Promise<void> {
  await softDelete('body_weights', [id]);
}

export function totalOfItems(items: MealItem[]): Nutrients {
  return clean(items.reduce((t, i) => addNutrients(t, i), ZERO));
}

export async function saveMeal(userId: string, name: string, meal: Meal | null, items: MealItem[]): Promise<SavedMeal> {
  const row: SavedMeal = {
    id: newId(), ...stamp(userId), name: name.slice(0, 80), meal,
    items: items.map((i) => ({ name: i.name.slice(0, 120), amount: i.amount.slice(0, 80), ...clean(i) })),
    ...totalOfItems(items), last_used_at: nowIso()
  };
  const [saved] = await saveRows('saved_meals', [row]);
  return saved!;
}

export async function deleteSavedMeal(id: string): Promise<void> {
  await softDelete('saved_meals', [id]);
}

/** Logs a saved meal at a portion multiplier (½×, 1×, 1½×, 2×), without any scan. */
export async function logSavedMeal(userId: string, day: string, meal: Meal, m: SavedMeal, times: number, planned = false): Promise<void> {
  await logFood(userId, day, meal, {
    name: m.name, amount: times === 1 ? 'usual portion' : `${times}× usual portion`, servings: times,
    kcal: m.kcal, protein_g: m.protein_g, carbs_g: m.carbs_g, fat_g: m.fat_g, source: 'meal', food_key: `meal:${m.id}`
  }, planned);
  if (!planned) await saveRows('saved_meals', [{ ...m, last_used_at: nowIso() }]);
}
