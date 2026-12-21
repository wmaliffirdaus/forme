// AI food scanner: photo -> estimated items with ranges -> confirm or edit -> log.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Button, Chip, Header, IconButton, Notice, Sheet } from '../components/ui';
import { Icon } from '../components/Icon';
import { AddFoodSheet, MEAL_LABEL, NumberField, fmt, mealForNow } from '../components/nutrition';
import { logFood, saveMeal } from '../lib/nutrition';
import { itemsToMeal, preparePhoto, scanDetail, scanPhoto, type ScanItem, type ScanResult } from '../lib/scan';
import { localDate } from '../lib/dates';
import { addNutrients, balanceOf, scaleNutrients, ZERO } from '../domain/nutrition';
import { MEALS, type Confidence, type Meal } from '../domain/types';

type Stage = { kind: 'pick' } | { kind: 'working' } | { kind: 'result'; result: ScanResult } | { kind: 'unsure'; result: ScanResult } | { kind: 'error'; message: string };
const PORTIONS = [0.5, 1, 1.5, 2] as const;
const CONF_TEXT: Record<Confidence, string> = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence: please check' };

function ConfidenceBars({ level }: { level: Confidence }) {
  const n = level === 'high' ? 3 : level === 'medium' ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="flex items-end gap-0.5" aria-hidden>
        {[0, 1, 2].map((i) => <span key={i} className={`w-1 rounded-sm ${i < n ? 'bg-lime' : 'bg-control'} ${['h-1.5', 'h-2.5', 'h-3.5'][i]}`} />)}
      </span>
      {CONF_TEXT[level]}
    </span>
  );
}

// Non-breaking spaces keep each value and its unit on one line.
const range = (e: { low: number; high: number }, unit: string) => (Math.round(e.low) === Math.round(e.high) ? `${fmt(e.low)}\u00a0${unit}` : `${fmt(e.low)}–${fmt(e.high)}\u00a0${unit}`).trim();

