// Where the body must touch or clear the equipment, in millimetres. Used to
// fit both figures (fit.ts) and to test the result (tests/demo3d.test.ts).
// A small negative gap is skin or fabric pressed into a soft pad.
import { D, V, solve, skin, type Joints, type Mesh, type Rig, type Vec } from '../../src/demo3d/body';
import { rollerAt } from '../../src/demo3d/gear';
import { poseOf } from '../../src/demo3d/moves';

type P = [number, number, number, number];
export interface Body {
  J: Joints;
  /** Lowest point of a body part, above height y. */
  low: (part: RegExp, y?: number, only?: (p: P) => boolean) => number;
  plane: (part: RegExp, at: Vec, normal: Vec) => number;
  /** Distance to a cylinder: middle, direction, half length, radius. */
  rod: (at: Vec, dir: Vec, half: number, r: number, part?: RegExp) => number;
  points: (part: RegExp) => P[];
  /** The same body at another moment. */
  when: (t: number) => Body;
}
export interface Contact { name: string; at: number[]; want: number; tol?: number; gap: (b: Body) => number; fit?: { key: string; from: number; to: number } }

const HAND = /wrist|finger|lowerarm/;
const TORSO = /root|spine|clavicle/;
const HIPS = /root|upperleg/;

export function bodyAt(rig: Rig, mesh: Mesh, slug: string, t: number, bad: string | null = null): Body {
  const { M, J } = solve(rig, poseOf(slug, t, bad, rig)), all = skin(rig, mesh, M), top = (i: number) => rig.m.bones[mesh.skinIndex[i * 4]!]!;
  const cache = new Map<string, P[]>();
  const points = (part: RegExp) => { let a = cache.get(part.source); if (!a) cache.set(part.source, (a = all.filter((p) => part.test(top(p[3]))))); return a; };
  const best = (ps: P[], f: (p: P) => number) => { let m = Infinity; for (const p of ps) { const v = f(p); if (v < m) m = v; } return m * 1000; };
  return {
    J, points, when: (x) => bodyAt(rig, mesh, slug, x, bad),
    low: (part, y = 0, only) => best(only ? points(part).filter(only) : points(part), (p) => p[1] - y),
    plane: (part, at, n) => best(points(part), (p) => (p[0] - at.x) * n.x + (p[1] - at.y) * n.y + (p[2] - at.z) * n.z),
    rod: (at, dir, half, r, part) => {
      const d = dir.clone().normalize();
      return best(part ? points(part) : all.filter((p) => !HAND.test(top(p[3]))), (p) => { const q = V(p[0] - at.x, p[1] - at.y, p[2] - at.z), k = q.dot(d); return Math.abs(k) > half ? Infinity : q.addScaledVector(d, -k).length() - r; });
    }
  };
}

const X = V(1, 0, 0);
const near = (x: number) => (p: P) => Math.abs(p[0]) < x;
const mid = (J: Joints) => J.grip.L.p.clone().add(J.grip.R.p).multiplyScalar(0.5);
const bar = (b: Body, half = 0.3, r = 0.0145) => b.rod(mid(b.J), X, half, r);
const bell = (b: Body, s: 'L' | 'R', part?: RegExp) => b.rod(b.J.grip[s].p, b.J.grip[s].axis, 0.145, 0.062, part);
const f = (key: string, from: number, to: number) => ({ key, from, to });
const ALL = [0, 0.25, 0.5, 0.75, 1];

