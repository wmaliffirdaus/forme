// The FORME anatomical figure with the muscles an exercise trains: main
// muscles in solid lime, helping muscles in light lime, everything else as
// plain line art. Front, side and back views; tap a muscle for its name.
import { useState } from 'react';
import { ANATOMY, mirrorP, type AnatomyView, type P, type ViewName } from './anatomy';
import { ZONE_INFO, type MuscleUse, type Zone } from './muscles';
import { closedPath, openPath } from './paths';

export const LINE = { outline: '#d4d4d8', detail: '#55555c', lime: '#c5e86c', limeSoft: '#5d6b3a' };

const ARM_ZONES: Zone[] = ['biceps', 'brachialis', 'triceps', 'forearms', 'frontDelts', 'sideDelts', 'rearDelts'];

/** Which view shows most of the main muscles. */
export function bestView(use: MuscleUse): ViewName {
  const score = (v: ViewName) => {
    const zs = new Set(ANATOMY[v].regions.map((r) => r.zone));
    return use.primary.filter((z) => zs.has(z)).length * 2 + use.secondary.filter((z) => zs.has(z)).length;
  };
  const front = score('Front'), back = score('Back');
  return back > front ? 'Back' : 'Front';
}

function Body({ view, use, paper, selected, onSelect }: {
  view: AnatomyView; use: MuscleUse; paper: string; selected: Zone | null; onSelect(z: Zone): void;
}) {
  const both = (pts: P[]) => (view.mirror ? [pts, pts.map(mirrorP).reverse()] : [pts]);
  const role = (z: Zone) => (use.primary.includes(z) ? 'primary' : use.secondary.includes(z) ? 'secondary' : null);
  const isSide = !view.mirror;
  const armIdx = isSide ? view.parts.length - 1 : -1;

  const silhouette = (parts: P[][], withHead: boolean) => (
    <g>
      <g stroke={LINE.outline} strokeWidth={2.6} strokeLinejoin="round" fill={paper}>
        {parts.flatMap(both).map((p, i) => <path key={i} d={closedPath(p)} />)}
        {withHead ? <ellipse cx={view.head.cx} cy={view.head.cy} rx={view.head.rx} ry={view.head.ry} /> : null}
      </g>
      <g fill={paper}>
        {parts.flatMap(both).map((p, i) => <path key={i} d={closedPath(p)} />)}
        {withHead ? <ellipse cx={view.head.cx} cy={view.head.cy} rx={view.head.rx} ry={view.head.ry} /> : null}
      </g>
    </g>
  );

  const regions = (filter: (z: Zone) => boolean) => view.regions.filter((r) => filter(r.zone)).flatMap((r) =>
    both(r.pts).map((pts, i) => {
      const rl = role(r.zone);
      const fill = rl === 'primary' ? LINE.lime : rl === 'secondary' ? LINE.limeSoft : 'transparent';
      const sel = selected === r.zone;
      return (
        <path key={r.zone + i} d={closedPath(pts)} fill={fill}
          stroke={sel ? '#ffffff' : 'none'} strokeWidth={sel ? 1.4 : 0}
          onClick={() => onSelect(r.zone)} className="cursor-pointer" />
      );
    }));

  const details = view.details.flatMap((d) => both(d)).map((d, i) => (
    <path key={i} d={openPath(d)} fill="none" stroke={LINE.detail} strokeWidth={0.9} strokeLinecap="round" />
  ));

  // Face planes, as in a drawing mannequin.
  const face = isSide
    ? <path d={`M${view.head.cx + 19} ${view.head.cy + 2} L${view.head.cx + 22} ${view.head.cy + 8} L${view.head.cx + 16} ${view.head.cy + 10}`} fill="none" stroke={LINE.detail} strokeWidth={0.9} />
    : view === ANATOMY.Front
      ? <path d={`M${view.head.cx - 12} ${view.head.cy + 2} L${view.head.cx} ${view.head.cy - 4} L${view.head.cx + 12} ${view.head.cy + 2} M${view.head.cx} ${view.head.cy - 4} L${view.head.cx} ${view.head.cy + 16}`} fill="none" stroke={LINE.detail} strokeWidth={0.9} />
      : null;

  if (!isSide) {
    return <g>{silhouette(view.parts, true)}{regions(() => true)}{details}{face}</g>;
  }
  const bodyParts = view.parts.filter((_, i) => i !== armIdx);
  const arm = view.parts[armIdx]!;
  return (
    <g>
      {silhouette(bodyParts, true)}
      {regions((z) => !ARM_ZONES.includes(z))}
      {details.slice(3)}
      {silhouette([arm], false)}
      {regions((z) => ARM_ZONES.includes(z))}
      {details.slice(0, 3)}
      {face}
    </g>
  );
}

