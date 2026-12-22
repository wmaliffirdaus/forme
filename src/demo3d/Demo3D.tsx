// The 3D demonstration: a figure doing the exercise, with tabs for the
// movement, muscles, set-up and mistakes. three.js and the figure download
// when this first opens. The caller shows the 2D version where 3D cannot run.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/Icon';
import { sample } from '../demo/ExerciseDemo';
import { ZONE_INFO, musclesFor, type Zone } from '../demo/muscles';
import type { Demo } from '../demo/specs';
import type { Exercise, Sex } from '../domain/types';
import { getMeta, setMeta } from '../lib/db';
import { useProfile } from '../lib/hooks';
import { MISTAKES, MUSCLE_VIEW, shotFor } from './content';
import type { Stage } from './stage';

type Tab = 'move' | 'muscles' | 'setup' | 'mistakes';
const TABS: [Tab, string][] = [['move', 'Movement'], ['muscles', 'Muscles'], ['setup', 'Set-up'], ['mistakes', 'Mistakes']];
const CAMERAS: [string, number, number][] = [['Front', 0, 6], ['Side', -90, 4], ['Back', 180, 6], ['Top', 0, 72]];
/** Where each muscle is, in plain words, and from which side of the body it shows best (degrees, 0 = front). */
const WHERE: Record<Zone, [string, number]> = {
  quads: ['Front of the thigh', -15], hamstrings: ['Back of the thigh', 180], glutes: ['Buttocks', 200], calves: ['Back of the lower leg', 190], adductors: ['Inside of the thigh', 0],
  chest: ['Front of the upper body', -15], abs: ['Front of the waist', -10], obliques: ['Sides of the waist', -50], lats: ['Sides of the back', 200], upperBack: ['Between the shoulder blades', 180],
  lowerBack: ['Along the lower spine', 180], traps: ['From the neck to the shoulders', 180], frontDelts: ['Front of the shoulder', -25], sideDelts: ['Outside of the shoulder', -60], rearDelts: ['Back of the shoulder', 205],
  biceps: ['Front of the upper arm', -25], brachialis: ['Under the biceps', -70], triceps: ['Back of the upper arm', 215], forearms: ['Between the elbow and the wrist', -50]
};
const PATHS: Record<string, string> = { hand: 'one hand', hips: 'your hips', chest: 'your chest', ankle: 'one ankle', foot: 'one foot' };
const FIGURE_KEY = 'figure';
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const segment = (on: boolean) => `min-h-11 rounded-full px-2.5 text-[13px] font-medium ${on ? 'bg-control text-ink' : 'text-muted'}`;
const row = (on: boolean) => `flex min-h-[52px] w-full items-center gap-3 rounded-[14px] border px-3.5 py-3 text-left ${on ? 'border-control bg-raised' : 'border-hair bg-surface'}`;

interface Aim { yaw: number; pitch: number; zoom: number; size: number; at: [number, number, number] }
interface Live { clock: number; t: number; want: Aim | null; dirty: boolean; playing: boolean; speed: number; bad: string | null; marks: string[] }

