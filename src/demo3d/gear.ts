// Gym equipment, all from the same parts: a dark frame, soft pads, and light
// metal where you hold it. KIT says what each exercise uses and how it moves.
import { CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape, type Material } from 'three';
import { D, V, type Joints, type Side, type Vec } from './body';
import { swing } from './moves';

type Mat = 'frame' | 'pad' | 'metal' | 'plate' | 'rope';
type Rod = Mesh & { set: (a: Vec, b: Vec) => void };
type Update = (J: Joints, start: Joints) => void;
export interface Gear { group: Group; update: Update; light: (name: string | null) => void; mat: (show: boolean) => void; parts: () => string[]; dispose: () => void }

const X = V(1, 0, 0);
const UP = V(0, 1, 0);
const LOOK: Record<Mat, [number, number, number]> = { frame: [0x54565e, 0.55, 0.2], pad: [0x3a3b42, 0.85, 0], metal: [0xa9abb1, 0.35, 0.55], plate: [0x43444b, 0.6, 0.1], rope: [0x8b8d94, 0.6, 0] };

function kitOf() {
  const group = new Group(), parts = new Map<string, Mesh[]>();
  const make = (geo: CylinderGeometry | ExtrudeGeometry, mat: Mat, name: string | null, parent: Group): Mesh => {
    const [color, roughness, metalness] = LOOK[mat];
    const m = new Mesh(geo, new MeshStandardMaterial({ color, roughness, metalness }));
    m.castShadow = m.receiveShadow = true;
    if (name) parts.set(name, [...(parts.get(name) ?? []), m]);
    parent.add(m);
    return m;
  };
  /** A rounded box: width x, height y, depth z, centred on a point. */
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: Mat = 'frame', name: string | null = null, r = 0.012, parent = group): Mesh => {
    const s = new Shape(), a = w / 2 - r, b = h / 2 - r, Q = Math.PI / 2;
    s.absarc(a, b, r, 0, Q); s.absarc(-a, b, r, Q, 2 * Q); s.absarc(-a, -b, r, 2 * Q, 3 * Q); s.absarc(a, -b, r, 3 * Q, 4 * Q);
    const geo = new ExtrudeGeometry(s, { depth: Math.max(0.001, d - r * 2), bevelSize: r * 0.6, bevelThickness: r, bevelSegments: 2, curveSegments: 4 });
    geo.translate(0, 0, -d / 2 + r);
    const m = make(geo, mat, name, parent);
    m.position.set(x, y, z);
    return m;
  };
  const rod = (a: Vec, b: Vec, r: number, mat: Mat = 'frame', name: string | null = null, parent = group): Rod => {
    const m = make(new CylinderGeometry(r, r, 1, r > 0.03 ? 28 : 14), mat, name, parent) as Rod;
    m.set = (p, q) => { const d = q.clone().sub(p); m.position.copy(p).addScaledVector(d, 0.5); m.scale.y = Math.max(0.001, d.length()); m.quaternion.setFromUnitVectors(UP, d.normalize()); };
    m.set(a, b);
    return m;
  };
  const disc = (r: number, w: number, mat: Mat, x: number, name: string | null, parent: Group) => { const m = make(new CylinderGeometry(r, r, w, 36), mat, name, parent); m.rotation.z = Math.PI / 2; m.position.x = x; return m; };
  const aim = (o: Group, a: Vec) => o.quaternion.setFromUnitVectors(X, a.clone().normalize());

  const dumbbell = () => {
    const d = new Group();
    rod(V(-0.07, 0, 0), V(0.07, 0, 0), 0.0155, 'metal', 'handle', d);
    for (const s of [-1, 1]) { disc(0.062, 0.055, 'plate', s * 0.098, 'weight', d); disc(0.05, 0.02, 'plate', s * 0.135, 'weight', d); }
    group.add(d);
    return d;
  };
  const dumbbells = (sides: Side[] = ['L', 'R']): Update => { const all = sides.map((s) => [s, dumbbell()] as const); return (J) => { for (const [s, d] of all) { d.position.copy(J.grip[s].p); aim(d, J.grip[s].axis); } }; };
  const barbell = (half = 0.66, plate = 0.225) => {
    const b = new Group();
    group.add(b);
    rod(V(-half, 0, 0), V(half, 0, 0), 0.0145, 'metal', 'handle', b);
    for (const s of [-1, 1]) {
      disc(0.025, 0.4, 'metal', s * (half + 0.2), null, b); disc(0.035, 0.02, 'metal', s * (half + 0.005), null, b);
      disc(plate, 0.035, 'plate', s * (half + 0.035), 'weight', b); disc(plate * 0.76, 0.025, 'plate', s * (half + 0.068), 'weight', b); disc(0.04, 0.03, 'metal', s * (half + 0.1), null, b);
    }
    return b;
  };
  const between = (J: Joints) => J.grip.L.p.clone().add(J.grip.R.p).multiplyScalar(0.5);
  /** A flat bench along z. */
  const bench = (z0: number, z1: number, top = 0.44, w = 0.29) => {
    const c = (z0 + z1) / 2, len = z1 - z0;
    box(w, 0.075, len, 0, top - 0.0375, c, 'pad', 'pad', 0.03); box(0.09, 0.05, len - 0.24, 0, top - 0.1, c);
    for (const z of [z0 + 0.21, z1 - 0.19]) { rod(V(0, top - 0.1, z), V(0, 0.04, z), 0.028); box(0.46, 0.045, 0.06, 0, 0.0225, z); }
    rod(V(0, 0.05, z0 + 0.21), V(0, 0.05, z1 - 0.19), 0.022);
  };
  /** A seat with a backrest that leans; returns a function to set its angle (0 = flat, 90 = upright) and the seat height. */
  const chair = (top: number, zBack: number, opts: { len?: number; w?: number; foot?: boolean; depth?: number } = {}) => {
    const { len = 0.74, w = 0.3, foot = true, depth = 0.36 } = opts, seat = new Group(), back = new Group();
    group.add(seat, back);
    box(0.34, 0.07, depth, 0, top - 0.035, zBack + depth / 2 + 0.015, 'pad', 'seat', 0.028, seat);
    box(w, len, 0.07, 0, len / 2 + 0.02, -0.035, 'pad', 'back', 0.028, back); box(0.07, len * 0.7, 0.04, 0, len / 2, -0.09, 'frame', null, 0.01, back);
    back.position.set(0, top, zBack);
    rod(V(0, top - 0.06, zBack + depth * 0.55), V(0, 0.04, zBack + depth * 0.55), 0.034);
    const post = rod(V(0, 0.1, zBack - 0.1), V(0, top, zBack - 0.1), 0.026);
    if (foot) { box(0.07, 0.05, 0.86, 0, 0.025, zBack + 0.02); box(0.5, 0.045, 0.07, 0, 0.0225, zBack - 0.4); box(0.5, 0.045, 0.07, 0, 0.0225, zBack + 0.44); }
    return (angle: number, dy = 0) => {
      seat.position.y = dy; back.position.y = top + dy; back.rotation.x = -(90 - angle) * D;
      const m = V(0, len * 0.5, -0.1).applyQuaternion(back.quaternion).add(back.position);
      post.set(V(0, 0.05, zBack - 0.36), m);
    };
  };
  /** A cable column facing the user, with a weight stack that rises as the cable is pulled. `face` is the direction the cable leaves, in degrees from +z. */
  const column = (x: number, z: number, face: number, height: number, top = 2.1, strands = 1) => {
    const c = new Group();
    c.position.set(x, 0, z); c.rotation.y = face * D; group.add(c);
    for (const s of [-0.2, 0.2]) box(0.05, top, 0.05, s, top / 2, 0, 'frame', null, 0.012, c);
    box(0.45, 0.05, 0.05, 0, top - 0.025, 0, 'frame', null, 0.012, c); box(0.52, 0.05, 0.34, 0, 0.025, -0.04, 'frame', null, 0.012, c);
    for (const s of [-0.09, 0.09]) rod(V(s, 0.05, -0.1), V(s, top - 0.05, -0.1), 0.008, 'metal', null, c);
    const stack: Mesh[] = [];
    for (let i = 0; i < 12; i++) stack.push(box(0.27, 0.042, 0.1, 0, 0.085 + i * 0.046, -0.1, 'plate', 'stack', 0.006, c));
    const arm = box(0.12, 0.09, 0.09, 0, height, 0.04, 'metal', 'pulley', 0.02, c), wheel = make(new CylinderGeometry(0.042, 0.042, 0.022, 24), 'metal', 'pulley', c);
    arm.scale.setScalar(0.9);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(0, height, 0.1);
    const from = V(0, height, 0.13).applyAxisAngle(UP, face * D).add(c.position), lines = Array.from({ length: strands }, () => rod(V(), UP, 0.004, 'rope'));
    const pull = rod(V(), UP, 0.004, 'rope', null, c);
    return (ends: Vec[], first: Vec) => {
      ends.forEach((e, i) => lines[i]!.set(from, e));
      const up = Math.max(0, Math.min(1.2, ends[0]!.distanceTo(from) - first.distanceTo(from)));
      stack.forEach((m, i) => { m.position.y = 0.085 + i * 0.046 + (i >= 8 ? up : 0); });
      pull.set(V(0, 0.61 + up, -0.1), V(0, top - 0.05, -0.1));
    };
  };
  /** Two rope ends held in the hands, meeting at the cable. */
  const rope = () => {
    const ends = (['L', 'R'] as const).map((s) => [s, rod(V(), UP, 0.014, 'rope', 'handle'), rod(V(), UP, 0.021, 'plate', 'handle')] as const);
    return (J: Joints, knot: Vec) => { for (const [s, a, b] of ends) { const p = J.grip[s].p, ax = J.grip[s].axis.clone(); if (ax.dot(knot.clone().sub(p)) < 0) ax.negate(); a.set(knot, p.clone().addScaledVector(ax, -0.05)); b.set(p.clone().addScaledVector(ax, -0.05), p.clone().addScaledVector(ax, -0.075)); } };
  };
  /** A weight stack in a frame, for machines that push levers. */
  const tower = (x: number, z: number, top = 1.5, turn = 0) => {
    const c = new Group();
    c.position.set(x, 0, z); c.rotation.y = turn * D; group.add(c);
    for (const s of [-0.19, 0.19]) box(0.05, top, 0.05, s, top / 2, 0, 'frame', null, 0.012, c);
    box(0.43, 0.05, 0.05, 0, top - 0.025, 0, 'frame', null, 0.012, c); box(0.5, 0.05, 0.3, 0, 0.025, 0, 'frame', null, 0.012, c);
    for (const s of [-0.09, 0.09]) rod(V(s, 0.05, 0), V(s, top - 0.05, 0), 0.008, 'metal', null, c);
    const stack = Array.from({ length: 12 }, (_, i) => box(0.27, 0.042, 0.1, 0, 0.085 + i * 0.046, 0, 'plate', 'stack', 0.006, c)), line = rod(V(), UP, 0.004, 'rope', null, c);
    return (up: number) => { const u = Math.max(0, Math.min(top - 0.75, up)); stack.forEach((m, i) => { m.position.y = 0.085 + i * 0.046 + (i >= 8 ? u : 0); }); line.set(V(0, 0.61 + u, 0), V(0, top - 0.05, 0)); };
  };
  const roller = (r = 0.052, half = 0.2, name = 'roller') => { const g = new Group(); group.add(g); rod(V(-half - 0.05, 0, 0), V(half + 0.05, 0, 0), 0.015, 'metal', null, g); for (const s of [-1, 1]) rod(V(s * 0.02, 0, 0), V(s * half, 0, 0), r, 'pad', name, g); return g; };
  return { group, parts, box, rod, disc, aim, dumbbell, dumbbells, barbell, between, bench, chair, column, rope, tower, roller };
}
type Kit = ReturnType<typeof kitOf>;