export function MuscleMap({ use, paper = '#151517', initial, size = 'md' }: { use: MuscleUse; paper?: string; initial?: ViewName; size?: 'sm' | 'md' }) {
  const [view, setView] = useState<ViewName>(initial ?? bestView(use));
  const [selected, setSelected] = useState<Zone | null>(null);
  const role = (z: Zone) => (use.primary.includes(z) ? 'Main muscle' : use.secondary.includes(z) ? 'Helping muscle' : 'Not trained in this exercise');
  const listed = [...use.primary, ...use.secondary];
  // Picking a muscle from the list turns the figure to a view where it shows.
  const pick = (z: Zone) => {
    setSelected(z);
    if (!ANATOMY[view].regions.some((r) => r.zone === z)) {
      setView((['Front', 'Back', 'Side'] as ViewName[]).find((v) => ANATOMY[v].regions.some((r) => r.zone === z)) ?? view);
    }
  };

  return (
    <div>
      <div className="flex justify-center">
        <div className="flex rounded-full bg-bg p-0.5 text-sm" role="group" aria-label="View">
          {(['Front', 'Side', 'Back'] as ViewName[]).map((v) => (
            <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)}
              className={`min-h-9 rounded-full px-4 font-medium ${v === view ? 'bg-raised text-ink' : 'text-muted'}`}>{v}</button>
          ))}
        </div>
      </div>
      <svg viewBox="26 4 148 490" className={`mx-auto mt-3 block w-auto max-w-full ${size === 'sm' ? 'h-[min(46vh,320px)]' : 'h-[min(62vh,440px)]'}`} role="img"
        aria-label={`Muscle map, ${view.toLowerCase()} view. Main: ${use.primary.map((z) => ZONE_INFO[z].name).join(', ') || 'none'}. Helping: ${use.secondary.map((z) => ZONE_INFO[z].name).join(', ') || 'none'}.`}>
        <Body view={ANATOMY[view]} use={use} paper={paper} selected={selected} onSelect={setSelected} />
      </svg>
      <p className="mt-2 min-h-10 text-center text-sm" aria-live="polite">
        {selected
          ? <><span className="font-medium text-ink">{ZONE_INFO[selected].name}</span> <span className="text-muted">· {ZONE_INFO[selected].latin} · {role(selected)}</span></>
          : <span className="text-muted">Tap a muscle to see its name</span>}
      </p>
      <ul className="mt-2 flex flex-wrap justify-center gap-1.5" aria-label="Muscles worked">
        {listed.map((z) => {
          const p = use.primary.includes(z);
          return (
            <li key={z}>
              <button type="button" onClick={() => pick(z)} aria-pressed={selected === z}
                className={`flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs ${selected === z ? 'border-ink text-ink' : 'border-line text-ink'}`}>
                <span aria-hidden className="size-2 rounded-full" style={{ background: p ? LINE.lime : LINE.limeSoft }} />
                {ZONE_INFO[z].name}<span className="sr-only">{p ? ', main muscle' : ', helping muscle'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex justify-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: LINE.lime }} />Main</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: LINE.limeSoft }} />Helping</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm border border-muted" />Not used</span>
      </p>
    </div>
  );
}
