// Meal plan: plan the next 7 days, manage "My meals", and balanced meal ideas.
import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Empty, Header, IconButton, SectionLabel, Spinner } from '../components/ui';
import { AddFoodSheet, MEAL_LABEL, PlateGuide, fmt } from '../components/nutrition';
import { deleteFood, deleteSavedMeal, markEaten, useFoodRange, useSavedMeals } from '../lib/nutrition';
import { DAY_SHORT, addDays, formatDayMonth, localDate, parseLocalDate } from '../lib/dates';
import { MEALS, type Meal } from '../domain/types';

// Ideas only: no nutrient numbers are claimed for these.
const IDEAS: { meal: Meal; title: string; body: string }[] = [
  { meal: 'breakfast', title: 'Roti wholemeal with eggs', body: 'Two eggs, wholemeal bread and a piece of fruit. Protein and slow carbs for the morning.' },
  { meal: 'breakfast', title: 'Oats with milk and banana', body: 'Add a spoon of peanut butter for longer-lasting energy.' },
  { meal: 'lunch', title: 'Nasi campur, balanced', body: 'Half the plate vegetables, a quarter rice, a quarter grilled fish, chicken or tofu. Go easy on gravy.' },
  { meal: 'lunch', title: 'Chicken rice with extra cucumber', body: 'Ask for less oil rice or a smaller portion, add a clear soup or vegetables.' },
  { meal: 'dinner', title: 'Ikan bakar with ulam', body: 'Grilled fish, fresh ulam or vegetables and a small portion of rice.' },
  { meal: 'dinner', title: 'Tofu and vegetable stir-fry', body: 'With brown rice or noodles. A good choice after an evening session.' },
  { meal: 'snack', title: 'After training', body: 'Milk or yogurt with fruit, or a tuna sandwich: protein plus carbs to refuel.' },
  { meal: 'snack', title: 'Between meals', body: 'A handful of nuts, a fruit, or edamame.' }
];

export default function NutritionPlan() {
  const { userId } = useAuth();
  const today = localDate();
  const days = Array.from({ length: 7 }, (_, i) => localDate(addDays(parseLocalDate(today), i)));
  const [day, setDay] = useState(today);
  const [adding, setAdding] = useState<Meal | null>(null);
  const food = useFoodRange(days[0]!, days[6]!);
  const meals = useSavedMeals();
  if (!userId || !food || !meals) return <Spinner />;

  const planned = food.filter((e) => e.planned && e.day === day);
  const label = (d: string) => (d === today ? 'Today' : DAY_SHORT[parseLocalDate(d).getDay()]!);

  return (
    <div className="pb-10">
      <Header back="/nutrition" title="Meal plan" sub="Plan ahead, then tap Eaten when you have it" />

      <div className="mx-6 mb-4 grid grid-cols-7 gap-1.5" role="group" aria-label="Day">
        {days.map((d) => {
          const n = food.filter((e) => e.planned && e.day === d).length;
          return (
            <button key={d} type="button" aria-pressed={day === d} onClick={() => setDay(d)}
              className={`flex h-16 flex-col items-center justify-center rounded-[14px] border text-xs ${day === d ? 'border-lime bg-lime text-bg' : 'border-hair bg-surface'}`}>
              <span>{label(d)}</span>
              <span className="tnum mt-0.5 text-[15px] font-semibold">{parseLocalDate(d).getDate()}</span>
              <span className="sr-only">{formatDayMonth(parseLocalDate(d)).replace(/^\d+\s*/, '')}{n ? `, ${n} planned` : ''}</span>
              <span className={`mt-0.5 size-1 rounded-full ${n ? (day === d ? 'bg-bg' : 'bg-lime') : 'bg-transparent'}`} aria-hidden />
            </button>
          );
        })}
      </div>

      <ul className="mx-6 overflow-hidden rounded-[20px] border border-hair bg-surface" aria-label="Planned meals">
        {MEALS.map((m, i) => {
          const items = planned.filter((e) => e.meal === m);
          return (
            <li key={m} className={`px-4 py-3 ${i ? 'border-t border-hair' : ''}`}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">{MEAL_LABEL[m]}</p>
                <button type="button" onClick={() => setAdding(m)} className="h-9 rounded-full border border-line px-3 text-xs" aria-label={`Plan ${MEAL_LABEL[m].toLowerCase()}`}>+ Plan</button>
              </div>
              {items.map((e) => (
                <div key={e.id} className="mt-2 flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px]">{e.name}</p>
                    <p className="tnum text-xs text-muted">{fmt(e.kcal)} kcal · {fmt(e.protein_g)} g protein</p>
                  </div>
                  {day === today && <button type="button" onClick={() => markEaten(e)} className="h-9 shrink-0 rounded-full bg-raised px-3 text-xs">Eaten</button>}
                  <IconButton icon="trash" label={`Remove ${e.name}`} onClick={() => deleteFood(e.id)} className="-mr-2 text-muted" />
                </div>
              ))}
            </li>
          );
        })}
      </ul>

      <SectionLabel>My meals</SectionLabel>
      {meals.length === 0 ? (
        <div className="mx-6"><Empty icon="bowl" title="No saved meals yet" body="When you scan a meal you eat often, tick &quot;Save as my meal&quot;. Next time you can log it without a scan." /></div>
      ) : (
        <ul className="mx-6 overflow-hidden rounded-[20px] border border-hair bg-surface" aria-label="My meals">
          {meals.map((m, i) => (
            <li key={m.id} className={`flex items-center gap-2 px-4 py-3 ${i ? 'border-t border-hair' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px]">{m.name}</p>
                <p className="tnum truncate text-xs text-muted">{m.items.length} item{m.items.length === 1 ? '' : 's'} · {fmt(m.kcal)} kcal · {fmt(m.protein_g)} g protein</p>
              </div>
              <IconButton icon="trash" label={`Delete ${m.name}`} onClick={() => { if (confirm(`Delete “${m.name}” from My meals? Meals you already logged stay.`)) void deleteSavedMeal(m.id); }} className="-mr-2 text-muted" />
            </li>
          ))}
        </ul>
      )}

      <SectionLabel>Balanced ideas</SectionLabel>
      <div className="mx-6 rounded-[20px] border border-hair bg-surface p-4"><PlateGuide /></div>
      <ul className="mx-6 mt-3 flex flex-col gap-2" aria-label="Meal ideas">
        {IDEAS.map((idea) => (
          <li key={idea.title} className="rounded-[18px] border border-hair bg-surface p-4">
            <p className="text-xs text-muted">{MEAL_LABEL[idea.meal]}</p>
            <p className="mt-0.5 text-[15px] font-medium">{idea.title}</p>
            <p className="mt-0.5 text-sm text-muted">{idea.body}</p>
          </li>
        ))}
      </ul>

      {adding && <AddFoodSheet open planned onClose={() => setAdding(null)} userId={userId} day={day} meal={adding} />}
    </div>
  );
}