/** One finger or the mouse turns, two fingers zoom, arrow keys turn. Vertical swipes still scroll the page. */
function controls(el: HTMLElement, s: Stage, live: Live): () => void {
  const points = new Map<number, [number, number]>(), off = new AbortController();
  let gap = 0;
  const on = <K extends keyof HTMLElementEventMap>(type: K, f: (e: HTMLElementEventMap[K]) => void, passive = true) => el.addEventListener(type, f, { signal: off.signal, passive });
  const zoom = (k: number) => { s.view.zoom = Math.min(3, Math.max(0.8, s.view.zoom * k)); live.dirty = true; };
  on('pointerdown', (e) => { points.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); live.want = null; gap = 0; });
  on('pointermove', (e) => {
    const p = points.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    points.set(e.pointerId, [e.clientX, e.clientY]);
    if (points.size === 2) {
      const [a, b] = [...points.values()] as [[number, number], [number, number]], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) zoom(d / gap);
      gap = d;
    } else {
      s.view.yaw -= dx * 0.5;
      if (e.pointerType === 'mouse') s.view.pitch = Math.min(80, Math.max(-5, s.view.pitch + dy * 0.35));
    }
    live.dirty = true;
  });
  const up = (e: PointerEvent) => { points.delete(e.pointerId); gap = 0; };
  on('pointerup', up);
  on('pointercancel', up);
  on('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, false);
  on('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.01)); } }, false);
  on('keydown', (e) => {
    const turn = { ArrowLeft: 15, ArrowRight: -15 }[e.key];
    if (turn) { e.preventDefault(); live.want = null; s.view.yaw += turn; live.dirty = true; } else if (e.key === '+' || e.key === '=') zoom(1.15); else if (e.key === '-') zoom(0.87);
  }, false);
  return () => off.abort();
}

export interface Demo3DProps {
  demo: Demo;
  exercise: Exercise;
  /** Only the figure, the phase and a pause button, for the live workout card. */
  mini?: boolean;
  aside?: ReactNode;
  /** Where the figure stops while the text below scrolls. */
  stick?: string;
  /** Show the 2D version instead. */
  onFlat: () => void;
}

export function Demo3D({ demo, exercise, mini = false, aside, stick = 'top-2', onFlat }: Demo3DProps) {
  const { slug } = demo, use = musclesFor(slug), faults = MISTAKES[slug] ?? [];
  const { userId } = useAuth();
  const profile = useProfile(userId);
  const saved = useLiveQuery(async () => (await getMeta(FIGURE_KEY)) ?? null);
  const sex: Sex | null = saved === undefined || !profile ? null : saved === 'female' || saved === 'male' ? saved : profile.sex ?? 'male';

  const host = useRef<HTMLDivElement>(null), scrub = useRef<HTMLInputElement>(null), rings = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const live = useRef<Live>({ clock: 0, t: 0, want: null, dirty: true, playing: false, speed: 1, bad: null, marks: [] });
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [made, setMade] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [speed, setSpeed] = useState(1);
  const [phase, setPhase] = useState('Start position');
  const [seconds, setSeconds] = useState(0);
  const [tab, setTab] = useState<Tab>('move');
  const [step, setStep] = useState(0);
  const [fault, setFault] = useState(0);
  const [wrong, setWrong] = useState(true);
  const [only, setOnly] = useState<Zone | null>(null);
  const [trace, setTrace] = useState<string | null>(null);

  const ready = state === 'ready';
  const shown = tab === 'mistakes' ? faults[fault] : undefined;
  const shot = tab === 'setup' ? shotFor(slug, demo.setup[step]!) : undefined;
  const marks = shown && wrong ? shown.mark : shot?.mark ?? [];
  Object.assign(live.current, { playing, speed, bad: shown && wrong ? shown.id : null, marks });

  // The renderer, once per visit to this screen.
  useEffect(() => {
    let gone = false, stop = () => {};
    setState('loading');
    import('./stage').then(({ createStage }) => {
      const el = host.current;
      if (gone || !el) return;
      let s: Stage;
      try { s = createStage(el); } catch { onFlat(); return; }
      stage.current = s;
      s.view.lift = mini ? 0 : 0.05;
      const release = controls(el, s, live.current), size = new ResizeObserver(() => { live.current.dirty = true; });
      let visible = true;
      const seen = new IntersectionObserver((e) => { visible = e[e.length - 1]!.isIntersecting; });
      size.observe(el);
      seen.observe(el);
      const lost = (e: Event) => { e.preventDefault(); onFlat(); };
      const canvas = el.querySelector('canvas')!;
      canvas.addEventListener('webglcontextlost', lost);
      let raf = 0, last = 0, slow = 0;
      const frame = (now: number) => {
        raf = requestAnimationFrame(frame);
        const real = (now - last) / 1000, dt = Math.min(0.1, real), L = live.current;
        last = now;
        // Rests when hidden, scrolled away or covered by a sheet.
        if (!stage.current?.joints() || !visible || document.hidden || (document.querySelector('dialog[open]') && !el.closest('dialog'))) return;
        glide(s, L, dt);
        if (L.playing) {
          L.clock += dt * L.speed;
          const now = sample(demo, L.clock), part = now.phase === 'out' || now.phase === 'back' ? demo.tempo[now.phase] : null;
          L.t = now.t;
          setPhase(part?.label ?? (now.phase === 'hold' ? 'Finish position' : 'Start position'));
          setSeconds(part?.seconds ?? 0);
          L.dirty = true;
          // A slower phone gets a softer picture instead of a jerky one.
          if (real < 0.5 && (slow = slow * 0.95 + real * 0.05) > 0.045) { s.quality(1); slow = 0; }
        }
        if (!L.dirty) return;
        L.dirty = false;
        if (scrub.current) scrub.current.value = String(Math.round(L.t * 1000));
        s.pose(L.t, L.bad);
        s.draw();
        const dots = rings.current?.children ?? [];
        L.marks.forEach((m, i) => { const d = dots[i] as HTMLElement | undefined, p = s.joints().at[m]; if (d && p) { const [x, y] = s.project(p); d.style.transform = `translate(${x}px, ${y}px)`; } });
      };
      raf = requestAnimationFrame(frame);
      stop = () => { cancelAnimationFrame(raf); canvas.removeEventListener('webglcontextlost', lost); release(); size.disconnect(); seen.disconnect(); s.dispose(); stage.current = null; };
      setMade((n) => n + 1);
    }).catch(() => { if (!gone) setState('failed'); });
    return () => { gone = true; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, slug]);

  // The figure.
  useEffect(() => {
    if (!stage.current || !sex) return;
    let gone = false;
    import('./stage').then(async ({ loadBody, MOVES }) => {
      const body = await loadBody(sex), s = stage.current;
      if (gone || !s) return;
      s.setFigure(body.meta, body.buffer);
      s.setMove(slug);
      s.pose(live.current.t, live.current.bad);
      setTrace(MOVES[slug]?.trace ?? null);
      setState('ready');
      show(tab, true);
    }).catch(() => { if (!gone) setState('failed'); });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sex, made]);

  // On the workout card the 2D version is better than an error.
  useEffect(() => { if (mini && state === 'failed') onFlat(); }, [mini, state, onFlat]);

  // Muscles, lit machine parts and the path follow the open tab.
  useEffect(() => {
    const s = stage.current;
    if (!s || !ready) return;
    const lit = mini || tab === 'move' || tab === 'muscles';
    s.muscles(lit ? (only ? [only] : use.primary) : [], lit && !only ? use.secondary : []);
    s.light(shot?.part ?? null);
    s.path(tab === 'move');
    live.current.dirty = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, made, sex, tab, step, only]);
  useEffect(() => { live.current.dirty = true; }, [wrong, fault, playing]);

  const aim = (a: Partial<Aim>, now = false) => {
    const s = stage.current;
    if (!s) return;
    const { home } = s, c = s.view, to: Aim = { zoom: 1, yaw: home.yaw, pitch: home.pitch ?? 6, size: home.size, at: home.at, ...a };
    // Turn the short way round.
    to.yaw = c.yaw + ((((to.yaw - c.yaw) % 360) + 540) % 360) - 180;
    if (now || reducedMotion()) { Object.assign(c, { yaw: to.yaw, pitch: to.pitch, zoom: 1, size: to.size }); c.at.set(...to.at); live.current.want = null; } else live.current.want = to;
    live.current.dirty = true;
  };
  const hold = (t: number) => {
    setPlaying(false);
    live.current.t = t;
    live.current.dirty = true;
    setSeconds(0);
    setPhase(t < 0.02 ? 'Start position' : t > 0.98 ? 'Finish position' : 'Part way through');
  };
  const play = () => {
    const { tempo } = demo, { t } = live.current;
    if (!playing) live.current.clock = t > 0.98 ? tempo.out.seconds + tempo.hold : (Math.acos(1 - 2 * t) / Math.PI) * tempo.out.seconds;
    setPlaying(true);
  };
  const lookAtStep = (i: number, now = false) => {
    const s = stage.current, x = shotFor(slug, demo.setup[i]!);
    setStep(i);
    if (!s) return;
    if (x.play && !reducedMotion()) play(); else hold(x.t ?? 0);
    s.pose(x.t ?? 0, null);
    const c = x.centre && s.centre(x.centre);
    aim({ yaw: x.yaw ?? s.home.yaw, pitch: x.pitch ?? s.home.pitch ?? 6, size: x.size ?? s.home.size, at: c ? c.toArray() : s.home.at }, now);
  };
  const lookAtFault = (i: number, now = false) => {
    const m = faults[i]!;
    setFault(i);
    setWrong(true);
    aim({ yaw: m.yaw, pitch: m.pitch ?? 6 }, now);
    if (reducedMotion()) hold(1); else play();
  };
  const show = (t: Tab, now = false) => {
    setTab(t);
    setOnly(null);
    if (t === 'setup') lookAtStep(now ? step : 0, now);
    else if (t === 'mistakes') lookAtFault(now ? fault : 0, now);
    else { aim({}, now); if (!now && !reducedMotion()) play(); }
  };
  const isolate = (z: Zone) => {
    const next = only === z ? null : z, s = stage.current;
    setOnly(next);
    const own = MUSCLE_VIEW[slug]?.[z];
    if (s) aim(!next ? {} : own ? { yaw: own[0], pitch: own[1] } : s.facing(WHERE[z][1]));
  };
  const pick = (s: Sex) => void setMeta(FIGURE_KEY, s);

  const figure = (
    <>
      <div ref={host} role="img" tabIndex={0} aria-label={`Animated 3D demonstration of ${exercise.name}. ${phase}. Use the left and right arrow keys to turn it.`}
        className={`absolute inset-0 cursor-grab touch-pan-y select-none -outline-offset-4 active:cursor-grabbing ${ready ? '' : 'invisible'}`} />
      <div ref={rings} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {ready ? marks.map((m) => (
          <div key={m} className={`absolute left-0 top-0 -ml-[15px] -mt-[15px] size-[30px] rounded-full border-2 ${shown ? 'border-alert ring-4 ring-alert/20' : 'border-lime ring-4 ring-lime/15'}`} />
        )) : null}
      </div>
      {state === 'loading' ? <p role="status" className="absolute inset-0 grid place-items-center text-sm text-muted">Loading the 3D demonstration…</p> : null}
      {state === 'failed' ? (
        <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 px-6 text-center text-sm text-muted">
          <p>The 3D demonstration did not load. It needs the internet once, then it works offline.</p>
          <div className="flex gap-2">
            <button type="button" className="h-11 rounded-full border border-control px-5 font-semibold text-ink" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            <button type="button" className="h-11 rounded-full border border-control px-5 font-semibold text-ink" onClick={onFlat}>Show in 2D</button>
          </div>
        </div>
      ) : null}
    </>
  );

  if (mini) {
    return (
      <div>
        <div className="relative aspect-[8/5] w-full overflow-hidden rounded-[14px] bg-bg">
          {figure}
          {ready ? (
            <button type="button" onClick={() => (playing ? setPlaying(false) : play())} aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
              className="absolute bottom-2 right-2 grid size-10 place-items-center rounded-full bg-raised/90 text-ink"><Icon name={playing ? 'pause' : 'play'} size={18} /></button>
          ) : null}
        </div>
        <div className="mt-1 flex min-h-10 items-center justify-between gap-3">
          <p className="truncate text-sm font-medium text-ink">{phase}</p>
          {aside}
        </div>
      </div>
    );
  }

  const others = exercise.mistakes.filter((_, i) => !faults.some((f) => f.line === i));
  const pathOf = trace ? PATHS[trace.replace(/[LR]$/, '')] : null;
  return (
    <div>
      <div className={`sticky ${stick} z-10 h-[clamp(270px,46vh,430px)] overflow-hidden rounded-card border border-hair bg-surface [@media(max-height:520px)]:relative [@media(max-height:520px)]:top-0 [@media(max-height:520px)]:h-[78vh]`}>
        {figure}
        {ready ? (
          <>
            <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex justify-between gap-2">
              <div role="group" aria-label="Camera angle" className="pointer-events-auto flex rounded-full bg-bg/80 p-0.5">
                {CAMERAS.map(([name, yaw, pitch]) => <button key={name} type="button" onClick={() => aim({ yaw, pitch })} className={segment(false)}>{name}</button>)}
              </div>
              <div role="group" aria-label="Figure" className="pointer-events-auto flex rounded-full bg-bg/80 p-0.5">
                {(['male', 'female'] as const).map((s) => <button key={s} type="button" aria-label={s === 'male' ? 'Male figure' : 'Female figure'} aria-pressed={sex === s} onClick={() => pick(s)} className={`min-w-10 ${segment(sex === s)}`}>{s === 'male' ? 'M' : 'F'}</button>)}
              </div>
            </div>
            {only && (MUSCLE_VIEW[slug]?.[only]?.[1] ?? 0) < -6 ? <p className="absolute bottom-3 left-3 rounded-full bg-bg/80 px-3 py-1.5 text-[13px] text-muted">Seen from below</p> : null}
            {shown ? <p className={`absolute bottom-3 left-3 rounded-full bg-bg/80 px-3 py-1.5 text-[13px] font-medium ${wrong ? 'text-alert' : 'text-lime'}`}>{wrong ? 'Mistake' : 'Correct form'}</p> : null}
          </>
        ) : null}
      </div>

      <div className="mt-3.5 flex min-h-6 items-baseline justify-between gap-3">
        <p className="text-[15px] font-medium text-ink">{phase}</p>
        {seconds ? <p className="shrink-0 text-xs tabular-nums text-muted">{seconds} s</p> : null}
      </div>
      <input ref={scrub} type="range" min={0} max={1000} defaultValue={0} disabled={!ready} aria-label="Move through the exercise" onChange={(e) => hold(Number(e.target.value) / 1000)} className="demo-range mt-2 w-full" />
      <div className="mt-2 flex items-center gap-2">
        <button type="button" disabled={!ready} onClick={() => (playing ? setPlaying(false) : play())} aria-label={playing ? 'Pause' : 'Play'} className="grid size-12 shrink-0 place-items-center rounded-full bg-lime text-bg"><Icon name={playing ? 'pause' : 'play'} size={20} /></button>
        <button type="button" disabled={!ready} onClick={() => hold(0)} className="min-h-11 flex-1 rounded-full bg-raised px-2 text-sm text-ink">Start</button>
        <button type="button" disabled={!ready} onClick={() => hold(1)} className="min-h-11 flex-1 rounded-full bg-raised px-2 text-sm text-ink">Finish</button>
        <button type="button" onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))} aria-label={`${speed === 1 ? '1×' : '½×'} speed`} className="min-h-11 flex-1 rounded-full bg-raised px-2 text-sm tabular-nums text-ink">{speed === 1 ? '1×' : '½×'}</button>
      </div>

      <div role="group" aria-label="What to show" className="mt-3.5 flex rounded-full bg-surface p-[3px]">
        {TABS.map(([k, name]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => show(k)} className={`flex-1 ${segment(tab === k)}`}>{name}</button>)}
      </div>

      <div className="mt-4">
        {tab === 'move' ? (
          <>
            <div className="grid grid-cols-2 gap-2 text-sm">
              {([['Start', demo.positions.start], ['Finish', demo.positions.finish]] as const).map(([k, v]) => <div key={k} className="rounded-[14px] border border-hair bg-surface px-3.5 py-3"><p className="text-muted">{k}</p><p className="mt-0.5">{v}</p></div>)}
            </div>
            {pathOf ? <p className="mt-3 text-sm text-muted">The thin green line shows the path of {pathOf}.</p> : null}
          </>
        ) : null}
        {tab === 'muscles' ? (
          <>
            <h2 className="text-[17px] font-semibold">Muscles worked</h2>
            <p className="text-sm text-muted">Tap a muscle to see only that one.</p>
            <ul className="mt-3 grid gap-2">
              {[...use.primary, ...use.secondary].map((z) => {
                const main = use.primary.includes(z);
                return <li key={z}><button type="button" aria-pressed={only === z} onClick={() => isolate(z)} className={row(only === z)}><span aria-hidden className={`size-3 shrink-0 rounded-full ${main ? 'bg-lime' : 'bg-lime/40'}`} /><span><span className="block font-semibold">{ZONE_INFO[z].name}</span><span className="block text-sm text-muted">{main ? 'Main muscle' : 'Helping'} · {WHERE[z][0]}</span></span></button></li>;
              })}
            </ul>
          </>
        ) : null}
        {tab === 'setup' ? (
          <>
            <h2 className="text-[17px] font-semibold">Set up in this order</h2>
            <p className="text-sm text-muted">Tap a step to see it on the figure.</p>
            <ol className="mt-3 grid gap-2">
              {demo.setup.map((x, i) => <li key={x.title}><button type="button" aria-pressed={step === i} onClick={() => lookAtStep(i)} className={row(step === i)}><span aria-hidden className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-control text-[13px]">{i + 1}</span><span><span className="block font-semibold">{x.title}</span><span className="block text-sm text-muted">{x.text}</span></span></button></li>)}
            </ol>
          </>
        ) : null}
        {tab === 'mistakes' ? (
          <>
            <div role="group" aria-label="Compare" className="flex rounded-full bg-surface p-[3px]">
              <button type="button" aria-pressed={wrong} onClick={() => setWrong(true)} className={`flex-1 ${segment(wrong)}`}>Mistake</button>
              <button type="button" aria-pressed={!wrong} onClick={() => setWrong(false)} className={`flex-1 ${segment(!wrong)}`}>Correct form</button>
            </div>
            <ul className="mt-3 grid gap-2">
              {faults.map((m, i) => <li key={m.id}><button type="button" aria-pressed={fault === i} onClick={() => lookAtFault(i)} className={row(fault === i)}><span><span className="block font-semibold">{m.name}</span>{fault === i ? <><span className="mt-0.5 block text-sm text-muted">{m.why}</span><span className="mt-0.5 block text-sm text-lime">{m.fix}</span></> : null}</span></button></li>)}
            </ul>
            {others.length ? <><h3 className="mt-5 text-sm font-semibold text-muted">Also avoid</h3><ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[15px]">{others.map((m) => <li key={m}>{m}</li>)}</ul></> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

/** Moves the camera smoothly to where it should look. */
function glide(s: Stage, live: Live, dt: number) {
  const w = live.want, c = s.view;
  if (!w) return;
  const k = 1 - Math.exp(-dt * 7);
  let left = 0;
  for (const n of ['yaw', 'pitch', 'zoom', 'size'] as const) { const d = w[n] - c[n]; c[n] += d * k; left += Math.abs(d) * (n === 'yaw' || n === 'pitch' ? 0.02 : 1); }
  (['x', 'y', 'z'] as const).forEach((n, i) => { const d = w.at[i]! - c.at[n]; c.at[n] += d * k; left += Math.abs(d); });
  if (left < 0.004) live.want = null;
  live.dirty = true;
}
