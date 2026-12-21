// Pieces shared by the nutrition screens.
import { useId, useMemo, useState } from 'react';
import { Button, Chip, Sheet } from './ui';
import { Icon } from './Icon';
import { FOODS, FOOD_CATEGORY_LABEL, searchFoods, type Food, type FoodCategory } from '../data/foods';
import { logFood, logSavedMeal, useRecentFoods, useSavedMeals } from '../lib/nutrition';
import { kcalFromMacros, type Range } from '../domain/nutrition';
import type { FoodEntry, Meal, SavedMeal } from '../domain/types';

export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

/** The meal that fits the time of day, for defaults. */
export function mealForNow(d = new Date()): Meal {
  const h = d.getHours();
  return h < 10.5 ? 'breakfast' : h < 15 ? 'lunch' : h < 17.5 ? 'snack' : 'dinner';
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-GB');

export function Ring({ value, target, size = 132 }: { value: number; target: number; size?: number }) {
  const r = 52, c = 2 * Math.PI * r, f = target > 0 ? Math.min(1, value / target) : 0;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className="-rotate-90" aria-hidden>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#1c1c1f" strokeWidth="9" />
      {f > 0 && <circle cx="60" cy="60" r={r} fill="none" stroke="#c5e86c" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} />}
    </svg>
  );
}

