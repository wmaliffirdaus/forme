// Design proposal: Nutrition & Body. Static screens with EXAMPLE data, built
// from FORME's tokens and components so they look like the real app.
// Not part of the app build.
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './design.css';
import { Icon } from '../../src/components/Icon';

// ───────────── small pieces

function Glyph({ d, size = 20, className = '' }: { d: string; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden><path d={d} /></svg>
  );
}
const DROP = 'M12 3.5c3 3.6 5.5 6.9 5.5 10a5.5 5.5 0 0 1-11 0c0-3.1 2.5-6.4 5.5-10Z';
const BOWL = 'M3.5 11h17a8.5 8.5 0 0 1-17 0Z M8 7.5c0-1.5 1-2.5 2-3 M12 7c0-1.8 1.2-3 2.5-3.5 M9 20h6';
const SCALE = 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z M8.5 9.5a5 5 0 0 1 7 0 M12 9.5l1.5-2';
const CAM = 'M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z';
const LEAF = 'M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z M5 19l7-7';

function Phone({ label, note, children, tab }: { label: string; note: string; children: ReactNode; tab?: 'nutrition' | 'progress' }) {
  return (
    <figure className="flex w-[390px] shrink-0 flex-col gap-3" data-screen={label}>
      <div className="relative h-[844px] overflow-hidden rounded-[44px] border border-line bg-bg">
        <div className="h-full overflow-y-auto pb-24">{children}</div>
        {tab ? <Tabs active={tab} /> : null}
      </div>
      <figcaption className="px-2">
        <p className="text-sm font-semibold text-ink">{label}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-muted">{note}</p>
      </figcaption>
    </figure>
  );
}

function Tabs({ active }: { active: string }) {
  const tabs: { k: string; label: string; icon: ReactNode }[] = [
    { k: 'home', label: 'Home', icon: <Icon name="home" /> },
    { k: 'workout', label: 'Workout', icon: <Icon name="dumbbell" /> },
    { k: 'nutrition', label: 'Nutrition', icon: <Glyph d={BOWL} size={22} /> },
    { k: 'progress', label: 'Progress', icon: <Icon name="chart" /> },
    { k: 'profile', label: 'Profile', icon: <Icon name="user" /> }
  ];
  return (
    <nav className="absolute inset-x-0 bottom-0 flex border-t border-hair bg-bg/95 px-2 pb-5 pt-2 backdrop-blur">
      {tabs.map((t) => (
        <span key={t.k} className={`flex flex-1 flex-col items-center gap-1 text-[11px] ${t.k === active ? 'text-lime' : 'text-muted'}`}>
          {t.icon}{t.label}
        </span>
      ))}
    </nav>
  );
}

function Top({ eyebrow, title, right }: { eyebrow?: string; title: string; right?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 px-6 pb-4 pt-12">
      <div>
        {eyebrow ? <p className="mb-1 text-sm text-muted">{eyebrow}</p> : null}
        <h1 className="text-[30px] font-semibold leading-tight">{title}</h1>
      </div>
      {right}
    </div>
  );
}