const dumbbellsOnly = (k: Kit) => k.dumbbells();
const barbellInHands = (k: Kit): Update => { const b = k.barbell(); return (J) => b.position.copy(k.between(J)); };
const mat = (k: Kit, z0: number, z1: number) => { const m = k.box(0.68, 0.012, z1 - z0, 0, -0.005, (z0 + z1) / 2, 'plate', 'mat', 0.005); m.castShadow = false; };
/** The hands on a swinging lever: a grip, and a rod to the pivot. */
const levers = (k: Kit, pivot: (s: number) => Vec, out = 0.12) => {
  const arms = (['L', 'R'] as const).map((s) => { const g = s === 'L' ? 1 : -1; return [s, g, k.rod(V(), UP, 0.0155, 'metal', 'handle'), k.rod(V(), UP, 0.022)] as const; });
  return (J: Joints) => { for (const [s, g, grip, arm] of arms) { const p = J.grip[s].p, q = p.clone().add(V(g * out, 0, 0)); grip.set(p.clone().add(V(-g * 0.065, 0, 0)), q); arm.set(q, pivot(g)); } };
};

const KIT: Record<string, (k: Kit) => Update> = {
  'goblet-squat': (k) => { const d = k.dumbbell(); return (J) => { d.position.copy(J.chest.point(0, -0.19, J.gear.z!)); k.aim(d, J.chest.dir(0, 1, 0.06)); }; },
  'dumbbell-bench-press': (k) => { k.bench(-0.89, 0.35); return k.dumbbells(); },
  'barbell-bench-press': (k) => {
    k.bench(-0.89, 0.35);
    for (const s of [-1, 1]) { k.box(0.06, 1.12, 0.06, s * 0.52, 0.56, -0.62, 'frame', 'rack'); k.box(0.06, 0.05, 0.62, s * 0.52, 0.025, -0.5); k.box(0.05, 0.05, 0.1, s * 0.52, 1.0, -0.56, 'metal', 'rack'); k.box(0.05, 0.09, 0.025, s * 0.52, 1.03, -0.51, 'metal', 'rack'); }
    k.box(1.0, 0.05, 0.05, 0, 0.2, -0.62);
    return barbellInHands(k);
  },
  'incline-dumbbell-press': (k) => { const set = k.chair(0.44, 0, { len: 0.8 }), hold = k.dumbbells(); return (J, s) => { set(J.gear.back!); hold(J, s); }; },
  'machine-chest-press': (k) => {
    const set = k.chair(0.5, -0.24, { foot: false }), lift = k.tower(0, -0.68, 1.6), arm = levers(k, (s) => V(s * 0.43, 1.84, 0.28));
    for (const s of [-1, 1]) { k.box(0.05, 0.05, 1.05, s * 0.43, 1.84, -0.2); k.box(0.05, 1.86, 0.05, s * 0.43, 0.93, -0.68); k.box(0.05, 0.05, 1.1, s * 0.43, 0.025, -0.2); }
    k.box(0.91, 0.05, 0.05, 0, 1.84, -0.68); k.box(0.91, 0.05, 0.05, 0, 0.025, 0.02);
    return (J, s) => { set(85, J.gear.seat); arm(J); lift((J.grip.L.p.z - s.grip.L.p.z) * 0.6); };
  },
  'cable-fly': (k) => {
    const cols = ([['L', 1], ['R', -1]] as const).map(([s, g]) => [s, k.column(g * 1.12, -0.28, g * -82, 1.42, 2.05), k.rod(V(), UP, 0.0155, 'metal', 'handle')] as const);
    k.box(2.0, 0.05, 0.05, 0, 2.03, -0.28);
    return (J, st) => { for (const [s, pull, h] of cols) { const p = J.grip[s].p, a = J.grip[s].axis; h.set(p.clone().addScaledVector(a, -0.06), p.clone().addScaledVector(a, 0.06)); pull([p], st.grip[s].p); } };
  },
  'push-up': (k) => { mat(k, -0.2, 1.75); return () => {}; },
  'lat-pulldown': (k) => {
    const Z = 0.86;
    for (const x of [-0.24, 0.24]) k.box(0.06, 2.2, 0.06, x, 1.1, Z);
    k.box(0.54, 0.06, 0.06, 0, 2.17, Z); k.box(0.62, 0.05, 0.08, 0, 0.025, Z); k.box(0.07, 0.07, 0.98, 0, 2.17, Z - 0.42); k.box(0.07, 0.05, 1.3, 0, 0.025, Z - 0.62); k.box(0.5, 0.05, 0.08, 0, 0.025, -0.24);
    k.box(0.36, 0.075, 0.36, 0, 0.4725, -0.02, 'pad', 'seat', 0.03); k.rod(V(0, 0.44, 0.02), V(0, 0.04, 0.02), 0.032); k.rod(V(0, 0.04, 0.36), V(0, 0.66, 0.36), 0.026);
    const pad = new Group(); k.group.add(pad);
    k.rod(V(0, 0.5, 0.36), V(0, 0.72, 0.36), 0.018, 'metal', null, pad); k.rod(V(-0.24, 0.735, 0.3), V(0.24, 0.735, 0.3), 0.018, 'metal', null, pad); k.rod(V(0, 0.7, 0.36), V(0, 0.735, 0.3), 0.018, 'metal', null, pad);
    for (const x of [-0.155, 0.155]) k.rod(V(x - 0.1, 0.735, 0.3), V(x + 0.1, 0.735, 0.3), 0.056, 'pad', 'thighs', pad);
    for (const x of [-0.12, 0.12]) k.rod(V(x, 0.05, Z), V(x, 2.14, Z), 0.009, 'metal');
    const stack = Array.from({ length: 12 }, (_, i) => k.box(0.32, 0.042, 0.11, 0, 0.085 + i * 0.046, Z, 'plate', 'stack', 0.006));
    for (const z of [0.155, Z]) { const w = k.disc(0.055, 0.025, 'metal', 0, null, k.group); w.position.set(0, 2.1, z); }
    const c1 = k.rod(V(), UP, 0.004, 'rope'), c2 = k.rod(V(), UP, 0.004, 'rope'); k.rod(V(0, 2.155, 0.155), V(0, 2.155, Z), 0.004, 'rope');
    const bar = new Group(); k.group.add(bar);
    k.rod(V(-0.4, 0, 0), V(0.4, 0, 0), 0.0145, 'metal', 'handle', bar); for (const s of [-1, 1]) k.rod(V(s * 0.398, 0.001, 0), V(s * 0.56, -0.075, 0), 0.0145, 'metal', 'handle', bar); k.rod(V(), V(0, 0.06, 0), 0.009, 'metal', null, bar);
    return (J, s) => {
      const p = k.between(J), up = Math.max(0, k.between(s).y - p.y);
      pad.position.y = J.gear.pad!; bar.position.copy(p); c1.set(p.clone().add(V(0, 0.06, 0)), V(0, 2.1, 0.1));
      stack.forEach((m, i) => { m.position.y = 0.085 + i * 0.046 + (i >= 7 ? up : 0); }); c2.set(V(0, 0.61 + up, Z), V(0, 2.1, Z));
    };
  },
  'seated-cable-row': (k) => {
    k.box(0.32, 0.07, 0.72, 0, 0.365, 0.02, 'pad', 'seat', 0.028); for (const z of [-0.22, 0.26]) { k.rod(V(0, 0.34, z), V(0, 0.04, z), 0.028); } k.box(0.44, 0.045, 0.06, 0, 0.0225, -0.22); k.box(0.07, 0.05, 1.7, 0, 0.025, 0.62);
    const pull = k.column(0, 1.46, 180, 0.86, 1.5), h = k.rod(V(), UP, 0.0155, 'metal', 'handle'), h2 = k.rod(V(), UP, 0.0155, 'metal', 'handle'), a = k.rod(V(), UP, 0.009, 'metal'), b = k.rod(V(), UP, 0.009, 'metal');
    const plates = new Group(); k.group.add(plates);
    for (const s of [-1, 1]) { const m = k.box(0.15, 0.3, 0.03, s * 0.13, 0.02, 0.018, 'frame', 'plates', 0.012, plates); m.rotation.x = 14 * D; k.rod(V(s * 0.13, -0.06, 0.04), V(s * 0.05, -0.35, 0.12), 0.018, 'frame', null, plates); }
    return (J, s) => {
      const f = J.at.footL!; plates.position.set(0, 0.41, f.z + 0.012);
      const c = k.between(J), n = c.clone().add(V(0, 0, 0.11));
      for (const [g, r, t] of [['L', h, a], ['R', h2, b]] as const) { const p = J.grip[g].p, x = J.grip[g].axis; r.set(p.clone().addScaledVector(x, -0.055), p.clone().addScaledVector(x, 0.055)); t.set(p.clone().addScaledVector(x, 0.055), n); }
      pull([n], k.between(s).add(V(0, 0, 0.11)));
    };
  },
  'one-arm-dumbbell-row': (k) => { k.bench(-0.5, 0.74); k.group.children.forEach((c) => { c.position.x += 0.12; }); return k.dumbbells(['R']); },
  'barbell-row': barbellInHands,
  'assisted-pull-up': (k) => {
    const Z = 0.62, lift = k.tower(0, Z + 0.2, 1.9);
    for (const s of [-1, 1]) { k.box(0.06, 2.24, 0.06, s * 0.46, 1.12, Z); k.box(0.06, 0.06, 0.86, s * 0.46, 2.22, Z - 0.4); k.box(0.06, 0.05, 1.2, s * 0.46, 0.025, Z - 0.44); k.rod(V(s * 0.46, 2.2, 0.03), V(s * 0.46, 2.08, 0.03), 0.018, 'metal'); k.rod(V(s * 0.47, 2.08, 0.03), V(s * 0.24, 2.08, 0.03), 0.0155, 'metal', 'handle'); k.box(0.16, 0.03, 0.2, s * 0.36, 0.3, Z - 0.02, 'frame', 'step'); }
    k.box(0.98, 0.06, 0.06, 0, 2.22, Z); k.box(0.98, 0.05, 0.06, 0, 0.025, Z);
    const pad = k.box(0.42, 0.07, 0.3, 0, 0, 0, 'pad', 'knees', 0.028), arm = k.rod(V(), UP, 0.024);
    return (J, s) => {
      const y = J.hips.y - (s.hips.y - Math.min(s.at.kneeL!.y, s.at.kneeR!.y)) - 0.095;
      pad.position.set(0, y, -0.03 + J.hips.z * 0.4); arm.set(V(0, y - 0.02, pad.position.z), V(0, 0.75, Z)); lift(0.7 - (J.hips.y - s.hips.y));
    };
  },
  'inverted-row': (k) => {
    const bar = k.rod(V(), UP, 0.0155, 'metal', 'handle'), posts = [-1, 1].map((s) => [s, k.box(0.06, 1.3, 0.06, s * 0.6, 0.65, 0, 'frame', 'rack'), k.box(0.07, 0.05, 0.5, s * 0.6, 0.025, 0), k.box(0.07, 0.08, 0.08, s * 0.6, 0.9, 0, 'metal')] as const);
    mat(k, -1.75, 0.1);
    return (J) => { const z = J.gear.z!; bar.set(V(-0.62, 0.9, z), V(0.62, 0.9, z)); for (const [, a, b, c] of posts) a.position.z = b.position.z = c.position.z = z; };
  },
  'seated-dumbbell-press': (k) => { const set = k.chair(0.45, -0.13), hold = k.dumbbells(); return (J, s) => { set(J.gear.back!); hold(J, s); }; },
  'machine-shoulder-press': (k) => {
    const set = k.chair(0.5, -0.13, { foot: false }), lift = k.tower(0, -0.62, 1.7), arm = levers(k, (s) => V(s * 0.43, 1.3, -0.62));
    for (const s of [-1, 1]) { k.box(0.05, 1.5, 0.05, s * 0.43, 0.75, -0.62); k.box(0.05, 0.05, 1.1, s * 0.43, 0.025, -0.14); }
    k.box(0.91, 0.05, 0.05, 0, 0.025, 0.1); k.box(0.91, 0.05, 0.05, 0, 1.48, -0.62);
    return (J, s) => { set(84, J.gear.seat); arm(J); lift((J.grip.L.p.y - s.grip.L.p.y) * 0.6); };
  },
  'lateral-raise': dumbbellsOnly,
  'face-pull': (k) => { const pull = k.column(0, 1.3, 180, 1.4), r = k.rope(); return (J, s) => { const n = (x: Joints) => { const m = k.between(x), w = x.grip.L.p.x - x.grip.R.p.x; return m.add(V(0, 0, 0.07 + Math.sqrt(Math.max(0, 0.3 ** 2 - (w / 2) ** 2)) * 0.55)); }; const p = n(J); r(J, p); pull([p], n(s)); }; },
  'overhead-press': barbellInHands,
  'dumbbell-curl': dumbbellsOnly,
  'hammer-curl': dumbbellsOnly,
  'barbell-curl': (k) => { const b = k.barbell(0.5, 0.15); return (J) => b.position.copy(k.between(J)); },
  'cable-curl': (k) => { const pull = k.column(0, 0.86, 180, 0.12, 1.9), bar = k.rod(V(), UP, 0.0145, 'metal', 'handle'); return (J, s) => { const p = k.between(J); bar.set(p.clone().add(V(-0.34, 0, 0)), p.clone().add(V(0.34, 0, 0))); pull([p], k.between(s)); }; },
  'rope-pushdown': (k) => { const pull = k.column(0, 0.72, 180, 1.95, 2.12), r = k.rope(); return (J, s) => { const n = (x: Joints) => { const m = k.between(x), w = (x.grip.L.p.x - x.grip.R.p.x) / 2; return m.add(V(0, Math.sqrt(Math.max(0.004, 0.24 ** 2 - w * w)), 0.03)); }; const p = n(J); r(J, p); pull([p], n(s)); }; },
  'overhead-dumbbell-extension': (k) => { const set = k.chair(0.45, -0.13, { len: 0.5 }), d = k.dumbbell(); return (J) => { set(J.gear.back!); d.position.copy(k.between(J)).add(V(0, -0.065, 0)); k.aim(d, UP); }; },
  'bench-dip': (k) => { k.box(1.1, 0.075, 0.3, 0, 0.4025, -0.23, 'pad', 'pad', 0.03); for (const s of [-1, 1]) { k.rod(V(s * 0.4, 0.37, -0.23), V(s * 0.4, 0.04, -0.23), 0.028); k.box(0.06, 0.045, 0.42, s * 0.4, 0.0225, -0.23); } k.rod(V(-0.4, 0.33, -0.23), V(0.4, 0.33, -0.23), 0.022); return () => {}; },
  'back-squat': (k) => barbellInHands(k),
  'leg-press': (k) => {
    const set = k.chair(0.35, -0.13, { foot: false, depth: 0.3, len: 0.78 }), sled = new Group(); k.group.add(sled);
    sled.rotation.x = -45 * D; k.box(0.56, 0.42, 0.035, 0, 0.02, 0.0175, 'frame', 'plate', 0.015, sled); k.box(0.5, 0.36, 0.012, 0, 0.02, -0.004, 'pad', 'plate', 0.01, sled);
    for (const s of [-1, 1]) { k.box(0.05, 0.36, 0.05, s * 0.3, -0.12, 0.05, 'frame', null, 0.012, sled); k.box(0.05, 0.05, 0.42, s * 0.3, 0.02, 0.22, 'frame', null, 0.012, sled); k.box(0.07, 0.07, 0.16, s * 0.3, -0.26, 0.08, 'metal', null, 0.012, sled); k.disc(0.2, 0.035, 'plate', s * 0.42, 'weight', sled).position.z = 0.3; k.disc(0.16, 0.03, 'plate', s * 0.46, 'weight', sled).position.z = 0.3; k.rod(V(s * 0.3, 0, 0.3), V(s * 0.5, 0, 0.3), 0.02, 'metal', null, sled); }
    // Rails at 45 degrees, and the frame that holds them.
    for (const s of [-1, 1]) { k.rod(V(s * 0.3, 0.34, 0.2), V(s * 0.3, 1.5, 1.36), 0.024, 'metal'); k.box(0.06, 1.52, 0.06, s * 0.3, 0.76, 1.36); k.rod(V(s * 0.3, 0.36, 0.22), V(s * 0.3, 0.05, 0.22), 0.022); k.box(0.06, 0.05, 1.95, s * 0.3, 0.025, 0.52); k.rod(V(s * 0.3, 0.05, -0.06), V(s * 0.3, 0.43, -0.06), 0.02); k.rod(V(s * 0.3, 0.44, -0.14), V(s * 0.3, 0.44, 0.06), 0.016, 'metal', 'handle'); }
    k.box(0.66, 0.05, 0.06, 0, 0.025, -0.42); k.box(0.66, 0.05, 0.06, 0, 0.025, 1.36); k.box(0.66, 0.05, 0.06, 0, 1.5, 1.36);
    return (J) => { set(44); const f = J.at.footL!.clone().add(J.at.footR!).multiplyScalar(0.5).setX(0), a = J.at.ankleL!.clone().add(J.at.ankleR!).multiplyScalar(0.5).setX(0), v = V(0, Math.SQRT1_2, -Math.SQRT1_2); sled.position.copy(f).addScaledVector(v, a.sub(f).dot(v) * 0.5 - 0.02).add(V(0, 0.008, 0.008)); };
  },
  'leg-extension': (k) => {
    const set = k.chair(0.62, -0.13, { foot: false, depth: 0.42 }), r = k.roller(), arms = [-1, 1].map((s) => [s, k.rod(V(), UP, 0.02)] as const), lift = k.tower(0, -0.62, 1.3);
    for (const s of [-1, 1]) { k.box(0.05, 0.05, 1.05, s * 0.3, 0.025, -0.12); k.box(0.05, 0.62, 0.05, s * 0.3, 0.31, 0.3); k.rod(V(s * 0.27, 0.655, -0.02), V(s * 0.27, 0.668, 0.14), 0.0155, 'metal', 'handle'); k.rod(V(s * 0.27, 0.6, 0.06), V(s * 0.27, 0.66, 0.06), 0.013, 'metal'); k.box(0.05, 0.05, 0.44, s * 0.29, 0.58, 0.1); }
    k.box(0.65, 0.05, 0.06, 0, 0.025, 0.3); k.box(0.65, 0.05, 0.05, 0, 0.56, -0.1);
    return (J, s) => { set(84); limbRoller(J, r, arms, 1); lift(Math.max(0, (s.kneeAngle.L - J.kneeAngle.L) * 0.0045)); };
  },
  'lying-leg-curl': (k) => {
    k.box(0.42, 0.07, 1.2, 0, 0.585, 0.24, 'pad', 'pad', 0.028); const r = k.roller(), arms = [-1, 1].map((s) => [s, k.rod(V(), UP, 0.02)] as const), lift = k.tower(0, 1.12, 1.2);
    for (const s of [-1, 1]) { k.box(0.05, 0.05, 1.5, s * 0.27, 0.025, 0.36); k.rod(V(s * 0.17, 0.55, 0.72), V(s * 0.27, 0.04, 0.72), 0.024); k.box(0.05, 0.56, 0.05, s * 0.27, 0.28, -0.38); k.rod(V(s * 0.25, 0.44, 0.48), V(s * 0.22, 0.44, 0.68), 0.0155, 'metal', 'handle'); k.rod(V(s * 0.2, 0.55, 0.58), V(s * 0.24, 0.44, 0.58), 0.014, 'metal'); }
    k.box(0.59, 0.05, 0.06, 0, 0.025, -0.38); k.box(0.59, 0.05, 0.05, 0, 0.53, -0.3);
    return (J, s) => { limbRoller(J, r, arms, -1); lift((J.kneeAngle.L - s.kneeAngle.L) * 0.0042); };
  },
  'dumbbell-split-squat': dumbbellsOnly,
  'standing-calf-raise': (k) => {
    const Z = 0.62; k.box(0.5, 0.12, 0.26, 0, 0.06, 0.12, 'plate', 'step', 0.015); const lift = k.tower(0, Z, 1.95);
    for (const s of [-1, 1]) { k.box(0.05, 0.05, 1.0, s * 0.3, 0.025, 0.3); k.box(0.05, 1.7, 0.05, s * 0.3, 0.85, Z); } k.box(0.65, 0.05, 0.06, 0, 0.025, -0.16); k.box(0.65, 0.05, 0.05, 0, 1.68, Z);
    const arms = [-1, 1].map((s) => [s, k.box(0.11, 0.07, 0.24, 0, 0, 0, 'pad', 'shoulders', 0.028), k.rod(V(), UP, 0.02), k.rod(V(), UP, 0.0155, 'metal', 'handle')] as const);
    return (J, st) => {
      for (const [s, pad, arm, h] of arms) { const p = J.chest.point(s * 0.15, 0.1 + J.gear.pad!, 0.0), g = J.grip[s > 0 ? 'L' : 'R'], a = g.axis; pad.position.copy(p); arm.set(p.clone().add(V(s * 0.03, 0.02, 0.08)), V(s * 0.3, 1.5, Z)); h.set(g.p.clone().addScaledVector(a, -0.07), g.p.clone().addScaledVector(a, 0.07)); }
      lift(J.hips.y - st.hips.y);
    };
  },
  'romanian-deadlift': barbellInHands,
  'dumbbell-romanian-deadlift': dumbbellsOnly,
  'hip-thrust': (k) => {
    k.box(1.1, 0.08, 0.3, 0, 0.38, -0.48, 'pad', 'pad', 0.035); for (const s of [-1, 1]) { k.rod(V(s * 0.4, 0.35, -0.48), V(s * 0.4, 0.04, -0.48), 0.028); k.box(0.06, 0.045, 0.42, s * 0.4, 0.0225, -0.48); }
    const b = k.barbell(0.62); k.rod(V(-0.2, 0, 0), V(0.2, 0, 0), 0.045, 'pad', 'cushion', b); return (J) => b.position.copy(k.between(J));
  },
  'glute-bridge': (k) => { mat(k, -0.85, 0.85); return () => {}; },
  'cable-kickback': (k) => {
    const pull = k.column(0, 0.62, 180, 0.12, 1.9), strap = k.rod(V(), UP, 0.05, 'pad', 'strap'); for (const s of [-1, 1]) { k.rod(V(s * 0.24, 1.0, 0.5), V(s * 0.24, 1.26, 0.5), 0.0155, 'metal', 'handle'); for (const y of [1.01, 1.25]) k.rod(V(s * 0.24, y, 0.5), V(s * 0.2, y, 0.62), 0.013, 'metal'); }
    return (J, s) => { const hold = (x: Joints) => { const a = x.at.ankleR!, u = x.at.kneeR!.clone().sub(a).normalize(); return a.clone().addScaledVector(u, 0.055); }; const p = hold(J), u = J.at.kneeR!.clone().sub(J.at.ankleR!).normalize(); strap.set(p.clone().addScaledVector(u, -0.022), p.clone().addScaledVector(u, 0.022)); pull([p.clone().add(V(0, 0, 0.05))], hold(s).add(V(0, 0, 0.05))); };
  },
  plank: (k) => { mat(k, -0.2, 1.75); return () => {}; },
  'dead-bug': (k) => { mat(k, -0.95, 0.75); return () => {}; },
  'bird-dog': (k) => { mat(k, -0.7, 0.85); return () => {}; },
  'pallof-press': (k) => {
    const pull = k.column(1.3, 0.06, -90, 1.25, 1.95), h = k.rod(V(), UP, 0.0155, 'metal', 'handle'), a = k.rod(V(), UP, 0.007, 'rope');
    return (J, s) => { const end = (x: Joints) => k.between(x).addScaledVector(x.grip.R.axis, x.grip.R.axis.x > 0 ? 0.2 : -0.2), p = k.between(J), e = end(J), d = e.clone().sub(p).normalize(); h.set(p.clone().addScaledVector(d, -0.1), p.clone().addScaledVector(d, 0.1)); a.set(p.clone().addScaledVector(d, 0.1), e); pull([e], end(s)); };
  }
};

