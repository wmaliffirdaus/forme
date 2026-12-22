// The 3D figure with its controls. Falls back to pictures where 3D is not available, and says so.
import { useEffect, useRef, useState } from 'react';
import { REGIONS, type Region, type Shape } from '../domain/direction';
import type { Sex } from '../domain/types';
import { loadFigure } from './data';
import type { Viewer } from './viewer';

const STILLS = import.meta.glob<string>('./stills/*.webp', { eager: true, query: '?url', import: 'default' });
const VIEWS = [{ label: 'Front', angle: 0 }, { label: 'Side', angle: -Math.PI / 2 }, { label: 'Back', angle: Math.PI }];
const BEHIND: Region[] = ['Back', 'Glutes'];
const FACING: Region[] = ['Chest', 'Core'];

export type FigureState = 'loading' | 'ready' | 'pictures' | 'failed';

function hasWebGL(): boolean {
  try { return typeof DecompressionStream !== 'undefined' && !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

/** One finger or the mouse turns, two fingers zoom, arrow keys turn. Vertical swipes still scroll the page. */
function controls(el: HTMLElement, v: Viewer, used: () => void): () => void {
  const points = new Map<number, { x: number; y: number }>();
  let last = 0;
  let gap = 0;
  const off = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(type: K, f: (e: HTMLElementEventMap[K]) => void, passive = true) => el.addEventListener(type, f, { signal: off.signal, passive });
  on('pointerdown', (e) => { points.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); last = 0; gap = 0; });
  on('pointermove', (e) => {
    const p = points.get(e.pointerId);
    if (!p) return;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    used();
    if (points.size === 2) {
      const [a, b] = [...points.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (gap) v.zoomBy(d / gap);
      gap = d;
      return;
    }
    last = (e.clientX - p.x) * 0.011;
    v.rotate(last, e.pointerType === 'mouse' ? (e.clientY - p.y) * 0.004 : 0);
  });
  const up = (e: PointerEvent) => { if (points.delete(e.pointerId) && !points.size && e.type === 'pointerup') v.fling(last); };
  on('pointerup', up);
  on('pointercancel', up);
  on('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, false);
  on('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); v.zoomBy(1 - e.deltaY * 0.01); } }, false);
  on('keydown', (e) => {
    const turn = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key];
    if (turn) { e.preventDefault(); used(); v.rotate(turn); } else if (e.key === '+' || e.key === '=') v.zoomBy(1.15); else if (e.key === '-') v.zoomBy(0.87);
  }, false);
  return () => off.abort();
}

export function Figure3D({ sex, shape, lit, label, onState }: { sex: Sex; shape: Shape; lit: Region[]; label: string; onState?: (s: FigureState) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const shown = useRef(shape);
  const [state, setState] = useState<FigureState>('loading');
  const [made, setMade] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [hint, setHint] = useState(true);
  const [view, setView] = useState(0);
  shown.current = shape;

  useEffect(() => onState?.(state), [state, onState]);

  useEffect(() => {
    if (!hasWebGL()) { setState('pictures'); return; }
    let gone = false;
    let stop = () => {};
    setState('loading');
    import('./viewer').then(({ createViewer }) => {
      if (gone || !host.current) return;
      const el = host.current;
      let v: Viewer;
      try { v = createViewer(el); } catch { setState('pictures'); return; }
      viewer.current = v;
      const release = controls(el, v, () => setHint(false));
      const size = new ResizeObserver(() => v.resize());
      size.observe(el);
      stop = () => { release(); size.disconnect(); v.dispose(); viewer.current = null; };
      setMade((n) => n + 1);
    }).catch(() => { if (!gone) setState('failed'); });
    return () => { gone = true; stop(); };
  }, [attempt]);

  useEffect(() => {
    if (!viewer.current) return;
    let gone = false;
    loadFigure(sex).then((data) => {
      if (gone || !viewer.current) return;
      viewer.current.setFigure(data, shown.current);
      setState('ready');
    }).catch(() => { if (!gone) setState('failed'); });
    return () => { gone = true; };
  }, [sex, made]);

  useEffect(() => { viewer.current?.setShape(shape); }, [shape]);

  const litKey = lit.join();
  const before = useRef<Region[]>([]);
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.highlight(lit.map((r) => REGIONS.indexOf(r)));
    const added = lit.find((r) => !before.current.includes(r));
    before.current = lit;
    if (added && BEHIND.includes(added)) v.turnTo(2.7);
    else if (added && FACING.includes(added)) v.turnTo(-0.35);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [litKey, made]);

  const pictures = state === 'pictures';
  return (
    <div className="relative h-[min(56dvh,480px)] min-h-[340px] overflow-hidden bg-[radial-gradient(ellipse_70%_55%_at_50%_48%,#1d1d21,transparent_75%)]">
      {pictures ? (
        <img src={STILLS[`./stills/${sex}-${shape}-${VIEWS[view]!.label.toLowerCase()}.webp`]} alt={`${label}, ${VIEWS[view]!.label.toLowerCase()} view`} className="h-full w-full object-contain" />
      ) : (
        <div ref={host} role="img" tabIndex={0} aria-label={`3D figure: ${label}. Use the left and right arrow keys to turn it.`}
          className={`h-full w-full cursor-grab touch-pan-y -outline-offset-4 active:cursor-grabbing ${state === 'ready' ? '' : 'invisible'}`} />
      )}
      {state === 'loading' && <p role="status" className="absolute inset-0 grid place-items-center text-sm text-muted">Loading the 3D figure…</p>}
      {state === 'failed' && (
        <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 px-10 text-center text-sm text-muted">
          <p>The 3D figure did not load. It needs the internet once, then it works offline.</p>
          <button type="button" className="h-11 rounded-full border border-control px-5 font-semibold text-ink" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </div>
      )}
      {(state === 'ready' || pictures) && (
        <>
          <div role="group" aria-label="View" className="absolute right-4 top-1/2 flex -translate-y-1/2 flex-col gap-2">
            {VIEWS.map((x, i) => (
              <button key={x.label} type="button" aria-pressed={pictures ? view === i : undefined} onClick={() => { setView(i); viewer.current?.turnTo(x.angle); }}
                className={`h-11 w-[52px] rounded-[14px] border bg-surface/80 text-xs hover:text-ink ${pictures && view === i ? 'border-lime text-ink' : 'border-line text-muted'}`}>{x.label}</button>
            ))}
          </div>
          {pictures ? <p className="absolute inset-x-6 bottom-1 text-center text-xs text-muted">This device cannot show 3D, so these are pictures.</p>
            : <p className={`pointer-events-none absolute inset-x-0 bottom-1 text-center text-xs text-muted transition-opacity ${hint ? '' : 'opacity-0'}`}>Drag to turn. Pinch to zoom.</p>}
        </>
      )}
    </div>
  );
}
