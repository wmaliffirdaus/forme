// Draws one frame of a demonstration: equipment, figure and the muscles at
// work. Pure SVG, no images, so it works offline and stays sharp.
import type { ReactNode } from 'react';
import type { Joints, Vec } from './rig';
import { SEG, add, dir, dist, lerpV, scale } from './rig';
import type { Prop } from './specs';
import type { Zone } from './muscles';

const C = {
  paper: '#151517', // the card behind the figure
  outline: '#d4d4d8',
  outlineFar: '#6e6e75',
  lime: '#c5e86c',
  limeSoft: '#5d6b3a',
  equipFill: '#2a2a2f',
  equipLine: '#7d7d85',
  frame: '#45454c',
  floor: '#26262a'
};

function mix(a: string, b: string, k: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

type Tone = 'near' | 'far';
interface Ink { body: string; line: string; primary: string; secondary: string }
const INK: Record<Tone, Ink> = {
  near: { body: C.paper, line: C.outline, primary: C.lime, secondary: C.limeSoft },
  far: { body: C.paper, line: C.outlineFar, primary: mix(C.paper, C.lime, 0.55), secondary: mix(C.paper, C.lime, 0.22) }
};

/**
 * Line-art drawing: the parts are stroked, then filled again on top, so only
 * the outer outline of their union shows (the FORME anatomical style).
 */
function Lined({ line, children }: { line: string; children: ReactNode }) {
  return <><g stroke={line} strokeWidth={1.7} strokeLinejoin="round">{children}</g><g>{children}</g></>;
}

const f = (n: number) => n.toFixed(2);

/** A limb segment: two circles joined by their outer tangents. */
function Capsule({ a, b, ra, rb, fill }: { a: Vec; b: Vec; ra: number; rb: number; fill: string }) {
  const d = dist(a, b);
  if (d < 0.5) return <circle cx={f(a[0])} cy={f(a[1])} r={f(Math.max(ra, rb))} fill={fill} />;
  const u: Vec = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  const n: Vec = [-u[1], u[0]];
  const s = Math.max(-1, Math.min(1, (ra - rb) / d));
  const c = Math.sqrt(1 - s * s);
  const n1: Vec = [u[0] * s + n[0] * c, u[1] * s + n[1] * c];
  const n2: Vec = [u[0] * s - n[0] * c, u[1] * s - n[1] * c];
  const p: Vec[] = [add(a, scale(n1, ra)), add(b, scale(n1, rb)), add(b, scale(n2, rb)), add(a, scale(n2, ra))];
  return (
    <g fill={fill}>
      <path d={`M${p.map((q) => `${f(q[0])} ${f(q[1])}`).join(' L')}Z`} />
      <circle cx={f(a[0])} cy={f(a[1])} r={f(ra)} />
      <circle cx={f(b[0])} cy={f(b[1])} r={f(rb)} />
    </g>
  );
}

/** A muscle patch along one side of a segment. side: +1 front, -1 back, 0 centre. */
function Patch({ a, b, r, side, from, to, fill }: { a: Vec; b: Vec; r: number; side: number; from: number; to: number; fill: string }) {
  const d = dist(a, b) || 1;
  const u: Vec = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  const front: Vec = [u[1], -u[0]]; // anatomical front for a right-facing figure
  const off = scale(front, side * r * 0.38);
  return <Capsule a={add(lerpV(a, b, from), off)} b={add(lerpV(a, b, to), off)} ra={r * 0.62} rb={r * 0.5} fill={fill} />;
}

/** Smooth closed path through points (Catmull-Rom to Bézier). */
function smooth(pts: Vec[]): string {
  const n = pts.length;
  const at = (i: number): Vec => pts[((i % n) + n) % n]!;
  let d = `M${f(at(0)[0])} ${f(at(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1: Vec = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Vec = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + 'Z';
}

// Side-view torso outline in the trunk's own frame: [forward, up] from the hip joint.
const TORSO: Vec[] = [
  [0, -7], [-7, -6], [-11, 3], [-9.5, 15], [-8, 24], [-9, 36], [-8.5, 46], [-5, 53],
  [2, 55], [7, 51], [11.5, 42], [11, 33], [8.5, 25], [8, 15], [9, 5], [6, -3]
];
// Muscle areas on the torso, same frame: [forward, up, rx, ry]
const TORSO_ZONES: Partial<Record<Zone, [number, number, number, number]>> = {
  chest: [7, 40, 4.6, 7.5],
  abs: [6.2, 17, 3.2, 10],
  obliques: [3, 18, 3.5, 8],
  lats: [-5.2, 34, 3.6, 10.5],
  upperBack: [-5.5, 46, 3.2, 5],
  traps: [-3, 52, 3.5, 3],
  lowerBack: [-6.5, 20, 2.8, 6],
  glutes: [-6.5, 3, 5, 7]
};

export interface FigureProps {
  j: Joints;
  view: 'Side' | 'Front';
  props: Prop[];
  primary: Zone[];
  secondary: Zone[];
  box: [number, number, number, number];
}

export function Figure({ j, view, props, primary, secondary, box }: FigureProps) {
  const zoneInk = (z: Zone, tone: Tone): string | null =>
    primary.includes(z) ? INK[tone].primary : secondary.includes(z) ? INK[tone].secondary : null;
  const back = props.filter((p) => p.kind === 'shape' && p.layer !== 'front');
  const front = props.filter((p) => p.kind === 'shape' && p.layer === 'front');
  const has = (k: Prop['kind']) => props.find((p) => p.kind === k);

  const arm = (tone: Tone, sh: Vec, el: Vec, wr: Vec, frontView = false) => {
    const ink = INK[tone];
    const side = frontView ? 0 : 1;
    const zs: [Zone, number][] = frontView ? [] : [['biceps', 1], ['triceps', -1]];
    const body = <>
        <Capsule a={sh} b={el} ra={4.7} rb={3.7} fill={ink.body} />
        <Capsule a={el} b={wr} ra={3.6} rb={2.6} fill={ink.body} />
        <circle cx={f(wr[0])} cy={f(wr[1])} r={3.1} fill={ink.body} />
      </>;
    return (
      <g>
        <Lined line={ink.line}>{body}</Lined>
        {zs.map(([z, s]) => { const c = zoneInk(z, tone); return c ? <Patch key={z} a={sh} b={el} r={4.3} side={s * side} from={0.25} to={0.8} fill={c} /> : null; })}
        {frontView && (zoneInk('biceps', tone) || zoneInk('triceps', tone)) ? <Patch a={sh} b={el} r={4.3} side={0} from={0.25} to={0.8} fill={(zoneInk('biceps', tone) || zoneInk('triceps', tone))!} /> : null}
        {zoneInk('forearms', tone) ? <Patch a={el} b={wr} r={3.4} side={0} from={0.1} to={0.6} fill={zoneInk('forearms', tone)!} /> : null}
      </g>
    );
  };

  const delts = (tone: Tone, sh: Vec, fwd: Vec) => {
    const all: [Zone, number][] = [['rearDelts', -1], ['sideDelts', 0], ['frontDelts', 1]];
    // From the front the rear deltoid is hidden; main muscles are drawn last so they stay on top.
    const parts = all
      .filter(([z]) => view === 'Side' || z !== 'rearDelts')
      .sort(([a], [b]) => Number(primary.includes(a)) - Number(primary.includes(b)));
    return parts.map(([z, s]) => {
      const c = zoneInk(z, tone);
      if (!c) return null;
      const p = view === 'Front' ? sh : add(sh, scale(fwd, s * 2.4));
      return <circle key={z} cx={f(p[0])} cy={f(p[1])} r={view === 'Front' ? 5.6 : 4.4} fill={c} />;
    });
  };

  const leg = (tone: Tone, hip: Vec, knee: Vec, ankle: Vec, foot: number, frontView = false) => {
    const ink = INK[tone];
    const zs: [Zone, number, number, number, 'thigh' | 'shank'][] = frontView
      ? [['quads', 0, 0.18, 0.82, 'thigh'], ['adductors', 0, 0.1, 0.5, 'thigh']]
      : [['quads', 1, 0.18, 0.85, 'thigh'], ['hamstrings', -1, 0.18, 0.85, 'thigh'], ['calves', -1, 0.15, 0.55, 'shank']];
    let fa: Vec, fb: Vec;
    if (frontView) { fa = ankle; fb = add(ankle, [0, 5]); }
    else {
      const fd = dir(foot), dn = dir(foot + 90);
      fa = add(ankle, add(scale(fd, -SEG.heel), scale(dn, 4.2)));
      fb = add(ankle, add(scale(fd, SEG.toe - 2), scale(dn, SEG.ankleH - 2.6)));
    }
    return (
      <g>
        <Lined line={ink.line}>
          <Capsule a={hip} b={knee} ra={8} rb={5.2} fill={ink.body} />
          <Capsule a={knee} b={ankle} ra={5.2} rb={3.4} fill={ink.body} />
          <Capsule a={fa} b={fb} ra={frontView ? 3.6 : 3.8} rb={frontView ? 3.2 : 2.4} fill={ink.body} />
        </Lined>
        {zs.map(([z, s, a, b, seg]) => {
          const c = zoneInk(z, tone);
          if (!c) return null;
          if (frontView && z === 'adductors') {
            // inner thigh: the side towards the body's midline
            const inner = hip[0] < j.hip[0] ? 1 : -1;
            return <Capsule key={z} a={add(lerpV(hip, knee, a), [inner * 3.6, 0])} b={add(lerpV(hip, knee, b), [inner * 2.4, 0])} ra={3} rb={2.2} fill={c} />;
          }
          return seg === 'thigh'
            ? <Patch key={z} a={hip} b={knee} r={7} side={s} from={a} to={b} fill={c} />
            : <Patch key={z} a={knee} b={ankle} r={5.4} side={s} from={a} to={b} fill={c} />;
        })}
      </g>
    );
  };

  const fwd = dir(j.trunk + 90);
  const up = dir(j.trunk);
  const local = (p: Vec): Vec => add(j.hip, add(scale(fwd, p[0]), scale(up, p[1])));

  const handProps = (which: 'near' | 'far') => props.map((p, i) => {
    if (p.kind === 'dumbbell' && (p.hand === which || p.hand === 'both')) {
      const w = which === 'near' ? j.wrist : j.wristFar;
      if (p.grip === 'neutral' && view === 'Side') {
        // Handle seen lengthwise, at right angles to the forearm.
        const el = which === 'near' ? j.elbow : j.elbowFar;
        const d = dist(el, w) || 1;
        const n: Vec = [-(w[1] - el[1]) / d, (w[0] - el[0]) / d];
        const a = add(w, scale(n, 9)), b = add(w, scale(n, -9));
        const plate = (c: Vec) => <rect x={f(c[0] - 3.5)} y={f(c[1] - 3.5)} width={7} height={7} rx={1.6} transform={`rotate(${f((Math.atan2(n[1], n[0]) * 180) / Math.PI)} ${f(c[0])} ${f(c[1])})`} />;
        return <g key={i} fill={C.equipFill} stroke={C.equipLine} strokeWidth={1.1}><line x1={f(a[0])} y1={f(a[1])} x2={f(b[0])} y2={f(b[1])} strokeWidth={2.2} />{plate(a)}{plate(b)}</g>;
      }
      return <g key={i}><circle cx={f(w[0])} cy={f(w[1])} r={6.6} fill={C.equipFill} stroke={C.equipLine} strokeWidth={1.1} /><circle cx={f(w[0])} cy={f(w[1])} r={2} fill={C.equipLine} /></g>;
    }
    return null;
  });

  const barbell = has('barbell') ? (() => {
    if (view === 'Front') {
      const c = lerpV(j.wrist, j.wristFar, 0.5);
      return (
        <g stroke={C.equipLine} strokeWidth={1.1} fill={C.equipFill}>
          <line x1={f(c[0] - 105)} y1={f(c[1])} x2={f(c[0] + 105)} y2={f(c[1])} strokeWidth={2.2} />
          <rect x={f(c[0] - 98)} y={f(c[1] - 22)} width={6} height={44} rx={1.5} />
          <rect x={f(c[0] + 92)} y={f(c[1] - 22)} width={6} height={44} rx={1.5} />
        </g>
      );
    }
    // Side view: the near plate, outline only so the lifter stays visible behind it.
    return (
      <g stroke={C.equipLine} strokeWidth={1.1}>
        <circle cx={f(j.wrist[0])} cy={f(j.wrist[1])} r={22.5} fill="none" strokeOpacity={0.7} />
        <circle cx={f(j.wrist[0])} cy={f(j.wrist[1])} r={2.6} fill={C.equipFill} />
      </g>
    );
  })() : null;

  const rollers = props.map((p, i) => {
    if (p.kind === 'roller') {
      let c: Vec;
      if (p.at === 'shoulder') c = add(j.shoulder, add(scale(dir(j.trunk), 11), scale(dir(j.trunk + 90), -3)));
      else {
        const d = dist(j.knee, j.ankle) || 1;
        const u: Vec = [(j.ankle[0] - j.knee[0]) / d, (j.ankle[1] - j.knee[1]) / d];
        c = add(lerpV(j.knee, j.ankle, 0.9), scale([u[1], -u[0]], (p.side ?? 1) * 9));
      }
      return (
        <g key={i}>
          {p.pivot ? <line x1={p.pivot[0]} y1={p.pivot[1]} x2={f(c[0])} y2={f(c[1])} stroke={C.frame} strokeWidth={2.4} strokeLinecap="round" /> : null}
          <circle cx={f(c[0])} cy={f(c[1])} r={5.2} fill={C.equipFill} stroke={C.equipLine} strokeWidth={1.1} />
        </g>
      );
    }
    if (p.kind === 'kneePad') {
      const c = add(lerpV(j.knee, j.ankle, 0.3), [0, 8.5]);
      return (
        <g key={i}>
          <line x1={p.pivot[0]} y1={p.pivot[1]} x2={f(c[0])} y2={f(c[1])} stroke={C.frame} strokeWidth={2.4} strokeLinecap="round" />
          <rect x={f(c[0] - 15)} y={f(c[1] - 2.5)} width={30} height={6} rx={2} fill={C.equipFill} stroke={C.equipLine} strokeWidth={1.1} />
        </g>
      );
    }
    return null;
  });

  const goblet = has('goblet') ? (() => {
    const c = view === 'Front' ? lerpV(j.wrist, j.wristFar, 0.5) : j.wrist;
    const top: Vec = add(c, [0, -6]);
    const bot: Vec = add(c, [0, 14]);
    return (
      <g stroke={C.equipLine} strokeWidth={1.1} fill={C.equipFill}>
        <line x1={f(top[0])} y1={f(top[1])} x2={f(bot[0])} y2={f(bot[1])} strokeWidth={2.4} />
        <rect x={f(top[0] - 7)} y={f(top[1] - 4)} width={14} height={5} rx={1.2} />
        <rect x={f(bot[0] - 7)} y={f(bot[1] - 1)} width={14} height={5} rx={1.2} />
      </g>
    );
  })() : null;

  const platform = props.map((p, i) => {
    if (p.kind !== 'platform') return null;
    const dn = dir(j.foot + 90); // towards the plate
    const along = dir(j.foot);
    const c = add(j.ankle, add(scale(dn, SEG.ankleH + 1.5), scale(along, 6)));
    const a = add(c, scale(along, p.length / 2));
    const b = add(c, scale(along, -p.length / 2));
    const plate = [add(a, scale(dn, 0)), add(b, scale(dn, 0)), add(b, scale(dn, 4)), add(a, scale(dn, 4))];
    let carriage: ReactNode = null;
    if (p.rail) {
      const [r0, r1] = p.rail;
      const L = dist(r0, r1), ru: Vec = [(r1[0] - r0[0]) / L, (r1[1] - r0[1]) / L];
      const back = add(c, scale(dn, 4));
      const k = (back[0] - r0[0]) * ru[0] + (back[1] - r0[1]) * ru[1];
      const onRail = add(r0, scale(ru, k));
      carriage = <g stroke={C.frame} strokeWidth={2.4}><line x1={f(back[0])} y1={f(back[1])} x2={f(onRail[0])} y2={f(onRail[1])} /><rect x={f(onRail[0] - 4)} y={f(onRail[1] - 4)} width={8} height={8} fill={C.equipFill} transform={`rotate(-45 ${f(onRail[0])} ${f(onRail[1])})`} /></g>;
    }
    return <g key={i}>{carriage}<path d={`M${plate.map((q) => `${f(q[0])} ${f(q[1])}`).join(' L')}Z`} fill={C.equipFill} stroke={C.equipLine} strokeWidth={1.1} /></g>;
  });

  const cable = props.map((p, i) => {
    if (p.kind !== 'cable') return null;
    const ends: [Vec, Vec][] = [[p.from, p.to === 'ankle' ? j.ankle : p.to === 'hands' ? lerpV(j.wrist, j.wristFar, 0.5) : j.wrist]];
    if (p.hand === 'both' && view === 'Front') ends.push([[2 * j.hip[0] - p.from[0], p.from[1]], j.wristFar]);
    return (
      <g key={i}>
        {ends.map(([a, b], k) => (
          <g key={k}>
            <line x1={f(a[0])} y1={f(a[1])} x2={f(b[0])} y2={f(b[1])} stroke={p.lever ? C.frame : C.equipLine} strokeWidth={p.lever ? 3 : 0.8} strokeLinecap="round" />
            {p.lever ? <circle cx={f(b[0])} cy={f(b[1])} r={3.2} fill={C.equipFill} stroke={C.equipLine} strokeWidth={1.1} /> : null}
          </g>
        ))}
      </g>
    );
  });
  const barProp = has('bar');
  const bar = barProp ? (view === 'Front'
    ? <line x1={f(j.wristFar[0] - 10)} y1={f(j.wristFar[1])} x2={f(j.wrist[0] + 10)} y2={f(j.wrist[1])} stroke={C.equipLine} strokeWidth={2.4} strokeLinecap="round" />
    : <circle cx={f(j.wrist[0])} cy={f(j.wrist[1])} r={2.6} fill={C.equipFill} stroke={C.equipLine} strokeWidth={1.1} />) : null;

  const floor = has('floor') ? <line x1={box[0]} y1={0.6} x2={box[0] + box[2]} y2={0.6} stroke={C.floor} strokeWidth={1.2} /> : null;
  const shapes = (list: Prop[]) => list.map((p, i) => p.kind === 'shape'
    ? <path key={i} d={p.d} fill={p.solid ? C.equipFill : 'none'} stroke={p.solid ? C.equipLine : C.frame} strokeWidth={p.solid ? 1.1 : 2.4} strokeLinejoin="round" strokeLinecap="round" />
    : null);

  const headShape = (
    <g fill={C.paper}>
      <ellipse cx={f(j.head[0])} cy={f(j.head[1])} rx={SEG.headR * 0.92} ry={SEG.headR} transform={view === 'Side' ? `rotate(${f(j.trunk)} ${f(j.head[0])} ${f(j.head[1])})` : undefined} />
      {view === 'Side' ? (() => { const n = add(j.head, scale(dir(j.trunk + 90 + 8), SEG.headR * 0.86)); return <circle cx={f(n[0])} cy={f(n[1])} r={2.2} />; })() : null}
    </g>
  );
  const head = <Lined line={C.outline}>{headShape}</Lined>;

  if (view === 'Front') {
    const sL = j.shoulderL!, sR = j.shoulderR!, hL = j.hipL!, hR = j.hipR!;
    const neckBase: Vec = [j.hip[0], sR[1] - 2];
    const torso: Vec[] = [
      add(sL, [-2, -3]), add(neckBase, [-6, -4]), add(neckBase, [6, -4]), add(sR, [2, -3]), add(sR, [1, 8]),
      [sR[0] - 5, sR[1] + 24], [hR[0] + 4, hR[1] - 8], add(hR, [5, 3]), [j.hip[0], hR[1] + 8],
      add(hL, [-5, 3]), [hL[0] - 4, hL[1] - 8], [sL[0] + 5, sL[1] + 24], add(sL, [-1, 8])
    ];
    const zC = (z: Zone) => zoneInk(z, 'near');
    return (
      <g>
        {floor}{shapes(back)}
        {leg('near', hL, j.kneeFar, j.ankleFar, 180, true)}
        {leg('near', hR, j.knee, j.ankle, 180, true)}
        <Lined line={C.outline}>
          <path d={smooth(torso)} fill={C.paper} />
          <Capsule a={neckBase} b={j.head} ra={4.6} rb={4.6} fill={C.paper} />
        </Lined>
        {zC('chest') ? <g fill={zC('chest')!}><ellipse cx={f(j.hip[0] - 8)} cy={f(sR[1] + 10)} rx={7.5} ry={5.5} /><ellipse cx={f(j.hip[0] + 8)} cy={f(sR[1] + 10)} rx={7.5} ry={5.5} /></g> : null}
        {zC('lats') ? <g fill={zC('lats')!}><ellipse cx={f(sL[0] + 6)} cy={f(sR[1] + 22)} rx={3.6} ry={10} /><ellipse cx={f(sR[0] - 6)} cy={f(sR[1] + 22)} rx={3.6} ry={10} /></g> : null}
        {zC('obliques') ? <g fill={zC('obliques')!}><ellipse cx={f(j.hip[0] - 11)} cy={f(sR[1] + 34)} rx={3.4} ry={8} /><ellipse cx={f(j.hip[0] + 11)} cy={f(sR[1] + 34)} rx={3.4} ry={8} /></g> : null}
        {zC('abs') ? <rect x={f(j.hip[0] - 5)} y={f(sR[1] + 18)} width={10} height={22} rx={4} fill={zC('abs')!} /> : null}
        {zC('traps') ? <path d={`M${f(neckBase[0] - 4)} ${f(neckBase[1] - 7)} L${f(sL[0] + 4)} ${f(sL[1] - 2)} L${f(neckBase[0])} ${f(neckBase[1] + 4)} L${f(sR[0] - 4)} ${f(sR[1] - 2)} L${f(neckBase[0] + 4)} ${f(neckBase[1] - 7)}Z`} fill={zC('traps')!} /> : null}
        {head}
        {arm('near', sL, j.elbowFar, j.wristFar, true)}
        {arm('near', sR, j.elbow, j.wrist, true)}
        {delts('near', sL, fwd)}{delts('near', sR, fwd)}
        {handProps('far')}{handProps('near')}
        {cable}{rollers}{goblet}{bar}{barbell}{shapes(front)}
      </g>
    );
  }

  const off: Vec = [-2.2, -1.2]; // far limbs sit slightly behind the near ones
  const o = (p: Vec) => add(p, off);
  return (
    <g>
      {floor}{shapes(back)}{cable}{platform}
      {arm('far', o(j.shoulder), o(j.elbowFar), o(j.wristFar))}
      {handProps('far')}
      {leg('far', o(j.hip), o(j.kneeFar), o(j.ankleFar), j.footFar)}
      <Lined line={C.outline}>
        <Capsule a={local([1, 48])} b={j.head} ra={4.6} rb={4.6} fill={C.paper} />
        <path d={smooth(TORSO.map(local))} fill={C.paper} />
        {headShape}
      </Lined>
      {(Object.keys(TORSO_ZONES) as Zone[]).map((z) => {
        const c = zoneInk(z, 'near');
        const e = TORSO_ZONES[z];
        if (!c || !e) return null;
        const p = local([e[0], e[1]]);
        return <ellipse key={z} cx={f(p[0])} cy={f(p[1])} rx={e[2]} ry={e[3]} fill={c} transform={`rotate(${f(j.trunk)} ${f(p[0])} ${f(p[1])})`} />;
      })}
      {leg('near', j.hip, j.knee, j.ankle, j.foot)}
      {shapes(front)}
      {arm('near', j.shoulder, j.elbow, j.wrist)}
      {delts('near', j.shoulder, fwd)}
      {handProps('near')}{goblet}{bar}{rollers}{barbell}
    </g>
  );
}
