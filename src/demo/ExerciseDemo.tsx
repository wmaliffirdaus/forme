// The demonstration player: a looping animation of one rep, with play /
// pause, replay, start and finish positions, a scrubber and speed.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { Figure } from './Figure';
import type { Vec } from './rig';
import { solveView, type Demo, type View } from './specs';
import { ZONE_INFO, musclesFor } from './muscles';

const ease = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2;

/** Position in the rep (0 = start, 1 = finish) and the current phase at time `s`. */
export function sample(demo: Demo, s: number): { t: number; phase: 'out' | 'hold' | 'back' | 'rest'; dir: 1 | -1 | 0 } {
  const { out, hold, back, rest } = demo.tempo;
  const total = out.seconds + hold + back.seconds + rest;
  let x = ((s % total) + total) % total;
  if (x < out.seconds) return { t: ease(x / out.seconds), phase: 'out', dir: 1 };
  x -= out.seconds;
  if (x < hold) return { t: 1, phase: 'hold', dir: 0 };
  x -= hold;
  if (x < back.seconds) return { t: 1 - ease(x / back.seconds), phase: 'back', dir: -1 };
  return { t: 0, phase: 'rest', dir: 0 };
}

/** The frame for a view: the whole movement and its equipment, with a margin. */
export function frameFor(view: View): [number, number, number, number] {
  if (view.box) return view.box;
  const xs: number[] = [], ys: number[] = [];
  const addP = (p: Vec, r = 0) => { xs.push(p[0] - r, p[0] + r); ys.push(p[1] - r, p[1] + r); };
  for (let i = 0; i <= 10; i++) {
    const q = solveView(view, i / 10);
    [q.hip, q.shoulder, q.elbow, q.wrist, q.elbowFar, q.wristFar, q.knee, q.kneeFar].forEach((p) => addP(p, 10));
    [q.ankle, q.ankleFar].forEach((p) => addP(p, 22)); // the foot reaches ~20 cm past the ankle
    addP(q.head, 14);
    if (view.props.some((p) => p.kind === 'barbell')) addP(q.wrist, 24);
    if (view.label === 'Front' && view.props.some((p) => p.kind === 'barbell')) { xs.push(q.hip[0] - 110, q.hip[0] + 110); }
  }
  for (const p of view.props) {
    if (p.kind === 'shape') {
      const nums = p.d.match(/[ML]\s*-?[\d.]+\s+-?[\d.]+/g) ?? [];
      for (const n of nums) { const [a, b] = n.slice(1).trim().split(/\s+/).map(Number); addP([a!, b!], 3); }
    }
    if (p.kind === 'cable') { addP(p.from, 6); if (p.hand === 'both') addP([-p.from[0], p.from[1]], 6); }
    if ((p.kind === 'roller' || p.kind === 'kneePad') && p.pivot) addP(p.pivot, 4);
    if (p.kind === 'platform' && p.rail) { addP(p.rail[0], 4); addP(p.rail[1], 4); }
  }
  ys.push(6);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return [x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12];
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * `mini` is the strip on the live workout card: the figure, the phase and a
 * pause button only, in a wider frame so the card keeps its Log button in reach.
 */
export function ExerciseDemo({ demo, compact = false, mini = false, aside }: { demo: Demo; compact?: boolean; mini?: boolean; aside?: ReactNode }) {
  const use = musclesFor(demo.slug);
  const [viewIdx, setViewIdx] = useState(0);
  const view = demo.views[Math.min(viewIdx, demo.views.length - 1)]!;
  const total = demo.tempo.out.seconds + demo.tempo.hold + demo.tempo.back.seconds + demo.tempo.rest;
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [speed, setSpeed] = useState(1);
  const [clock, setClock] = useState(0); // seconds into the rep
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) { last.current = null; return; }
    let raf = 0;
    const tick = (now: number) => {
      if (last.current != null) {
        const dt = Math.min(0.1, (now - last.current) / 1000);
        setClock((c) => (c + dt * speed) % total);
      }
      last.current = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, total]);

  // Pause when the page is hidden, so a phone in a pocket does no work.
  useEffect(() => {
    const onHide = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const [scrub, setScrub] = useState<number | null>(null);
  const live = sample(demo, clock);
  const t = scrub ?? live.t;
  const j = solveView(view, t);

  const path = useMemo(() => {
    const pts: Vec[] = [];
    for (let i = 0; i <= 24; i++) {
      const q = solveView(view, i / 24);
      pts.push(view.trace === 'wrist' ? q.wrist : view.trace === 'ankle' ? q.ankle : q.hip);
    }
    return pts;
  }, [view]);
  const tracePt = view.trace === 'wrist' ? j.wrist : view.trace === 'ankle' ? j.ankle : j.hip;
  const moving = scrub == null && live.dir !== 0;
  let arrow: string | null = null;
  if (moving) {
    const q = solveView(view, Math.max(0, Math.min(1, t + live.dir * 0.04)));
    const n = view.trace === 'wrist' ? q.wrist : view.trace === 'ankle' ? q.ankle : q.hip;
    const dx = n[0] - tracePt[0], dy = n[1] - tracePt[1];
    const L = Math.hypot(dx, dy);
    if (L > 0.05) {
      const ux = dx / L, uy = dy / L;
      const tip: Vec = [tracePt[0] + ux * 9, tracePt[1] + uy * 9];
      const a: Vec = [tip[0] - ux * 5 - uy * 3.4, tip[1] - uy * 5 + ux * 3.4];
      const b: Vec = [tip[0] - ux * 5 + uy * 3.4, tip[1] - uy * 5 - ux * 3.4];
      arrow = `M${a[0].toFixed(2)} ${a[1].toFixed(2)} L${tip[0].toFixed(2)} ${tip[1].toFixed(2)} L${b[0].toFixed(2)} ${b[1].toFixed(2)}`;
    }
  }
  // Trace offset sideways in the front view so it sits by the right hand / hip.
  const pathD = "M" + path.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' L');

  const [x, y, w, h] = frameFor(view);
  const ratio = mini ? 1.6 : 1.25;
  const W = Math.max(w, h * ratio), H = W / ratio;
  const vb = `${x - (W - w) / 2} ${y - (H - h) / 2} ${W} ${H}`;

  const phaseText = scrub != null
    ? (t < 0.02 ? 'Start position' : t > 0.98 ? 'Finish position' : 'Range of motion')
    : live.phase === 'out' ? demo.tempo.out.label
    : live.phase === 'back' ? demo.tempo.back.label
    : live.phase === 'hold' ? 'Finish position' : 'Start position';
  const phaseSecs = scrub == null && (live.phase === 'out' || live.phase === 'back')
    ? `${demo.tempo[live.phase].seconds} s` : null;

  const goTo = (pos: 0 | 1) => {
    setPlaying(false);
    setScrub(null);
    setClock(pos === 0 ? total - demo.tempo.rest / 2 : demo.tempo.out.seconds + demo.tempo.hold / 2);
  };

  const muscles = [...use.primary.map((z) => ({ z, p: true })), ...use.secondary.map((z) => ({ z, p: false }))];

  const art = (
    <>
          <path d={pathD} fill="none" stroke="#c5e86c" strokeOpacity={0.28} strokeWidth={1} strokeDasharray="2 2.5" strokeLinecap="round" />
          <circle cx={path[0]![0]} cy={path[0]![1]} r={1.8} fill="none" stroke="#c5e86c" strokeOpacity={0.5} strokeWidth={0.8} />
          <circle cx={path[24]![0]} cy={path[24]![1]} r={1.8} fill="#c5e86c" fillOpacity={0.5} />
          <Figure j={j} view={view.label} props={view.props} primary={use.primary} secondary={use.secondary} box={[x - (W - w) / 2, y, W, h]} />
          {arrow ? <path d={arrow} fill="none" stroke="#c5e86c" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /> : null}
    </>
  );
  const views = demo.views.length > 1 ? (
    <div className="absolute right-2 top-2 flex rounded-full bg-bg/80 p-0.5 text-xs" role="group" aria-label="Camera angle">
      {demo.views.map((v, i) => (
        <button key={v.label} type="button" onClick={() => setViewIdx(i)} aria-pressed={i === viewIdx}
          className={`min-h-8 rounded-full px-3 font-medium ${i === viewIdx ? 'bg-raised text-ink' : 'text-muted'}`}>{v.label}</button>
      ))}
    </div>
  ) : null;

  if (mini) {
    return (
      <div>
        <div className="relative overflow-hidden rounded-[14px] bg-bg">
          <svg viewBox={vb} className="block aspect-[8/5] w-full" role="img"
            aria-label={`Animated demonstration, ${view.label.toLowerCase()} view. ${phaseText}.`}>
            {art}
          </svg>
          {views}
          <button type="button" onClick={() => { setScrub(null); setPlaying((p) => !p); }}
            aria-label={playing ? 'Pause demonstration' : 'Play demonstration'}
            className="absolute bottom-2 right-2 grid size-10 place-items-center rounded-full bg-raised/90 text-ink">
            <Icon name={playing ? 'pause' : 'play'} size={18} />
          </button>
        </div>
        <div className="mt-1 flex min-h-10 items-center justify-between gap-3">
          <p className="truncate text-sm font-medium text-ink" aria-live="polite">{phaseText}</p>
          {aside}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-card border border-hair bg-surface">
      <div className="relative">
        <svg viewBox={vb} className="block aspect-[5/4] w-full" role="img"
          aria-label={`Animated demonstration, ${view.label.toLowerCase()} view. ${phaseText}.`}>
          {art}
        </svg>
        {demo.views.length > 1 ? (
          <div className="absolute right-3 top-3 flex rounded-full bg-bg/80 p-0.5 text-xs" role="group" aria-label="Camera angle">
            {demo.views.map((v, i) => (
              <button key={v.label} type="button" onClick={() => setViewIdx(i)} aria-pressed={i === viewIdx}
                className={`min-h-8 rounded-full px-3 font-medium ${i === viewIdx ? 'bg-raised text-ink' : 'text-muted'}`}>{v.label}</button>
            ))}
          </div>
        ) : (
          <span className="absolute right-3 top-3 rounded-full bg-bg/80 px-3 py-1.5 text-xs text-muted">{view.label} view</span>
        )}
      </div>

      <div className="border-t border-hair px-4 pb-4 pt-3">
        <div className="flex items-baseline justify-between gap-3" aria-live="polite">
          <p className="text-sm font-medium text-ink">{phaseText}</p>
          {phaseSecs ? <p className="shrink-0 text-xs tabular-nums text-muted">{phaseSecs}</p> : null}
        </div>
        <input type="range" min={0} max={1000} aria-label="Scrub through the movement"
          value={Math.round(t * 1000)}
          onChange={(e) => { setPlaying(false); setScrub(Number(e.target.value) / 1000); }}
          className="demo-range mt-3 w-full" />
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={() => { setScrub(null); setPlaying((p) => !p); }}
            aria-label={playing ? 'Pause' : 'Play'}
            className="grid size-11 place-items-center rounded-full bg-lime text-bg">
            <Icon name={playing ? 'pause' : 'play'} size={20} />
          </button>
          <button type="button" onClick={() => { setScrub(null); setClock(0); setPlaying(true); }} aria-label="Replay from the start"
            className="grid size-11 place-items-center rounded-full bg-raised text-ink">
            <Icon name="replay" size={20} />
          </button>
          <div className="ml-auto flex gap-1.5">
            <button type="button" onClick={() => goTo(0)} className="min-h-11 rounded-full bg-raised px-3.5 text-sm text-ink">Start</button>
            <button type="button" onClick={() => goTo(1)} className="min-h-11 rounded-full bg-raised px-3.5 text-sm text-ink">Finish</button>
            <button type="button" onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))} aria-label={`${speed === 1 ? '1×' : '½×'} speed`}
              className="min-h-11 min-w-12 rounded-full bg-raised px-3 text-sm tabular-nums text-ink">{speed === 1 ? '1×' : '½×'}</button>
          </div>
        </div>
        {compact ? null : <>
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Muscles worked">
          {muscles.map(({ z, p }) => (
            <li key={z} className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-ink">
              <span aria-hidden className={`size-2 rounded-full ${p ? 'bg-lime' : 'bg-lime/40'}`} />
              {ZONE_INFO[z].name}<span className="sr-only">{p ? ' (main)' : ' (helping)'}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted"><span className="text-lime">●</span> Main muscle · <span className="text-lime/50">●</span> Helping</p>
        </>}
      </div>
    </div>
  );
}
