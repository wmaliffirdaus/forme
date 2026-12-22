// Client side of the AI food scanner: shrink the photo on the device, send it
// to the scan-food function, and turn the answer into loggable items.
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Confidence, MealItem, Nutrients, ScanDetail } from '../domain/types';

export interface Est { low: number; mid: number; high: number }
export interface ScanItem {
  name: string; ingredients: string[]; portion: string; grams: number; confidence: Confidence;
  kcal: Est; protein_g: Est; carbs_g: Est; fat_g: Est;
}
export interface ScanResult {
  recognised: boolean; confidence: Confidence; meal_name: string; items: ScanItem[];
  balance: string; suggestion: string; guesses: string[]; note: string;
}
export type ScanResponse = { ok: true; result: ScanResult; remaining: number } | { ok: false; message: string };

const MAX_SIDE = 1280;

/** Resizes to at most 1280 px on the long side and re-encodes as JPEG (also strips location data). */
export async function preparePhoto(file: Blob): Promise<{ data: string; preview: string }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encode failed'))), 'image/jpeg', 0.82));
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  return { data, preview: URL.createObjectURL(blob) };
}

export async function scanPhoto(data: string, hint: string): Promise<ScanResponse> {
  if (!supabase) return { ok: false, message: 'The app is not connected to a server.' };
  if (!navigator.onLine) return { ok: false, message: "You're offline. Scanning needs internet. You can still use Quick add, Recent or My meals." };
  const { data: body, error } = await supabase.functions.invoke('scan-food', { body: { image: data, mediaType: 'image/jpeg', hint } });
  if (!error && body?.result) return { ok: true, result: body.result as ScanResult, remaining: Number(body.remaining ?? 0) };
  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response | undefined;
    if (res?.status === 404) return { ok: false, message: 'The scanner is not set up on the server yet. Add the food yourself for now.' };
    const msg = await res?.clone().json().then((j: { error?: unknown }) => (typeof j.error === 'string' ? j.error : null)).catch(() => null);
    if (msg) return { ok: false, message: msg };
  }
  return { ok: false, message: "Couldn't analyse the photo. Try again, or add the food yourself." };
}

const pick = (i: ScanItem, k: keyof Est): Nutrients => ({ kcal: i.kcal[k], protein_g: i.protein_g[k], carbs_g: i.carbs_g[k], fat_g: i.fat_g[k] });

/** Items as logged: the middle estimate, times the person's portion choice. */
export function itemsToMeal(items: ScanItem[]): MealItem[] {
  return items.map((i) => ({ name: i.name, amount: i.portion, ...pick(i, 'mid') }));
}

export function scanDetail(r: ScanResult, items: ScanItem[]): ScanDetail {
  return { confidence: r.confidence, items: items.map((i) => ({ name: i.name, amount: i.portion, confidence: i.confidence, ...pick(i, 'mid'), low: pick(i, 'low'), high: pick(i, 'high') })) };
}