const flatBench: Contact[] = [
  { name: 'hips on the bench', at: [1], want: -8, gap: (b) => b.low(HIPS, 0.44, (p) => near(0.14)(p) && p[2] < 0.3), fit: f('y', -0.08, 0.08) },
  { name: 'back on the bench', at: [1], want: -8, gap: (b) => b.low(/spine/, 0.44, near(0.14)), fit: f('tilt', -6, 12) },
  { name: 'head on the bench', at: [1], want: -3, tol: 5, gap: (b) => b.low(/head/, 0.44), fit: f('tuck', 0, 0.09) }
];
const chair = (top: number, zBack: number, angle: number, seat = true, depth = 0.36): Contact[] => {
  const n = V(0, Math.cos(angle * D), Math.sin(angle * D)), at = V(0, top, zBack);
  return [
    ...(seat ? [{ name: 'hips on the seat', at: [0], want: -12, gap: (b: Body) => b.low(HIPS, top, (p) => near(0.17)(p) && p[2] > zBack && p[2] < zBack + depth), fit: f('y', -0.05, 0.12) }] : []),
    { name: 'back on the pad', at: [0], want: -8, gap: (b) => b.plane(/spine|root/, at.clone().setY(top + (b.J.gear.seat ?? 0)), n), fit: f('z', -0.12, 0.2) }
  ];
};
const seatHeight = (top: number, zBack: number): Contact => ({ name: 'hips on the seat', at: [0], want: -12, gap: (b) => b.low(HIPS, top + b.J.gear.seat!, (p) => near(0.17)(p) && p[2] > zBack && p[2] < zBack + 0.36), fit: f('seat', -0.2, 0.25) });
const bellsClear = (part?: RegExp): Contact => ({ name: 'dumbbells clear of the body', at: [0], want: 6, gap: (b) => Math.min(bell(b, 'L', part), bell(b, 'R', part)), fit: f('out', -0.02, 0.5) });
const straight = (key: string, from: number, to: number, side: 'L' | 'R' = 'L', want = 11, at = 0): Contact => ({ name: 'arms straight', at: [at], want, tol: 3, gap: (b) => b.J.elbowAngle[side], fit: f(key, from, to) });
const nine = Array.from({ length: 9 }, (_, i) => i / 8), five = [0, 0.25, 0.5, 0.75, 1];
const belowKnee: Contact = { name: 'weight just below the knees', at: [1], want: -55, tol: 8, gap: (b) => (b.J.grip.L.p.y - b.J.at.kneeL!.y) * 1000, fit: f('lean', 60, 92) };