function Bar({ label, value, target, unit, hint }: { label: string; value: number; target: [number, number]; unit: string; hint?: string }) {
  const max = target[1] * 1.15;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-ink">{label}</span>
        <span className="tnum text-muted"><span className="text-ink">{value}</span> / {target[0]}–{target[1]} {unit}</span>
      </div>
      <div className="relative mt-2 h-2 rounded-full bg-raised">
        <div className="absolute inset-y-0 rounded-full bg-control" style={{ left: `${(target[0] / max) * 100}%`, width: `${((target[1] - target[0]) / max) * 100}%` }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-lime" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      </div>
      {hint ? <p className="mt-1.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function Ring({ value, target }: { value: number; target: number }) {
  const r = 52, c = 2 * Math.PI * r, f = Math.min(1, value / target);
  return (
    <svg viewBox="0 0 120 120" className="size-[132px] -rotate-90" aria-hidden>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#1c1c1f" strokeWidth="9" />
      <circle cx="60" cy="60" r={r} fill="none" stroke="#c5e86c" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * f} ${c}`} />
    </svg>
  );
}

function Label({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-7 flex items-center justify-between px-6">
      <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{children}</h2>
      {right}
    </div>
  );
}

const Example = () => (
  <p className="mx-6 mb-1 rounded-full border border-dashed border-control px-3 py-1 text-center text-[11px] text-muted">Example data for this design: not real</p>
);

// ───────────── 1. Today

function Today() {
  return (
    <Phone tab="nutrition" label="1 · Nutrition: today"
      note="Energy as a range, not a limit. Protein first because it supports recovery. Water is one tap per glass. Meals log with a + each.">
      <Top eyebrow="Monday 21 December" title="Nutrition" right={<span className="mb-1 flex h-11 items-center gap-2 rounded-full bg-lime px-4 text-sm font-semibold text-bg"><Glyph d={CAM} size={18} /> Scan</span>} />
      <Example />
      <div className="mx-6 mt-3 rounded-[20px] border border-hair bg-surface p-5">
        <div className="flex items-center gap-5">
          <div className="relative grid place-items-center">
            <Ring value={1420} target={2500} />
            <div className="absolute text-center">
              <p className="tnum font-display text-[26px] font-semibold leading-none">1,420</p>
              <p className="mt-1 text-[11px] text-muted">kcal eaten</p>
            </div>
          </div>
          <div className="min-w-0 text-sm">
            <p className="text-muted">Today's energy</p>
            <p className="tnum mt-0.5 text-[17px] font-semibold">2,350–2,650 kcal</p>
            <p className="mt-2 leading-snug text-muted">About <span className="text-ink">1,000 kcal</span> still to eat. A good dinner and a snack will get you there.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-4 border-t border-hair pt-4">
          <Bar label="Protein" value={78} target={[98, 140]} unit="g" hint="Aim for 20–40 g at each meal. Dinner is a good chance." />
          <Bar label="Carbohydrates" value={165} target={[280, 380]} unit="g" />
          <Bar label="Fat" value={44} target={[55, 95]} unit="g" />
        </div>
      </div>

      <div className="mx-6 mt-3 rounded-[20px] border border-hair bg-surface p-5">
        <div className="flex items-baseline justify-between">
          <p className="flex items-center gap-2 text-sm font-medium"><Glyph d={DROP} size={18} className="text-lime" /> Water</p>
          <p className="tnum text-sm text-muted"><span className="text-ink">1.25</span> / 2.5 L</p>
        </div>
        <div className="mt-3 grid grid-cols-10 gap-1.5">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className={`h-9 rounded-[8px] ${i < 5 ? 'bg-lime' : 'border border-control'}`} />
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-raised text-sm"><Icon name="plus" size={16} /> 250 ml</button>
          <button className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-raised text-sm"><Icon name="plus" size={16} /> 500 ml</button>
          <button aria-label="Undo" className="grid size-11 place-items-center rounded-full bg-raised text-muted"><Icon name="minus" size={16} /></button>
        </div>
        <p className="mt-2 text-xs text-muted">+0.5 L added because you trained today.</p>
      </div>

      <Label right={<span className="text-sm text-lime">Plan</span>}>Meals</Label>
      <ul className="mx-6 overflow-hidden rounded-[20px] border border-hair bg-surface">
        {[
          ['Breakfast', 'Greek yogurt, oats, berries', '420 kcal · 32 g protein'],
          ['Lunch', 'Chicken rice bowl', '640 kcal · 38 g protein'],
          ['Snack', 'Banana and peanut butter', '360 kcal · 8 g protein'],
          ['Dinner', null, 'Planned: salmon, potatoes, greens']
        ].map(([meal, food, info], i) => (
          <li key={meal} className={`flex items-center gap-3 px-4 py-3.5 ${i ? 'border-t border-hair' : ''}`}>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">{meal}</p>
              <p className={`truncate text-[15px] ${food ? 'text-ink' : 'text-muted'}`}>{food ?? 'Nothing logged yet'}</p>
              <p className="tnum truncate text-xs text-muted">{info}</p>
            </div>
            <button aria-label={`Add to ${meal}`} className={`grid size-10 shrink-0 place-items-center rounded-full ${food ? 'bg-raised' : 'bg-lime text-bg'}`}><Icon name="plus" size={18} /></button>
          </li>
        ))}
      </ul>

      <Label>For your recovery</Label>
      <div className="mx-6 flex gap-3 rounded-[20px] border border-lime/30 bg-surface p-4">
        <Glyph d={LEAF} className="mt-0.5 shrink-0 text-lime" />
        <p className="text-sm leading-snug">You trained legs today. A dinner with <span className="font-medium">protein and carbs</span> (for example rice, fish and vegetables) helps your muscles refuel.</p>
      </div>
    </Phone>
  );
}

// ───────────── 2. Log food

function LogFood() {
  return (
    <Phone label="2 · Add food (bottom sheet)"
      note="Search a checked food list, pick recent foods, or quick-add your own numbers. Portions use everyday units (bowl, piece, g).">
      <div className="absolute inset-0 bg-black/60" />
      <div className="absolute inset-x-0 bottom-0 top-24 rounded-t-[28px] border-t border-line bg-surface px-5 pt-3">
        <div className="mx-auto h-1 w-10 rounded-full bg-control" />
        <div className="mt-4 flex items-center justify-between">
          <h2 className="text-[20px] font-semibold">Add to dinner</h2>
          <Icon name="close" className="text-muted" />
        </div>
        <div className="mt-4 flex h-12 items-center gap-2 rounded-[14px] border border-control bg-bg px-3.5 text-muted">
          <Icon name="search" size={18} /> <span className="text-[15px]">Search foods</span>
        </div>
        <div className="mt-3 flex gap-2 text-sm">
          {['Recent', 'Protein', 'Carbs', 'Fruit & veg', 'My foods'].map((c, i) => (
            <span key={c} className={`shrink-0 rounded-full border px-3 py-1.5 ${i === 0 ? 'border-lime text-ink' : 'border-line text-muted'}`}>{c}</span>
          ))}
        </div>
        <ul className="mt-3">
          {[
            ['Salmon fillet, baked', '1 fillet · 150 g', '310 kcal · 34 g P'],
            ['White rice, cooked', '1 cup · 160 g', '210 kcal · 4 g P'],
            ['Potatoes, boiled', '1 medium · 170 g', '150 kcal · 3 g P'],
            ['Mixed greens', '1 bowl · 85 g', '15 kcal · 1 g P'],
            ['Eggs, whole', '2 large', '140 kcal · 12 g P']
          ].map(([n, p, k]) => (
            <li key={n} className="flex items-center gap-3 border-b border-hair py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px]">{n}</p>
                <p className="tnum text-xs text-muted">{p} · {k}</p>
              </div>
              <span className="grid size-9 place-items-center rounded-full bg-raised"><Icon name="plus" size={16} /></span>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="flex h-12 items-center justify-center gap-2 rounded-full bg-lime text-sm font-semibold text-bg"><Glyph d={CAM} size={18} /> Scan a meal</button>
          <button className="flex h-12 items-center justify-center gap-2 rounded-full border border-line text-sm"><Icon name="edit" size={16} /> Quick add</button>
        </div>
        <p className="mt-3 text-center text-xs text-muted">Values from USDA FoodData Central, rounded.</p>
      </div>
    </Phone>
  );
}

// ───────────── 3. Body & goals

function Body() {
  const pts = [70.8, 70.6, 70.9, 70.4, 70.2, 70.5, 70.1, 69.9, 70.0, 69.8, 69.7, 69.9, 69.6, 69.5];
  const avg = pts.map((_, i) => { const w = pts.slice(Math.max(0, i - 6), i + 1); return w.reduce((a, b) => a + b, 0) / w.length; });
  const X = (i: number) => 8 + (i / 13) * 324, Y = (v: number) => 12 + ((71 - v) / 1.8) * 96;
  return (
    <Phone tab="progress" label="3 · Body & goals (in Progress)"
      note="Weight shows a 7-day trend line, because daily weight naturally moves up and down. The goal sets your targets, and you can see exactly how they're worked out.">
      <Top eyebrow="Progress" title="Body & goals" />
      <Example />
      <div className="mx-6 mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-[20px] border border-hair bg-surface p-4">
          <p className="text-xs text-muted">Weight · 7-day trend</p>
          <p className="tnum mt-1 font-display text-[26px] font-semibold">69.7 <span className="text-base text-muted">kg</span></p>
          <p className="tnum text-xs text-muted">−0.6 kg in 2 weeks</p>
        </div>
        <div className="rounded-[20px] border border-hair bg-surface p-4">
          <p className="text-xs text-muted">Height</p>
          <p className="tnum mt-1 font-display text-[26px] font-semibold">172 <span className="text-base text-muted">cm</span></p>
          <p className="text-xs text-muted">Edit any time</p>
        </div>
      </div>
      <div className="mx-6 mt-3 rounded-[20px] border border-hair bg-surface p-4">
        <svg viewBox="0 0 340 120" className="w-full" aria-label="Weight, last 14 days">
          {[0, 1, 2].map((k) => <line key={k} x1="0" x2="340" y1={12 + k * 48} y2={12 + k * 48} stroke="#26262a" strokeWidth="1" />)}
          {pts.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="3" fill="#9b9ba1" fillOpacity="0.55" />)}
          <path d={'M' + avg.map((v, i) => `${X(i)} ${Y(v)}`).join(' L')} fill="none" stroke="#c5e86c" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <div className="mt-2 flex items-center justify-between text-xs text-muted"><span>8 Dec</span><span><span className="text-lime">—</span> trend · <span>●</span> weigh-ins</span><span>21 Dec</span></div>
        <button className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-lime text-sm font-semibold text-bg"><Icon name="plus" size={16} /> Log today's weight</button>
      </div>

      <Label>Your goal</Label>
      <div className="mx-6 flex flex-col gap-2">
        {[
          ['Build muscle and strength', 'A small surplus: about +250 kcal a day', true],
          ['Maintain and perform', 'Eat to match what you use'],
          ['Lose fat gently', 'A small gap of up to 400 kcal a day, never under your resting energy'],
          ['Eat for energy, no numbers', 'Hides calories; shows plate balance and habits']
        ].map(([t, d, on]) => (
          <div key={t as string} className={`rounded-[16px] border p-4 ${on ? 'border-lime bg-surface' : 'border-hair bg-surface'}`}>
            <p className="text-[15px] font-medium">{t}</p>
            <p className="mt-0.5 text-[13px] text-muted">{d}</p>
          </div>
        ))}
      </div>

      <Label>How your targets are worked out</Label>
      <div className="mx-6 rounded-[20px] border border-hair bg-surface p-4 text-sm leading-relaxed text-muted">
        <p><span className="text-ink">Energy:</span> resting energy (Mifflin-St Jeor) × your activity, ±6% range. Training days add the session.</p>
        <p className="mt-2"><span className="text-ink">Protein:</span> 1.4–2.0 g per kg body weight (ISSN).</p>
        <p className="mt-2"><span className="text-ink">Fat:</span> 20–35% of energy; carbs make up the rest.</p>
        <p className="mt-2"><span className="text-ink">Water:</span> 2.0 L (women) or 2.5 L (men) a day (EFSA), +0.5 L on training days.</p>
        <p className="mt-3 text-xs">These are estimates. If you have a medical condition, are pregnant, or are under 18, follow advice from a doctor or dietitian.</p>
      </div>
    </Phone>
  );
}

// ───────────── 4. Meal ideas & plan

function Meals() {
  return (
    <Phone tab="nutrition" label="4 · Meal plan and ideas"
      note="Plan tomorrow in a few taps from balanced ideas. Each idea follows the plate: half veg and fruit, a quarter protein, a quarter carbs.">
      <Top eyebrow="Nutrition" title="Meal plan" />
      <div className="mx-6 flex gap-2">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
          <span key={d} className={`flex h-14 flex-1 flex-col items-center justify-center rounded-[14px] text-xs ${i === 1 ? 'border border-lime bg-surface text-ink' : 'bg-surface text-muted'}`}>
            {d}<span className={`mt-1 size-1.5 rounded-full ${i < 2 ? 'bg-lime' : 'bg-transparent'}`} />
          </span>
        ))}
      </div>
      <div className="mx-6 mt-4 rounded-[20px] border border-hair bg-surface p-4">
        <p className="text-xs text-muted">Tuesday · rest day</p>
        {[['Breakfast', 'Overnight oats with Greek yogurt'], ['Lunch', 'Tuna wholegrain wrap, salad'], ['Dinner', 'Add a meal'], ['Snack', 'Add a snack']].map(([m, f]) => (
          <div key={m} className="flex items-center justify-between border-b border-hair py-3 last:border-0">
            <div><p className="text-xs text-muted">{m}</p><p className={`text-[15px] ${f!.startsWith('Add') ? 'text-muted' : ''}`}>{f}</p></div>
            {f!.startsWith('Add') ? <Icon name="plus" size={18} className="text-lime" /> : <Icon name="next" size={18} className="text-muted" />}
          </div>
        ))}
      </div>

      <Label>Ideas for dinner</Label>
      <div className="mx-6 flex gap-2 text-sm">
        {['After training', 'High protein', 'Quick', 'Vegetarian'].map((c, i) => (
          <span key={c} className={`shrink-0 rounded-full border px-3 py-1.5 ${i === 0 ? 'border-lime' : 'border-line text-muted'}`}>{c}</span>
        ))}
      </div>
      <div className="mx-6 mt-3 flex flex-col gap-3">
        {[
          ['Salmon, potatoes and greens', '~620 kcal · 38 g protein · 20 min'],
          ['Chicken stir-fry with rice', '~650 kcal · 42 g protein · 25 min'],
          ['Lentil and chickpea curry', '~560 kcal · 24 g protein · 30 min']
        ].map(([n, m]) => (
          <div key={n} className="flex items-center gap-4 rounded-[20px] border border-hair bg-surface p-4">
            <Plate />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium">{n}</p>
              <p className="tnum mt-0.5 text-xs text-muted">{m}</p>
            </div>
            <span className="grid size-10 place-items-center rounded-full bg-raised"><Icon name="plus" size={18} /></span>
          </div>
        ))}
      </div>
    </Phone>
  );
}

/** The balanced-plate mark: half veg & fruit, quarter protein, quarter carbs. */
function Plate() {
  return (
    <svg viewBox="0 0 40 40" className="size-12 shrink-0" aria-hidden>
      <circle cx="20" cy="20" r="18" fill="#1c1c1f" stroke="#2e2e33" />
      <path d="M20 20 L20 3 A17 17 0 0 0 20 37 Z" fill="#5d6b3a" />
      <path d="M20 20 L20 3 A17 17 0 0 1 37 20 Z" fill="#c5e86c" />
      <path d="M20 20 L37 20 A17 17 0 0 1 20 37 Z" fill="#9b9ba1" fillOpacity=".5" />
    </svg>
  );
}

// ───────────── 5. Weekly report

function Weekly() {
  const days = [['M', 2480, 1], ['T', 2210, 0], ['W', 2560, 1], ['T', 2390, 1], ['F', 2620, 1], ['S', 2050, 0], ['S', 2300, 1]] as const;
  return (
    <Phone tab="nutrition" label="5 · Weekly nutrition report"
      note="A calm summary each Monday: where you were consistent, and one thing to try next week. No grades or red warnings.">
      <Top eyebrow="14–20 December" title="Your week" />
      <Example />
      <div className="mx-6 mt-3 rounded-[20px] border border-hair bg-surface p-5">
        <p className="text-sm text-muted">Energy per day</p>
        <svg viewBox="0 0 300 150" className="mt-3 w-full" role="img" aria-label="Energy per day, 14 to 20 December, with your range of 2,350 to 2,650 kcal">
          {(() => {
            const Y = (v: number) => 130 - (v / 2800) * 120;
            return (<>
              <rect x="0" y={Y(2650)} width="300" height={Y(2350) - Y(2650)} fill="#26262a" />
              {days.map(([d, v], i) => (
                <g key={i}>
                  <rect x={14 + i * 41} y={Y(v)} width="18" height={130 - Y(v)} rx="4" fill="#c5e86c" />
                  <text x={23 + i * 41} y="146" textAnchor="middle" fontSize="11" fill="#9b9ba1">{d}</text>
                </g>
              ))}
              <line x1="0" x2="300" y1={Y(2650)} y2={Y(2650)} stroke="#9b9ba1" strokeDasharray="3 3" strokeWidth="1" />
              <line x1="0" x2="300" y1={Y(2350)} y2={Y(2350)} stroke="#9b9ba1" strokeDasharray="3 3" strokeWidth="1" />
            </>);
          })()}
        </svg>
        <p className="mt-3 text-xs text-muted"><span className="inline-block w-4 border-t border-dashed border-muted align-middle" /> your range, 2,350–2,650 kcal</p>
      </div>
      <div className="mx-6 mt-3 grid grid-cols-2 gap-3">
        {[['Average energy', '2,373 kcal', 'In your range'], ['Protein', '5 of 7 days', 'Reached 98 g or more'], ['Water', '2.3 L a day', 'Average'], ['Weight trend', '−0.3 kg', 'Steady, as planned']].map(([a, b, c]) => (
          <div key={a} className="rounded-[20px] border border-hair bg-surface p-4">
            <p className="text-xs text-muted">{a}</p>
            <p className="tnum mt-1 text-[19px] font-semibold">{b}</p>
            <p className="text-xs text-muted">{c}</p>
          </div>
        ))}
      </div>
      <Label>Next week, try this</Label>
      <div className="mx-6 flex gap-3 rounded-[20px] border border-lime/30 bg-surface p-4">
        <Icon name="spark" className="mt-0.5 shrink-0 text-lime" />
        <p className="text-sm leading-snug">Protein was lowest on Tuesday and Saturday, both rest days. Muscles still recover on rest days, so add eggs or yogurt to breakfast.</p>
      </div>
    </Phone>
  );
}

// ───────────── 6. Setup

function Setup() {
  return (
    <Phone label="6 · First-time setup (4 short steps)"
      note="Asked once, can be changed in Profile. Under 18 or pregnant: no calorie targets, only balanced-plate guidance.">
      <div className="px-6 pt-12">
        <div className="flex gap-1.5">{[1, 1, 0, 0].map((on, i) => <span key={i} className={`h-1 flex-1 rounded-full ${on ? 'bg-lime' : 'bg-raised'}`} />)}</div>
        <p className="mt-6 text-sm text-muted">Step 2 of 4</p>
        <h1 className="mt-1 text-[28px] font-semibold leading-tight">About your body</h1>
        <p className="mt-2 text-[15px] text-muted">Used only to estimate your energy and protein. Kept private to your account.</p>
        <div className="mt-6 flex flex-col gap-4">
          {[['Height', '172', 'cm'], ['Weight', '70.0', 'kg'], ['Birth year', '1995', '']].map(([l, v, u]) => (
            <label key={l} className="block">
              <span className="mb-1.5 block text-sm text-muted">{l}</span>
              <span className="flex h-14 items-center justify-between rounded-[14px] border border-control bg-surface px-4 text-[17px]"><span className="tnum">{v}</span><span className="text-muted">{u}</span></span>
            </label>
          ))}
          <div>
            <span className="mb-1.5 block text-sm text-muted">Sex used by the energy formula</span>
            <div className="grid grid-cols-2 gap-2">
              <span className="grid h-12 place-items-center rounded-full border border-lime text-sm">Male</span>
              <span className="grid h-12 place-items-center rounded-full border border-line text-sm text-muted">Female</span>
            </div>
          </div>
        </div>
        <button className="mt-8 h-14 w-full rounded-full bg-lime font-semibold text-bg">Continue</button>
        <p className="mt-3 text-center text-sm text-muted">Skip: use balanced-plate guidance only</p>
      </div>
    </Phone>
  );
}

// ───────────── 7–10. AI food scanner

/** Illustration standing in for the user's photo in this design. */
function FoodArt({ dim = false }: { dim?: boolean }) {
  return (
    <svg viewBox="0 0 390 390" preserveAspectRatio="xMidYMid slice" className={`h-full w-full ${dim ? 'opacity-50' : ''}`} aria-hidden>
      <rect width="390" height="390" fill="#2a2621" />
      <circle cx="195" cy="200" r="150" fill="#e9e4da" />
      <circle cx="195" cy="200" r="122" fill="#f3efe7" />
      <ellipse cx="150" cy="185" rx="62" ry="48" fill="#fbfaf5" />
      {[...Array(18)].map((_, i) => <ellipse key={i} cx={110 + (i % 6) * 15} cy={160 + Math.floor(i / 6) * 18} rx="6" ry="3" fill="#ece7dc" />)}
      <path d="M200 150c30-12 70-4 82 20 10 22-6 44-34 48-30 4-60-8-62-30-1-16 4-30 14-38Z" fill="#c98a4b" />
      <path d="M215 165c18-6 40-2 48 10M212 185c22-4 44 0 52 10" stroke="#a86b34" strokeWidth="4" fill="none" strokeLinecap="round" />
      {[[160, 260], [185, 275], [212, 262], [238, 272], [140, 245]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="13" fill={i % 2 ? '#4f7d3a' : '#6a9a48'} />)}
      <path d="M262 245c14 0 26 10 26 22s-12 20-26 20-22-10-22-20 8-22 22-22Z" fill="#d9442f" />
    </svg>
  );
}

function Camera() {
  return (
    <Phone label="7 · Scan: camera"
      note="Opens straight to the camera. One shutter, gallery for an existing photo, and a hint for a good shot. FORME doesn't keep the photo.">
      <div className="relative h-full bg-black">
        <div className="absolute inset-x-0 top-0 h-[470px]"><FoodArt /></div>
        <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-12">
          <span className="grid size-11 place-items-center rounded-full bg-black/50"><Icon name="close" /></span>
          <span className="rounded-full bg-black/50 px-3 py-1.5 text-xs">Scan a meal</span>
          <span className="grid size-11 place-items-center rounded-full bg-black/50"><Icon name="info" size={20} /></span>
        </div>
        {[['left-10 top-28', 'border-l-2 border-t-2 rounded-tl-[18px]'], ['right-10 top-28', 'border-r-2 border-t-2 rounded-tr-[18px]'], ['left-10 top-[372px]', 'border-b-2 border-l-2 rounded-bl-[18px]'], ['right-10 top-[372px]', 'border-b-2 border-r-2 rounded-br-[18px]']].map(([pos, b]) => (
          <span key={pos} className={`absolute size-10 border-lime ${pos} ${b}`} />
        ))}
        <p className="absolute inset-x-0 top-[422px] text-center text-sm"><span className="rounded-full bg-black/60 px-3 py-1.5">Fit the whole plate, from above</span></p>
        <div className="absolute inset-x-0 bottom-0 h-[284px] bg-bg px-8 pt-8">
          <div className="flex items-center justify-between">
            <span className="grid size-12 place-items-center overflow-hidden rounded-[12px] border border-line"><div className="size-12"><FoodArt dim /></div></span>
            <span className="grid size-[78px] place-items-center rounded-full border-[3px] border-ink"><span className="size-[62px] rounded-full bg-ink" /></span>
            <span className="grid size-12 place-items-center rounded-full bg-raised text-muted"><Glyph d="M13 3 6 13h5l-1 8 7-10h-5l1-8Z" size={20} /></span>
          </div>
          <p className="mt-7 text-center text-xs leading-relaxed text-muted">The photo is sent securely to an AI model to estimate what's on the plate. FORME doesn't keep it, and it isn't used to train AI models.</p>
        </div>
      </div>
    </Phone>
  );
}

function Analysing() {
  return (
    <Phone label="8 · Scan: recognising"
      note="A few seconds. Shows what it is doing in plain words, and you can cancel. Offline: the photo waits and is scanned when you're back online.">
      <div className="relative h-[430px] overflow-hidden"><FoodArt dim />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-lime/10 to-transparent" />
        <div className="absolute inset-x-0 top-[200px] h-0.5 bg-lime/70" />
      </div>
      <div className="px-6 pt-8">
        <p className="text-sm text-lime">Recognising your meal</p>
        <h2 className="mt-1 text-[24px] font-semibold">Looking at the plate…</h2>
        <ul className="mt-5 flex flex-col gap-3 text-[15px]">
          <li className="flex items-center gap-3"><Icon name="check" size={18} className="text-lime" /> Finding each food</li>
          <li className="flex items-center gap-3"><span className="size-[18px] rounded-full border-2 border-lime border-t-transparent" /> Estimating portions</li>
          <li className="flex items-center gap-3 text-muted"><span className="size-[18px] rounded-full border-2 border-control" /> Working out nutrients</li>
        </ul>
        <button className="mt-10 h-12 w-full rounded-full border border-line text-sm text-muted">Cancel</button>
      </div>
    </Phone>
  );
}

function Conf({ level }: { level: 'high' | 'medium' | 'low' }) {
  const n = level === 'high' ? 3 : level === 'medium' ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="flex gap-0.5">{[1, 2, 3].map((i) => <span key={i} className={`h-2.5 w-1 rounded-full ${i <= n ? 'bg-lime' : 'bg-control'}`} />)}</span>
      {level === 'high' ? 'Sure' : level === 'medium' ? 'Fairly sure' : 'Not sure'}
    </span>
  );
}

function Result() {
  const items: [string, string, string, 'high' | 'medium' | 'low'][] = [
    ['Grilled salmon', '1 fillet · about 150 g', '280–340 kcal', 'high'],
    ['White rice', '1 cup · about 160 g', '180–250 kcal', 'medium'],
    ['Broccoli', 'about 80 g', '25–35 kcal', 'high'],
    ['Sauce (looks like teriyaki)', '1–2 tbsp', '30–70 kcal', 'low']
  ];
  return (
    <Phone label="9 · Scan: result to confirm"
      note="Every number is an estimate with a range and a confidence mark. Nothing is logged until you confirm, and any food or portion can be changed in one tap.">
      <div className="relative h-[200px] overflow-hidden"><FoodArt />
        <span className="absolute left-4 top-12 grid size-11 place-items-center rounded-full bg-black/50"><Icon name="back" /></span>
      </div>
      <Example />
      <div className="px-6 pt-2">
        <p className="text-xs text-muted">AI estimate from your photo</p>
        <h2 className="mt-1 text-[24px] font-semibold leading-tight">Salmon, rice and broccoli</h2>
        <div className="mt-3 rounded-[20px] border border-hair bg-surface p-4">
          <div className="flex items-baseline justify-between">
            <p className="tnum font-display text-[28px] font-semibold">~640 <span className="text-base text-muted">kcal</span></p>
            <p className="tnum text-sm text-muted">likely 520–760</p>
          </div>
          <div className="tnum mt-3 grid grid-cols-3 gap-2 text-center">
            {[['Protein', '~40 g', '34–46'], ['Carbs', '~62 g', '48–76'], ['Fat', '~22 g', '16–30']].map(([a, b, c]) => (
              <div key={a} className="rounded-[12px] bg-raised py-2.5">
                <p className="text-[11px] text-muted">{a}</p><p className="text-[17px] font-semibold">{b}</p><p className="text-[11px] text-muted">{c}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="mb-2 mt-5 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">What we see · tap to change</p>
        <ul className="overflow-hidden rounded-[20px] border border-hair bg-surface">
          {items.map(([n, p, k, c], i) => (
            <li key={n} className={`flex items-center gap-3 px-4 py-3 ${i ? 'border-t border-hair' : ''} ${c === 'low' ? 'bg-raised/60' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px]">{n}</p>
                <p className="tnum text-xs text-muted">{p} · {k}</p>
              </div>
              <div className="flex flex-col items-end gap-1"><Conf level={c} /><span className="text-xs text-lime">{c === 'low' ? 'Check' : 'Edit'}</span></div>
            </li>
          ))}
        </ul>
        <button className="mt-2 flex h-11 items-center gap-1.5 text-sm text-muted"><Icon name="plus" size={16} /> Add something we missed</button>
        <div className="mt-2 flex items-center gap-4 rounded-[20px] border border-hair bg-surface p-4">
          <Plate />
          <div className="text-sm leading-snug">
            <p className="font-medium">Well balanced</p>
            <p className="text-muted">Good protein for recovery after today's session. A bit more veg would round it out.</p>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">Photo estimates can be off by 20% or more, mostly on portions, oils and sauces. Check the amounts if you can.</p>
        <button className="mt-4 h-14 w-full rounded-full bg-lime font-semibold text-bg">Add to lunch</button>
        <button className="mb-6 mt-2 h-12 w-full rounded-full text-sm text-muted">Retake photo</button>
      </div>
    </Phone>
  );
}