/** Amount against a target range: the range is a band, never a red line. */
export function RangeBar({ label, value, range, unit, hint }: { label: string; value: number; range: Range; unit: string; hint?: string }) {
  const max = range[1] * 1.15;
  const pct = (n: number) => `${Math.min(100, (n / max) * 100)}%`;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="tnum text-muted"><span className="text-ink">{fmt(value)}</span> / {fmt(range[0])}–{fmt(range[1])} {unit}</span>
      </div>
      <div className="relative mt-2 h-2 rounded-full bg-raised" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(value)}
        aria-valuetext={`${fmt(value)} ${unit}; your range is ${fmt(range[0])} to ${fmt(range[1])} ${unit}`}>
        <div className="absolute inset-y-0 rounded-full bg-control" style={{ left: pct(range[0]), width: `calc(${pct(range[1])} - ${pct(range[0])})` }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-lime" style={{ width: pct(value) }} />
      </div>
      {hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

/** The balanced-plate mark: half veg & fruit, a quarter protein, a quarter carbs. */
export function PlateMark({ size = 48 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className="shrink-0" aria-hidden>
      <circle cx="20" cy="20" r="18" fill="#1c1c1f" stroke="#2e2e33" />
      <path d="M20 20 L20 3 A17 17 0 0 0 20 37 Z" fill="#5d6b3a" />
      <path d="M20 20 L20 3 A17 17 0 0 1 37 20 Z" fill="#c5e86c" />
      <path d="M20 20 L37 20 A17 17 0 0 1 20 37 Z" fill="#9b9ba1" fillOpacity=".5" />
    </svg>
  );
}

export function PlateGuide() {
  return (
    <div className="flex items-center gap-4">
      <PlateMark size={64} />
      <ul className="text-sm leading-relaxed">
        <li><span className="text-ink">Half</span> <span className="text-muted">vegetables and fruit</span></li>
        <li><span className="text-ink">A quarter</span> <span className="text-muted">protein: fish, chicken, eggs, tofu, tempeh</span></li>
        <li><span className="text-ink">A quarter</span> <span className="text-muted">carbs: rice, noodles, bread, potato</span></li>
      </ul>
    </div>
  );
}

export function NumberField({ label, value, onChange, unit, error, step }: { label: string; value: string; onChange(v: string): void; unit?: string; error?: string | null; step?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block">
        <span className="mb-1.5 block text-sm text-muted">{label}</span>
        <span className={`flex h-12 items-center rounded-[14px] border bg-bg px-3.5 focus-within:border-lime ${error ? 'border-alert' : 'border-control'}`}>
          <input id={id} inputMode="decimal" step={step} value={value} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-e` : undefined}
            onChange={(e) => onChange(e.target.value)} className="tnum w-full min-w-0 bg-transparent text-[16px] focus:outline-none" />
          {unit && <span className="text-sm text-muted">{unit}</span>}
        </span>
      </label>
      {error && <p id={`${id}-e`} className="mt-1 text-xs text-alert">{error}</p>}
    </div>
  );
}

const num = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

type Pick = { kind: 'food'; food: Food } | { kind: 'meal'; meal: SavedMeal } | { kind: 'recent'; entry: FoodEntry } | { kind: 'quick' } | null;
type Tab = 'recent' | 'meals' | FoodCategory;

/**
 * Add food: search, recent foods, saved meals, the food list by category,
 * quick add, and the scanner. Used for logging and for planning.
 */
export function AddFoodSheet({ open, onClose, userId, day, meal, planned = false, onScan }: {
  open: boolean; onClose(): void; userId: string; day: string; meal: Meal; planned?: boolean; onScan?(): void;
}) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('recent');
  const [pick, setPick] = useState<Pick>(null);
  const [servings, setServings] = useState(1);
  const [quick, setQuick] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '' });
  const recent = useRecentFoods();
  const meals = useSavedMeals();
  const results = useMemo(() => (query.trim() ? searchFoods(query) : tab !== 'recent' && tab !== 'meals' ? searchFoods('', tab) : []), [query, tab]);

  const close = () => { setPick(null); setQuery(''); setServings(1); setQuick({ name: '', kcal: '', protein: '', carbs: '', fat: '' }); onClose(); };
  const choose = (p: Pick) => { setServings(1); setPick(p); };

  async function add() {
    if (!pick) return;
    if (pick.kind === 'food') {
      const f = pick.food;
      await logFood(userId, day, meal, { name: f.name, amount: f.serving, servings, kcal: f.kcal, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, source: 'food', food_key: f.key }, planned);
    } else if (pick.kind === 'meal') {
      await logSavedMeal(userId, day, meal, pick.meal, servings, planned);
    } else if (pick.kind === 'recent') {
      const e = pick.entry;
      const per = (n: number) => n / (e.servings || 1);
      await logFood(userId, day, meal, {
        name: e.name, amount: e.amount, servings: servings * (e.servings || 1),
        kcal: per(e.kcal), protein_g: per(e.protein_g), carbs_g: per(e.carbs_g), fat_g: per(e.fat_g), source: e.source, food_key: e.food_key
      }, planned);
    } else {
      const p = num(quick.protein), c = num(quick.carbs), f = num(quick.fat);
      const kcal = quick.kcal.trim() ? num(quick.kcal) : kcalFromMacros({ protein_g: p, carbs_g: c, fat_g: f });
      await logFood(userId, day, meal, { name: quick.name.trim() || 'Quick add', amount: '', kcal, protein_g: p, carbs_g: c, fat_g: f, source: 'quick' }, planned);
    }
    close();
  }

  const verb = planned ? 'Plan' : 'Add';
  const title = `${verb} ${planned ? 'for' : 'to'} ${MEAL_LABEL[meal].toLowerCase()}`;

  if (pick) {
    const per = pick.kind === 'food' ? pick.food : pick.kind === 'meal' ? pick.meal : pick.kind === 'recent' ? {
      kcal: pick.entry.kcal / (pick.entry.servings || 1), protein_g: pick.entry.protein_g / (pick.entry.servings || 1),
      carbs_g: pick.entry.carbs_g / (pick.entry.servings || 1), fat_g: pick.entry.fat_g / (pick.entry.servings || 1)
    } : null;
    const name = pick.kind === 'food' ? pick.food.name : pick.kind === 'meal' ? pick.meal.name : pick.kind === 'recent' ? pick.entry.name : 'Quick add';
    const unit = pick.kind === 'food' ? pick.food.serving : pick.kind === 'meal' ? 'usual portion' : pick.kind === 'recent' ? (pick.entry.amount || 'portion') : '';
    const quickKcal = quick.kcal.trim() ? num(quick.kcal) : kcalFromMacros({ protein_g: num(quick.protein), carbs_g: num(quick.carbs), fat_g: num(quick.fat) });
    return (
      <Sheet open={open} onClose={close} title={title}>
        <button type="button" onClick={() => setPick(null)} className="-ml-1 mb-3 flex min-h-10 items-center gap-1 text-sm text-muted"><Icon name="back" size={18} /> Back</button>
        {per ? (
          <>
            <h3 className="text-xl font-semibold">{name}</h3>
            <p className="mt-1 text-sm text-muted">{unit}{pick.kind === 'food' ? ` · ${pick.food.grams} g` : ''}</p>
            <div className="mt-5" role="group" aria-label="Portion">
              <p className="mb-2 text-sm text-muted">How much?</p>
              <div className="grid grid-cols-4 gap-2">
                {[0.5, 1, 1.5, 2].map((x) => (
                  <Chip key={x} selected={servings === x} onClick={() => setServings(x)} className="justify-center">{x === 0.5 ? '½' : x === 1.5 ? '1½' : x}×</Chip>
                ))}
              </div>
            </div>
            <div className="tnum mt-5 grid grid-cols-4 gap-2 text-center">
              {[['kcal', per.kcal * servings, ''], ['Protein', per.protein_g * servings, 'g'], ['Carbs', per.carbs_g * servings, 'g'], ['Fat', per.fat_g * servings, 'g']].map(([l, v, u]) => (
                <div key={l as string} className="rounded-[12px] bg-raised py-2.5">
                  <p className="text-[11px] text-muted">{l}</p>
                  <p className="text-[17px] font-semibold">{fmt(v as number)}{u}</p>
                </div>
              ))}
            </div>
            {pick.kind === 'food' && <p className="mt-3 text-xs text-muted">Source: {pick.food.source === 'MyFCD' ? 'Malaysian Food Composition Database' : 'USDA FoodData Central'}. Home and stall portions vary.</p>}
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <label className="block">
              <span className="mb-1.5 block text-sm text-muted">Name (optional)</span>
              <input value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} maxLength={120}
                className="h-12 w-full rounded-[14px] border border-control bg-bg px-3.5 text-[16px] focus:border-lime focus:outline-none" />
            </label>
            <NumberField label="Energy" unit="kcal" value={quick.kcal} onChange={(v) => setQuick({ ...quick, kcal: v })} />
            <div className="grid grid-cols-3 gap-2">
              <NumberField label="Protein" unit="g" value={quick.protein} onChange={(v) => setQuick({ ...quick, protein: v })} />
              <NumberField label="Carbs" unit="g" value={quick.carbs} onChange={(v) => setQuick({ ...quick, carbs: v })} />
              <NumberField label="Fat" unit="g" value={quick.fat} onChange={(v) => setQuick({ ...quick, fat: v })} />
            </div>
            <p className="text-xs text-muted">Leave energy empty to work it out from the macros ({fmt(quickKcal)} kcal).</p>
          </div>
        )}
        <Button block size="lg" className="mt-6" icon="check" disabled={pick.kind === 'quick' && quickKcal <= 0} onClick={add}>{verb}</Button>
      </Sheet>
    );
  }

  const tabs: { k: Tab; label: string }[] = [
    { k: 'recent', label: 'Recent' }, { k: 'meals', label: 'My meals' },
    // Food groups appear only for groups that hold verified foods.
    ...(Object.keys(FOOD_CATEGORY_LABEL) as FoodCategory[]).filter((k) => FOODS.some((f) => f.category === k)).map((k) => ({ k, label: FOOD_CATEGORY_LABEL[k] }))
  ];
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (name: string) => words.every((w) => name.toLowerCase().includes(w));
  const mealHits = words.length ? (meals ?? []).filter((m) => matches(m.name)) : [];
  const recentHits = words.length ? (recent ?? []).filter((e) => matches(e.name)) : [];
  const showList = query.trim() ? 'search' : tab;

  return (
    <Sheet open={open} onClose={close} title={title}>
      <div className="flex h-12 items-center gap-2 rounded-[14px] border border-control bg-bg px-3.5 focus-within:border-lime">
        <Icon name="search" size={18} className="text-muted" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={FOODS.length ? "Search foods, e.g. nasi lemak" : "Search your foods and meals"} aria-label="Search foods"
          className="w-full min-w-0 bg-transparent text-[16px] placeholder:text-muted focus:outline-none" />
      </div>
      {!query.trim() && (
        <div className="-mx-6 mt-3 flex gap-2 overflow-x-auto px-6 pb-1" role="group" aria-label="Food groups">
          {tabs.map((t) => <Chip key={t.k} selected={tab === t.k} onClick={() => setTab(t.k)} className="shrink-0">{t.label}</Chip>)}
        </div>
      )}
      <ul className="mt-2">
        {showList === 'recent' && (recent?.length ? recent.map((e) => (
          <Row key={e.id} title={e.name} sub={`${e.amount ? e.amount + ' · ' : ''}${fmt(e.kcal)} kcal · ${fmt(e.protein_g)} g protein`} onClick={() => choose({ kind: 'recent', entry: e })} />
        )) : <li className="py-6 text-center text-sm text-muted">Foods you log appear here for one-tap adding.</li>)}
        {showList === 'meals' && (meals?.length ? meals.map((m) => (
          <Row key={m.id} title={m.name} sub={`${fmt(m.kcal)} kcal · ${fmt(m.protein_g)} g protein · ${m.items.length} item${m.items.length === 1 ? '' : 's'}`} onClick={() => choose({ kind: 'meal', meal: m })} />
        )) : <li className="py-6 text-center text-sm text-muted">Save a scanned meal to log it again without scanning.</li>)}
        {showList === 'search' && mealHits.map((m) => (
          <Row key={m.id} title={m.name} sub={`My meal · ${fmt(m.kcal)} kcal · ${fmt(m.protein_g)} g protein`} onClick={() => choose({ kind: 'meal', meal: m })} />
        ))}
        {showList === 'search' && recentHits.map((e) => (
          <Row key={e.id} title={e.name} sub={`Recent · ${e.amount ? e.amount + ' · ' : ''}${fmt(e.kcal)} kcal`} onClick={() => choose({ kind: 'recent', entry: e })} />
        ))}
        {(showList === 'search' || (showList !== 'recent' && showList !== 'meals')) && results.map((f) => (
          <Row key={f.key} title={f.name} sub={`${f.serving} · ${fmt(f.kcal)} kcal · ${fmt(f.protein_g)} g protein`} onClick={() => choose({ kind: 'food', food: f })} />
        ))}
        {showList === 'search' && !results.length && !mealHits.length && !recentHits.length && (
          <li className="py-6 text-center text-sm text-muted">No match. Scan it, or use quick add.</li>
        )}
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {onScan ? <Button icon="camera" onClick={() => { close(); onScan(); }}>Scan a meal</Button> : <span />}
        <Button variant="secondary" icon="edit" onClick={() => choose({ kind: 'quick' })}>Quick add</Button>
      </div>
    </Sheet>
  );
}

function Row({ title, sub, onClick }: { title: string; sub: string; onClick(): void }) {
  return (
    <li className="border-b border-hair">
      <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px]">{title}</span>
          <span className="tnum block truncate text-xs text-muted">{sub}</span>
        </span>
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-raised"><Icon name="plus" size={16} /></span>
      </button>
    </li>
  );
}