export const CONTACTS: Record<string, Contact[]> = {
  'barbell-bench-press': [...flatBench, { name: 'bar touches the chest', at: [1], want: 1, gap: bar, fit: f('chest', -0.12, 0.1) }],
  'dumbbell-bench-press': flatBench,
  'incline-dumbbell-press': [...chair(0.44, 0, 30), { name: 'head on the pad', at: [0], want: -3, tol: 5, gap: (b) => b.plane(/head/, V(0, 0.44, 0), V(0, Math.cos(30 * D), 0.5)), fit: f('tuck', 0, 0.09) }],
  'machine-chest-press': [{ name: 'handles level with mid-chest', at: [0], want: 0, tol: 5, gap: (b) => (b.J.chest.point(0, -0.14, 0).y - b.J.grip.L.p.y) * 1000, fit: f('y', -0.15, 0.2) }, seatHeight(0.5, -0.24), ...chair(0.5, -0.24, 85, false)],
  'cable-fly': [],
  'push-up': [straight('e0', -10, 10, 'L', 11), { name: 'chest just above the floor', at: [1], want: 35, gap: (b) => b.low(/spine|head|neck/), fit: f('e1', -8, 10) }],
  'lat-pulldown': [
    { name: 'hips on the seat', at: [0], want: -12, gap: (b) => b.low(/root|upperleg|spine/, 0.51, (p) => near(0.18)(p) && p[2] < 0.1), fit: f('y', -0.05, 0.15) },
    { name: 'pad on the thighs', at: [0], want: -4, gap: (b) => b.rod(V(0, 0.735 + b.J.gear.pad!, 0.3), X, 0.25, 0.056), fit: f('pad', -0.12, 0.15) }
  ],
  'seated-cable-row': [
    { name: 'hips on the bench', at: [0], want: -12, gap: (b) => b.low(HIPS, 0.4, (p) => near(0.15)(p) && p[2] < 0.38), fit: f('y', -0.08, 0.1) },
    { name: 'handle at the ribs', at: [1], want: 4, gap: (b) => b.rod(mid(b.J), V(0, 1, 0), 0.055, 0.03, TORSO), fit: f('grip', -0.08, 0.1) }
  ],
  'one-arm-dumbbell-row': [
    { name: 'knee on the bench', at: [0], want: -8, gap: (b) => b.low(/(upper|lower)leg0\d\.L/, 0.44), fit: f('y', -0.12, 0.12) },
    straight('lean', -14, 18, 'L', 13),
    { name: 'dumbbell clear of the body', at: [1], want: 8, gap: (b) => bell(b, 'R', /root|spine|leg/), fit: f('out', -0.05, 0.2) }
  ],
  'barbell-row': [{ name: 'bar at the ribs', at: [1], want: 3, gap: bar, fit: f('grip', -0.08, 0.12) }],
  'assisted-pull-up': [straight('y0', -0.2, 0.15), { name: 'chin over the handles', at: [1], want: 45, gap: (b) => (b.J.at.head!.y - 2.08) * 1000, fit: f('y1', -0.2, 0.2) }],
  'inverted-row': [{ name: 'heels on the floor', at: [0], want: 0, tol: 12, gap: (b) => b.low(/foot/), fit: f('heel', -0.05, 0.05) }, straight('e0', -8, 14), { name: 'chest at the bar', at: [1], want: 3, gap: bar, fit: f('e1', -14, 6) }],
  'seated-dumbbell-press': chair(0.45, -0.13, 84),
  'machine-shoulder-press': [{ name: 'handles just above the shoulders', at: [0], want: -45, tol: 5, gap: (b) => (b.J.chest.S.L.y - b.J.grip.L.p.y) * 1000, fit: f('y', -0.2, 0.2) }, seatHeight(0.5, -0.13), ...chair(0.5, -0.13, 84, false)],
  'lateral-raise': [{ ...bellsClear(), fit: f('out', -4, 20) }],
  'face-pull': [],
  'overhead-press': [{ name: 'bar on the upper chest', at: [0], want: 2, gap: bar, fit: f('grip', -0.1, 0.1) }],
  'dumbbell-curl': [{ ...bellsClear(/leg|root/), fit: f('front', -4, 34) }],
  'cable-curl': [],
  'hammer-curl': [bellsClear(/leg|root/)],
  'barbell-curl': [],
  'rope-pushdown': [],
  'overhead-dumbbell-extension': [...chair(0.45, -0.13, 86), { name: 'dumbbell clear of the head', at: [0], want: 30, tol: 26, gap: (b0) => Math.min(...[0.25, 0.5, 0.75, 1].map((t) => { const b = b0.when(t); return Math.min(60, b.rod(mid(b.J).add(V(0, -0.065, 0)), V(0, 1, 0), 0.145, 0.062, /head|neck|spine/)); })), fit: f('behind', 0, 0.14) }],
  'bench-dip': [
    straight('y0', -0.2, 0.12), { name: 'elbows at about 90°', at: [1], want: 88, tol: 3, gap: (b) => b.J.elbowAngle.L, fit: f('y1', -0.15, 0.15) },
    { name: 'back close to the bench', at: [1], want: 12, gap: (b) => { let m = Infinity; for (const p of b.points(/root|spine/)) if (p[1] > 0.33 && p[1] < 0.47) m = Math.min(m, p[2] + 0.08); return m * 1000; }, fit: f('z', -0.1, 0.15) }
  ],
  'goblet-squat': [{ name: 'dumbbell against the chest', at: [0], want: 2, gap: (b) => { const d = b.J.chest.dir(0, 1, 0.06).normalize(), c = b.J.chest.point(0, -0.19, b.J.gear.z!); return Math.min(b.rod(c.clone().addScaledVector(d, 0.1), d, 0.035, 0.062, TORSO), b.rod(c.clone().addScaledVector(d, -0.1), d, 0.035, 0.062, TORSO)); }, fit: f('z', -0.03, 0.08) }],
  'back-squat': [{ name: 'bar on the upper back', at: [0], want: -1, gap: bar, fit: f('bar', -0.06, 0.1) }],
  'leg-press': [...chair(0.35, -0.13, 44, true, 0.3), { name: 'head on the pad', at: [0], want: -3, tol: 5, gap: (b) => b.plane(/head/, V(0, 0.35, -0.13), V(0, Math.cos(44 * D), Math.sin(44 * D))), fit: f('tuck', 0, 0.09) }],
  'leg-extension': [...chair(0.62, -0.13, 84), { name: 'roller on the shins', at: [0], want: -3, gap: (b) => b.rod(rollerAt(b.J, 1), X, 0.2, 0.052, /leg|foot/), fit: f('roll', -0.06, 0.06) }],
  'lying-leg-curl': [
    { name: 'hips on the pad', at: [0], want: -8, gap: (b) => b.low(HIPS, 0.62), fit: f('y', -0.12, 0.12) }, { name: 'chest on the pad', at: [0], want: -10, tol: 6, gap: (b) => b.low(/spine/, 0.62), fit: f('tilt', -12, 12) },
    { name: 'roller on the lower legs', at: [0], want: -3, gap: (b) => b.rod(rollerAt(b.J, -1), X, 0.2, 0.052, /leg|foot/), fit: f('roll', -0.06, 0.06) }
  ],
  'dumbbell-split-squat': [{ ...bellsClear(/leg|root/), at: [0] }],
  'standing-calf-raise': [{ name: 'pads on the shoulders', at: [0], want: -10, gap: (b) => { const p = b.J.chest.point(0.15, 0.1 + b.J.gear.pad!, 0); let m = -Infinity; for (const q of b.points(/shoulder|clavicle|spine|upperarm/)) if (Math.abs(q[0] - p.x) < 0.02 && Math.abs(q[2] - p.z) < 0.11) m = Math.max(m, q[1]); return (p.y - 0.035 - m) * 1000; }, fit: f('pad', -0.1, 0.1) }],
  'romanian-deadlift': [{ name: 'bar close to the legs', at: nine, want: 6, gap: bar, fit: f('z', -0.16, 0.12) }, belowKnee],
  'dumbbell-romanian-deadlift': [{ name: 'dumbbells close to the legs', at: nine, want: 6, gap: (b) => bell(b, 'L', /leg|root|spine/), fit: f('z', -0.12, 0.2) }, belowKnee],
  'hip-thrust': [
    { name: 'upper back on the bench edge', at: five, want: -6, gap: (b) => Math.min(b.rod(V(0, 0.385, -0.365), X, 0.5, 0.035, /spine|root|clavicle/), b.low(/spine|clavicle|shoulder/, 0.42, (p) => p[2] < -0.365 && p[2] > -0.63)), fit: f('edge', -0.15, 0.2) },
    { name: 'bar on the hips', at: five, want: -4, gap: (b) => b.rod(mid(b.J), X, 0.2, 0.045, /root|leg|spine/), fit: f('bar', -0.12, 0.15) }
  ],
  'glute-bridge': [
    { name: 'upper back on the floor', at: five, want: -4, gap: (b) => b.low(/spine|clavicle/), fit: f('y', -0.1, 0.12) },
    { name: 'knees, hips and shoulders in line', at: [1], want: 0, tol: 2, gap: ({ J }) => { const S = J.chest.S.L.clone().add(J.chest.S.R).multiplyScalar(0.5), K = J.at.kneeL!, a = Math.atan2(K.y - J.hips.y, K.z - J.hips.z), c = Math.atan2(J.hips.y - S.y, J.hips.z - S.z); return (a - c) / D; }, fit: f('e1', -15, 20) },
    { name: 'head on the floor', at: five, want: -3, tol: 12, gap: (b) => b.low(/head/), fit: f('tuck', -0.09, 0.09) }
  ],
  'cable-kickback': [],
  plank: [{ name: 'forearms on the floor', at: [1], want: 0, gap: (b) => b.low(/lowerarm|wrist/), fit: f('e1', -4, 6) }, { name: 'knees on the floor', at: [0], want: 0, gap: (b) => b.low(/leg/), fit: f('e0', -16, 14) }],
  'dead-bug': [
    { name: 'hips on the floor', at: ALL, want: -6, gap: (b) => b.low(/root/), fit: f('y', -0.1, 0.1) }, { name: 'back on the floor', at: [0], want: -6, tol: 5, gap: (b) => b.low(/spine0[12]|clavicle|shoulder/), fit: f('tilt', -14, 14) },
    { name: 'head on the floor', at: [0], want: -3, tol: 5, gap: (b) => b.low(/head/), fit: f('tuck', 0, 0.09) }
  ],
  'bird-dog': [{ name: 'knee on the floor', at: [0], want: -3, gap: (b) => b.low(/leg0\d\.R/), fit: f('y', -0.1, 0.1) }, straight('lean', -12, 14)],
  'pallof-press': [{ name: 'handle at the chest', at: [0], want: 5, gap: (b) => b.rod(mid(b.J), X, 0.06, 0.03, TORSO), fit: f('grip', -0.08, 0.1) }]
};