function Unsure() {
  return (
    <Phone label="10 · Scan: when it isn't sure"
      note="If the AI can't recognise the food well, it says so and offers its best guesses, a search, or quick-add. It never logs a guess silently.">
      <div className="relative h-[220px] overflow-hidden"><FoodArt dim /></div>
      <div className="px-6 pt-6">
        <div className="flex items-start gap-3 rounded-[20px] border border-line bg-surface p-4">
          <Icon name="info" className="mt-0.5 shrink-0 text-muted" />
          <div>
            <p className="font-medium">We couldn't tell exactly what this is</p>
            <p className="mt-1 text-sm leading-snug text-muted">The photo is a bit dark and some food is covered. Pick the closest match or search for it.</p>
          </div>
        </div>
        <p className="mb-2 mt-6 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Is it one of these?</p>
        <div className="flex flex-col gap-2">
          {[['Chicken curry with rice', 'Fairly sure', 'medium'], ['Beef stew with rice', 'Not sure', 'low'], ['Lentil dal with rice', 'Not sure', 'low']].map(([n, , c]) => (
            <div key={n} className="flex items-center justify-between rounded-[16px] border border-hair bg-surface px-4 py-3.5">
              <span className="text-[15px]">{n}</span><Conf level={c as 'medium' | 'low'} />
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="flex h-12 items-center justify-center gap-2 rounded-full border border-line text-sm"><Icon name="search" size={16} /> Search</button>
          <button className="flex h-12 items-center justify-center gap-2 rounded-full border border-line text-sm"><Icon name="edit" size={16} /> Enter myself</button>
        </div>
        <button className="mt-2 h-12 w-full rounded-full text-sm text-muted">Retake with more light</button>
      </div>
    </Phone>
  );
}

function App() {
  return (
    <main className="min-h-dvh bg-[#08080a] px-6 py-10">
      <header className="mx-auto mb-8 max-w-3xl">
        <p className="text-sm text-lime">Design for approval</p>
        <h1 className="mt-1 text-[32px] font-semibold leading-tight">Nutrition & Body Metrics + AI Food Scanner</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          Ten screens built from FORME's own tokens, including the AI food scanner (7–10). Guidance is about eating enough and recovering well:
          ranges instead of limits, protein and carbs around training, no red warnings and no streak pressure.
          All numbers shown are example data.
        </p>
      </header>
      <div className="flex flex-wrap justify-center gap-8">
        <Today /><LogFood /><Body /><Meals /><Weekly /><Setup />
        <div className="w-full" /><Camera /><Analysing /><Result /><Unsure />
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