export default function Scan() {
  const { userId } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get('day') ?? '') ? params.get('day')! : localDate();
  const [meal, setMeal] = useState<Meal>((MEALS as readonly string[]).includes(params.get('meal') ?? '') ? (params.get('meal') as Meal) : mealForNow());
  const [stage, setStage] = useState<Stage>({ kind: 'pick' });
  const [photo, setPhoto] = useState<{ data: string; preview: string } | null>(null);
  const [hint, setHint] = useState('');
  const [items, setItems] = useState<(ScanItem & { edited?: boolean })[]>([]);
  const [portion, setPortion] = useState(1);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [save, setSave] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.preview); }, [photo]);

  async function run(p: { data: string; preview: string }, h: string) {
    setStage({ kind: 'working' });
    const res = await scanPhoto(p.data, h);
    if (!res.ok) return setStage({ kind: 'error', message: res.message });
    setRemaining(res.remaining);
    setItems(res.result.items);
    setPortion(1);
    setSaveName(res.result.meal_name);
    setStage(res.result.recognised ? { kind: 'result', result: res.result } : { kind: 'unsure', result: res.result });
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    let p: { data: string; preview: string };
    try {
      p = await preparePhoto(file);
    } catch {
      return setStage({ kind: 'error', message: "Couldn't open that photo. Try another one." });
    }
    setPhoto(p);
    await run(p, hint).catch(() => setStage({ kind: 'error', message: "Couldn't analyse the photo. Try again, or add the food yourself." }));
  }

  const retake = () => { setStage({ kind: 'pick' }); setItems([]); setSave(false); };

  async function add(result: ScanResult) {
    if (!userId || !items.length) return;
    setBusy(true);
    const mealItems = itemsToMeal(items);
    const per = mealItems.reduce((t, i) => addNutrients(t, i), ZERO);
    const name = items.length === 1 ? items[0]!.name : result.meal_name;
    await logFood(userId, day, meal, {
      name, amount: items.length === 1 ? items[0]!.portion : `${items.length} items`, servings: portion,
      ...per, source: 'scan', detail: scanDetail(result, items)
    });
    if (save && saveName.trim()) await saveMeal(userId, saveName.trim(), meal, mealItems.map((i) => ({ ...i, ...scaleNutrients(i, portion) })));
    navigate(day === localDate() ? '/nutrition' : `/nutrition?day=${day}`, { replace: true });
  }

  const picker = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={gallery} type="file" accept="image/*" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
    </>
  );

  if (stage.kind === 'pick' || stage.kind === 'error') {
    return (
      <div className="flex min-h-dvh flex-col pb-8">
        <Header back title="Scan a meal" sub={`For ${MEAL_LABEL[meal].toLowerCase()}`} />
        {picker}
        <div className="mx-6 flex flex-1 flex-col">
          <button type="button" onClick={() => camera.current?.click()}
            className="relative grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-[28px] border border-hair bg-surface">
            <span className="pointer-events-none absolute inset-8 rounded-[22px] border-2 border-dashed border-lime/40" aria-hidden />
            <span className="flex flex-col items-center gap-3 text-center">
              <span className="grid size-16 place-items-center rounded-full bg-lime text-bg"><Icon name="camera" size={28} /></span>
              <span className="text-[17px] font-semibold">Take a photo</span>
              <span className="max-w-[16rem] text-sm text-muted">From above, with the whole plate in view and good light.</span>
            </span>
          </button>
          {stage.kind === 'error' && <div className="mt-3"><Notice tone="error">{stage.message}</Notice></div>}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => gallery.current?.click()} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-line text-sm"><Icon name="image" size={18} /> Choose a photo</button>
            <button type="button" onClick={() => setManual(true)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-line text-sm"><Icon name="edit" size={18} /> Add it myself</button>
          </div>
          <label className="mt-4 block">
            <span className="mb-1.5 block text-sm text-muted">What is it? (optional, helps accuracy)</span>
            <input value={hint} maxLength={120} onChange={(e) => setHint(e.target.value)} placeholder="e.g. nasi lemak with fried chicken"
              className="h-12 w-full rounded-[14px] border border-control bg-bg px-3.5 text-[16px] placeholder:text-muted/60 focus:border-lime focus:outline-none" />
          </label>
          <p className="mt-4 flex gap-2 text-xs leading-relaxed text-muted">
            <Icon name="info" size={16} className="mt-0.5 shrink-0" />
            <span>Your photo is sent securely to Claude (Anthropic) to estimate the food. FORME doesn't keep it, and it isn't used to train AI models. Results are estimates you can edit.{remaining !== null ? ` ${remaining} scans left today.` : ''}</span>
          </p>
        </div>
        {manual && userId && <AddFoodSheet open onClose={() => setManual(false)} userId={userId} day={day} meal={meal} />}
      </div>
    );
  }

  if (stage.kind === 'working') {
    return (
      <div className="flex min-h-dvh flex-col">
        <Header title="Scan a meal" />
        <div className="mx-6 flex flex-1 flex-col items-center" role="status" aria-live="polite">
          {photo && <img src={photo.preview} alt="Your meal" className="aspect-[4/5] w-full rounded-[28px] object-cover opacity-70" />}
          <p className="mt-5 flex items-center gap-2 text-[17px] font-semibold"><span className="size-2 animate-pulse rounded-full bg-lime" /> Recognising your meal…</p>
          <p className="mt-1 text-sm text-muted">Usually 5–15 seconds.</p>
        </div>
      </div>
    );
  }

  if (stage.kind === 'unsure') {
    const r = stage.result;
    return (
      <div className="flex min-h-dvh flex-col pb-8">
        <Header back title="Not sure about this one" />
        {picker}
        <div className="mx-6">
          {photo && <img src={photo.preview} alt="Your meal" className="aspect-video w-full rounded-[22px] object-cover" />}
          <p className="mt-4 text-sm leading-snug text-muted">I couldn't recognise this clearly, so I won't guess numbers. Pick what it is, add it yourself, or try another photo.</p>
          {r.guesses.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-sm font-medium">Is it one of these?</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Guesses">
                {r.guesses.map((g) => <Chip key={g} onClick={() => { setHint(g); if (photo) void run(photo, g); }}>{g}</Chip>)}
              </div>
              <p className="mt-2 text-xs text-muted">Choosing one checks the photo again (uses 1 scan).</p>
            </>
          )}
          <div className="mt-6 flex flex-col gap-2">
            <Button onClick={() => setManual(true)}>Add it myself</Button>
            <button type="button" onClick={retake} className="h-12 rounded-full border border-line text-sm">Take another photo</button>
          </div>
        </div>
        {manual && userId && <AddFoodSheet open onClose={() => setManual(false)} userId={userId} day={day} meal={meal} />}
      </div>
    );
  }

  const r = stage.result;
  const totals = scaleNutrients(itemsToMeal(items).reduce((t, i) => addNutrients(t, i), ZERO), portion);
  const lowK = items.reduce((s, i) => s + i.kcal.low, 0) * portion;
  const highK = items.reduce((s, i) => s + i.kcal.high, 0) * portion;
  const edited = items.some((i) => i.edited);
  const bal = edited ? balanceOf(totals) : null;

  return (
    <div className="pb-10">
      <Header back title="Check your meal" sub="AI estimate: edit anything that looks wrong" right={<button type="button" onClick={retake} className="mr-2 h-10 px-3 text-sm text-muted">Retake</button>} />
      {picker}
      <div className="mx-6">
        {photo && <img src={photo.preview} alt="Your meal" className="aspect-video w-full rounded-[22px] object-cover" />}
        <div className="mt-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[22px] font-semibold leading-tight">{items.length === 1 ? items[0]!.name : r.meal_name}</h2>
            <div className="mt-1"><ConfidenceBars level={edited ? 'high' : r.confidence} /></div>
          </div>
          <div className="shrink-0 text-right">
            <p className="tnum text-[20px] font-semibold">{range({ low: lowK, high: highK }, '')}<span className="text-sm font-normal text-muted"> kcal</span></p>
            <p className="tnum text-xs text-muted">about {fmt(totals.kcal)}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          {([['Protein', totals.protein_g], ['Carbs', totals.carbs_g], ['Fat', totals.fat_g]] as const).map(([l, v]) => (
            <div key={l} className="rounded-[16px] border border-hair bg-surface py-3">
              <p className="tnum text-[17px] font-semibold">~{fmt(v)} g</p>
              <p className="text-xs text-muted">{l}</p>
            </div>
          ))}
        </div>

        <p className="mb-2 mt-5 text-sm font-medium">Portion you ate</p>
        <div className="flex gap-2" role="group" aria-label="Portion">
          {PORTIONS.map((p) => <Chip key={p} selected={portion === p} onClick={() => setPortion(p)}>{p === 0.5 ? '½×' : p === 1.5 ? '1½×' : `${p}×`}</Chip>)}
        </div>

        <ul className="mt-5 overflow-hidden rounded-[20px] border border-hair bg-surface" aria-label="What I see">
          {items.map((it, i) => (
            <li key={i} className={`flex items-start gap-2 px-4 py-3 ${i ? 'border-t border-hair' : ''}`}>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-medium">{it.name}{it.edited && <span className="ml-1.5 text-xs font-normal text-lime">edited</span>}</p>
                <p className="text-xs text-muted">{[it.portion, it.grams ? `~${fmt(it.grams)} g` : ''].filter(Boolean).join(' · ')}</p>
                {it.ingredients.length > 0 && <p className="mt-0.5 text-xs text-muted">{it.ingredients.join(', ')}</p>}
                <p className="tnum mt-1 text-xs">{range(it.kcal, 'kcal')} · P{'\u00a0'}{range(it.protein_g, 'g')} · C{'\u00a0'}{range(it.carbs_g, 'g')} · F{'\u00a0'}{range(it.fat_g, 'g')}</p>
                {!it.edited && <div className="mt-1"><ConfidenceBars level={it.confidence} /></div>}
              </div>
              <IconButton icon="edit" label={`Edit ${it.name}`} onClick={() => setEditing(i)} className="text-muted" />
              <IconButton icon="trash" label={`Remove ${it.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))} className="-mr-2 text-muted" />
            </li>
          ))}
          {items.length === 0 && <li className="px-4 py-3 text-sm text-muted">All items removed. Retake, or add the food yourself.</li>}
        </ul>

        {(bal || r.balance || r.suggestion) && (
          <div className="mt-3 flex gap-3 rounded-[20px] border border-lime/30 bg-surface p-4">
            <Icon name="leaf" className="mt-0.5 shrink-0 text-lime" />
            <div className="text-sm leading-snug">
              <p className="font-medium">{bal ? bal.label : r.balance}</p>
              {(bal ? bal.tip : r.suggestion) && <p className="mt-1 text-muted">{bal ? bal.tip : r.suggestion}</p>}
            </div>
          </div>
        )}
        {r.note && <p className="mt-2 text-xs text-muted">{r.note}</p>}

        <p className="mb-2 mt-5 text-sm font-medium">Meal</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Meal">
          {MEALS.map((m) => <Chip key={m} selected={meal === m} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</Chip>)}
        </div>

        <label className="mt-5 flex items-center gap-3 rounded-[18px] border border-hair bg-surface p-4">
          <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} className="size-5 shrink-0 accent-lime" />
          <span className="text-sm"><span className="block font-medium">Save as my meal</span><span className="text-muted">Next time, log it in one tap without scanning.</span></span>
        </label>
        {save && (
          <input aria-label="Meal name" value={saveName} maxLength={80} onChange={(e) => setSaveName(e.target.value)}
            className="mt-2 h-12 w-full rounded-[14px] border border-control bg-bg px-3.5 text-[16px] focus:border-lime focus:outline-none" />
        )}

        <Button className="mt-5 w-full" disabled={!items.length || busy || (save && !saveName.trim())} onClick={() => void add(r)}>Add to {MEAL_LABEL[meal].toLowerCase()}</Button>
        <p className="mt-3 text-center text-xs text-muted">Estimates from a photo can be off by 20–30% or more, especially for oil, sauces and drinks.</p>
      </div>

      <EditItem item={editing === null ? null : items[editing] ?? null} onClose={() => setEditing(null)}
        onSave={(it) => { setItems(items.map((x, j) => (j === editing ? it : x))); setEditing(null); }} />
    </div>
  );
}

function EditItem({ item, onClose, onSave }: { item: ScanItem | null; onClose(): void; onSave(i: ScanItem & { edited: true }): void }) {
  const [f, setF] = useState({ name: '', portion: '', kcal: '', protein: '', carbs: '', fat: '' });
  const [for_, setFor] = useState<ScanItem | null>(null);
  if (item && item !== for_) {
    setFor(item);
    setF({ name: item.name, portion: item.portion, kcal: String(Math.round(item.kcal.mid)), protein: String(Math.round(item.protein_g.mid)), carbs: String(Math.round(item.carbs_g.mid)), fat: String(Math.round(item.fat_g.mid)) });
  }
  const n = (s: string, max: number) => { const v = parseFloat(s.replace(',', '.')); return Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0; };
  const one = (v: number) => ({ low: v, mid: v, high: v });
  return (
    <Sheet open={!!item} onClose={onClose} title="Edit item">
      <form className="flex flex-col gap-3" onSubmit={(e) => {
        e.preventDefault();
        if (!item) return;
        onSave({ ...item, edited: true, name: f.name.trim().slice(0, 80) || item.name, portion: f.portion.slice(0, 60),
          kcal: one(n(f.kcal, 5000)), protein_g: one(n(f.protein, 400)), carbs_g: one(n(f.carbs, 600)), fat_g: one(n(f.fat, 400)) });
      }}>
        <label className="block"><span className="mb-1.5 block text-sm text-muted">Name</span>
          <input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} className="h-12 w-full rounded-[14px] border border-control bg-bg px-3.5 text-[16px] focus:border-lime focus:outline-none" /></label>
        <label className="block"><span className="mb-1.5 block text-sm text-muted">Portion</span>
          <input value={f.portion} maxLength={60} onChange={(e) => setF({ ...f, portion: e.target.value })} className="h-12 w-full rounded-[14px] border border-control bg-bg px-3.5 text-[16px] focus:border-lime focus:outline-none" /></label>
        <NumberField label="Energy" unit="kcal" value={f.kcal} onChange={(v) => setF({ ...f, kcal: v })} />
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="Protein" unit="g" value={f.protein} onChange={(v) => setF({ ...f, protein: v })} />
          <NumberField label="Carbs" unit="g" value={f.carbs} onChange={(v) => setF({ ...f, carbs: v })} />
          <NumberField label="Fat" unit="g" value={f.fat} onChange={(v) => setF({ ...f, fat: v })} />
        </div>
        <Button type="submit">Save changes</Button>
      </form>
    </Sheet>
  );
}