/** A roller that stays on the lower legs: in front of the shins (1) or behind the calves (-1). */
function limbRoller(J: Joints, r: Group, arms: (readonly [number, Rod])[], side: 1 | -1) {
  const p = rollerAt(J, side), knee = J.at.kneeL!.clone().add(J.at.kneeR!).multiplyScalar(0.5);
  r.position.copy(p);
  for (const [s, a] of arms) a.set(p.clone().setX(s * 0.24), knee.clone().setX(s * 0.24));
}
export function rollerAt(J: Joints, side: 1 | -1): Vec {
  const knee = J.at.kneeL!.clone().add(J.at.kneeR!).multiplyScalar(0.5), ank = J.at.ankleL!.clone().add(J.at.ankleR!).multiplyScalar(0.5), shin = ank.clone().sub(knee).normalize();
  return ank.addScaledVector(shin, side === 1 ? -0.075 : -0.05).addScaledVector(V(1, 0, 0).cross(shin), -side * (0.1 + J.gear.roll!));
}
export { swing };

export function makeGear(slug: string): Gear {
  const k = kitOf(), update = KIT[slug]!(k);
  return {
    group: k.group, update, parts: () => [...k.parts.keys()],
    light(name) { for (const [n, list] of k.parts) for (const m of list) { const mat = m.material as MeshStandardMaterial; mat.emissive.set(n === name ? 0x9dbb50 : 0); mat.emissiveIntensity = n === name ? 0.75 : 0; } },
    mat(show) { for (const m of k.parts.get('mat') ?? []) m.visible = show; },
    dispose() { k.group.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as Material).dispose(); } }); }
  };
}
