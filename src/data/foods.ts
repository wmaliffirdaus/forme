// The built-in food list: common Malaysian dishes and everyday basics.
// Every value is for the serving shown and is copied from a named source
// (no estimated or made-up numbers). Values are rounded: kcal to 5,
// grams to 0.5.
//
//   MyFCD  Malaysian Food Composition Database, Ministry of Health Malaysia
//          (myfcd.moh.gov.my)
//   USDA   USDA FoodData Central (fdc.nal.usda.gov), SR Legacy / Foundation
import type { Nutrients } from '../domain/types';
import { FOOD_ROWS } from './foodRows';

export type FoodCategory = 'malaysian' | 'protein' | 'carbs' | 'fruitveg' | 'drinks' | 'snacks';

export interface Food extends Nutrients {
  key: string;
  name: string;
  /** Other names people search for (Malay, English). */
  aliases: string[];
  category: FoodCategory;
  /** Everyday serving, e.g. "1 plate". */
  serving: string;
  grams: number;
  source: 'MyFCD' | 'USDA';
  /** The source's own id or code for this food, so a value can be checked. */
  ref: string;
}

export const FOOD_CATEGORY_LABEL: Record<FoodCategory, string> = {
  malaysian: 'Malaysian',
  protein: 'Protein',
  carbs: 'Rice, noodles & bread',
  fruitveg: 'Fruit & veg',
  drinks: 'Drinks',
  snacks: 'Snacks'
};

export const FOODS: Food[] = FOOD_ROWS;
export const FOOD_BY_KEY = new Map(FOODS.map((f) => [f.key, f]));

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Every word of the query must appear in the name or an alias. */
export function searchFoods(query: string, category?: FoodCategory): Food[] {
  const words = norm(query).split(' ').filter(Boolean);
  return FOODS.filter((f) => {
    if (category && f.category !== category) return false;
    if (!words.length) return true;
    const hay = norm([f.name, ...f.aliases].join(' '));
    return words.every((w) => hay.includes(w));
  });
}
