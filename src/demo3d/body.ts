// The FORME figure with a skeleton. Joint positions are worked out from where
// the hands and feet are, so planted feet and gripped handles never slide.
// Metres. x = the figure's left, y = up, z = forward. Angles are degrees.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

export type Side = 'L' | 'R';
export type Vec = Vector3;
export type Fit = Record<string, number | number[]>;
export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const D = Math.PI / 180;
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const rot = (x = 0, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x * D, y * D, z * D, 'YXZ'));
export const SIDES: Side[] = ['L', 'R'];

export interface RigMeta {
  verts: number; bodyVerts: number; bodyIndex: number; clothIndex: number; scale: number;
  bones: string[]; heads: number[][]; tips: Record<string, number[]>; zones: string[];
  cut: { shoulder: number[]; frontZ: number; hip: number; knee: number };
  fit: Record<string, Fit>;
}
export interface Mesh {
  bodyIndex: Uint16Array; wearIndex: Uint16Array; position: Float32Array; relaxed: Float32Array;
  skinIndex: Uint8Array; skinWeight: Uint8Array; zones: Uint8Array;
}

/** A hand: placed at a point (`at`), or by the directions of the upper arm and forearm. */
export interface Hand {
  at?: Vec;
  upper?: Vec;
  fore?: Vec;
  /** Direction of the handle, towards the thumb. The wrist stays straight and square to it. */
  axis?: Vec | ((forearm: Vec) => Vec);
  /** Or, for a flat hand: where the fingers and the palm point. */
  dir?: Vec;
  palm?: Vec;
  /** Open hand with straight fingers, for hands on the floor. */
  flat?: boolean;
  /** Where the elbow points. */
  pole: Vec;
  /** How closed the fingers and thumb are, 0 to 1. */
  curl?: number;
  thumb?: number;
  /** Handle position in the hand: along the fingers, and out from the palm. */
  offset?: [number, number];
  /** Shoulder blade: up towards the ear, and forward. */
  lift?: number;
  reach?: number;
}
/** A foot: the ball of the foot at a point, or a leg placed by thigh and shin directions. */
export interface Foot {
  at?: [number, number, number];
  yaw?: number;
  heel?: number;
  q?: Quaternion;
  pole?: Vec;
  thigh?: Vec;
  shank?: Vec;
  /** Toes pointed away from the shin, in degrees. */
  point?: number;
}
export type Pair<T> = Record<Side, T>;
export interface Chest { q: Quaternion; point: (x: number, y: number, z: number) => Vec; dir: (x: number, y: number, z: number) => Vec; S: Pair<Vec> }
export interface Pose {
  pelvis: { p: Vec; q: Quaternion };
  spine?: { flex?: number; side?: number; twist?: number };
  neck?: number;
  /** Moves the head straight back, in metres, so it rests on what the back lies on. */
  tuck?: number;
  hands: (c: Chest) => Pair<Hand>;
  feet: Pair<Foot>;
  /** Anything the equipment needs to know, such as the backrest angle. */
  gear?: Record<string, number>;
}
export interface Joints {
  hips: Vec; neck: Vec; head: Vec; chest: Chest; miss: number; gear: Record<string, number>;
  grip: Pair<{ p: Vec; q: Quaternion; axis: Vec }>;
  elbowAngle: Pair<number>; kneeAngle: Pair<number>;
  at: Record<string, Vec>;
}

const FWD = V(0, 0, 1);
const basis = (a: Vec, b: Vec) => { const x = a.clone().normalize(); const y = b.clone().addScaledVector(x, -b.dot(x)).normalize(); return new Matrix4().makeBasis(x, y, x.clone().cross(y)); };
/** The rotation that takes direction pair a0,b0 to a1,b1. */
const turn = (a0: Vec, b0: Vec, a1: Vec, b1: Vec) => new Quaternion().setFromRotationMatrix(basis(a1, b1).multiply(basis(a0, b0).transpose()));
const slerp = (q: Quaternion, k: number) => new Quaternion().slerp(q, k);
const axisTurn = (axis: Vec, deg: number) => new Quaternion().setFromAxisAngle(axis, deg * D);
/** The part of a rotation that spins around `axis`. */
function twist(q: Quaternion, axis: Vec): Quaternion {
  const a = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
  return new Quaternion().setFromAxisAngle(axis, Math.atan2(Math.sin(a), Math.cos(a)));
}
/** A foot (or any part) facing `fwd` with its top towards `up`. */
export const facing = (fwd: Vec, up: Vec) => turn(FWD, V(0, 1, 0), fwd, up);

export function unpack(m: RigMeta, buffer: ArrayBuffer): Mesh {
  let o = 0;
  const take = <A>(C: { new (b: ArrayBuffer, o: number, n: number): A; BYTES_PER_ELEMENT: number }, n: number): A => { const a = new C(buffer, o, n); o += n * C.BYTES_PER_ELEMENT; return a; };
  const metres = (a: Int16Array) => Float32Array.from(a, (v) => v * m.scale);
  const bodyIndex = take<Uint16Array>(Uint16Array, m.bodyIndex);
  const wearIndex = take<Uint16Array>(Uint16Array, m.clothIndex);
  const n = m.verts;
  return {
    bodyIndex, wearIndex,
    position: metres(take<Int16Array>(Int16Array, n * 3)), relaxed: metres(take<Int16Array>(Int16Array, n * 3)),
    skinIndex: take<Uint8Array>(Uint8Array, n * 4), skinWeight: take<Uint8Array>(Uint8Array, n * 4), zones: take<Uint8Array>(Uint8Array, n * m.zones.length)
  };
}

export type Rig = ReturnType<typeof makeRig>;
export function makeRig(m: RigMeta) {
  const at = Object.fromEntries(m.bones.map((b, i) => [b, V(...(m.heads[i] as [number, number, number]))])) as Record<string, Vec>;
  const J = (b: string) => at[b]!;
  const hips = J('upperleg01.L').clone().add(J('upperleg01.R')).multiplyScalar(0.5);
  const limbs = (s: Side) => {
    const S = J('upperarm01.' + s), E = J('lowerarm01.' + s), W = J('wrist.' + s), H = J('upperleg01.' + s), K = J('lowerleg01.' + s), A = J('foot.' + s), B = J('toes.' + s);
    const u = E.clone().sub(S), f = W.clone().sub(E), d = J('finger3-1.' + s).clone().sub(W).normalize();
    const t = J('finger2-1.' + s).clone().sub(J('finger5-1.' + s));
    t.addScaledVector(d, -t.dot(d)).normalize();
    const palm = s === 'L' ? d.clone().cross(t) : t.clone().cross(d);
    const th = K.clone().sub(H), sh = A.clone().sub(K);
    return { sg: s === 'L' ? 1 : -1, S, E, W, H, K, A, u, f, hinge: u.clone().cross(f).normalize(), d, t, palm, l1: u.length(), l2: f.length(), th, sh, kh: FWD.clone().cross(A.clone().sub(H)).normalize(), l3: th.length(), l4: sh.length(), ball: V(B.x, 0, B.z) };
  };
  const side = { L: limbs('L'), R: limbs('R') };
  const rig = {
    m, at: J, hips, side,
    chest: side.L.S.clone().add(side.R.S).multiplyScalar(0.5),
    arm: side.L.l1 + side.L.l2 + 0.088, fore: side.L.l2 + 0.088, upper: side.L.l1, thigh: side.L.l3, shank: side.L.l4,
    /** Where the ankle is for a foot placed by its ball. */
    ankle(s: Side, f: Foot): Vec { const r = side[s]; return r.A.clone().sub(r.ball).applyQuaternion((f.q ?? rot(0, f.yaw ?? 0)).clone().multiply(rot(f.heel ?? 0))).add(V(...f.at!)); },
    /** Offset from the middle of the hips to one hip joint. */
    hip: (s: Side, q: Quaternion) => side[s].H.clone().sub(hips).applyQuaternion(q),
    /** Pelvis position for a wanted knee bend, so the legs suit any body. */
    stand(feet: Pair<Foot>, z: number, knee: number, q: Quaternion, s: Side = 'L'): Vec {
      const r = side[s], ank = rig.ankle(s, feet[s]), off = rig.hip(s, q);
      const d2 = r.l3 ** 2 + r.l4 ** 2 + 2 * r.l3 * r.l4 * Math.cos(knee * D);
      return V(0, ank.y - off.y + Math.sqrt(Math.max(0, d2 - (off.x - ank.x) ** 2 - (z + off.z - ank.z) ** 2)), z);
    }
  };
  return rig;
}

/** Two-bone solve: the middle joint lies on the side the pole points to. */
function ik(root: Vec, target: Vec, a: number, b: number, pole: Vec) {
  const ax = target.clone().sub(root), dist = ax.length(), r = clamp(dist, Math.abs(a - b) + 0.002, (a + b) * 0.9985);
  ax.normalize();
  const p = pole.clone().addScaledVector(ax, -pole.dot(ax)).normalize(), x = (a * a - b * b + r * r) / (2 * r), h = Math.sqrt(Math.max(0, a * a - x * x));
  return { mid: root.clone().addScaledVector(ax, x).addScaledVector(p, h), end: root.clone().addScaledVector(ax, r), hinge: p.cross(ax), miss: Math.abs(dist - r) };
}

// The spine shares out its bend from bottom to top.
const SPINE: [string, number][] = [['spine05', 0.12], ['spine04', 0.3], ['spine03', 0.3], ['spine02', 0.18], ['spine01', 0.1]];

export function solve(rig: Rig, pose: Pose): { M: Record<string, Matrix4>; J: Joints } {
  const { at, side } = rig, M: Record<string, Matrix4> = {}, where: Record<string, Vec> = {};
  const about = (b: string, q: Quaternion, joint: Vec, p: Vec) => { M[b] = new Matrix4().makeRotationFromQuaternion(q).setPosition(p.clone().sub(joint.clone().applyQuaternion(q))); return { q, p }; };
  const put = (b: string, q: Quaternion, p: Vec) => about(b, q, at(b), p);
  const from = (par: { q: Quaternion; p: Vec }, parBone: string, b: string) => at(b).clone().sub(at(parBone)).applyQuaternion(par.q).add(par.p);
  const qp = pose.pelvis.q, sp = { flex: 0, side: 0, twist: 0, ...pose.spine };
  const root = put('root', qp, at('root').clone().sub(rig.hips).applyQuaternion(qp).add(pose.pelvis.p));
  let par = root, pb = 'root', q = qp.clone();
  for (const [b, k] of SPINE) { q = q.clone().multiply(rot(sp.flex * k, sp.twist * k, sp.side * k)); par = put(b, q, from(par, pb, b)); pb = b; where[b] = par.p; }
  const chest = par, nq = q.clone().multiply(rot((pose.neck ?? 0) * 0.5)), neck = put('neck', nq, from(chest, 'spine01', 'neck').add(V(0, 0, -(pose.tuck ?? 0) * 0.35).applyQuaternion(chest.q)));
  const hq = nq.clone().multiply(rot((pose.neck ?? 0) * 0.5)), head = put('head', hq, from(neck, 'neck', 'head').add(V(0, 0, -(pose.tuck ?? 0) * 0.65).applyQuaternion(chest.q)));
  const point = (x: number, y: number, z: number) => V(x, y, z).add(rig.chest).sub(at('spine01')).applyQuaternion(chest.q).add(chest.p);
  const info: Chest = { q: chest.q, point, dir: (x, y, z) => V(x, y, z).applyQuaternion(chest.q), S: { L: point(side.L.S.x, 0, 0), R: point(side.R.S.x, 0, 0) } };
  const J: Joints = {
    hips: pose.pelvis.p.clone(), neck: neck.p, head: V(...(rig.m.tips.head as [number, number, number])).sub(at('head')).applyQuaternion(hq).add(head.p),
    chest: info, miss: 0, gear: pose.gear ?? {}, at: where, grip: {} as Joints['grip'], elbowAngle: { L: 0, R: 0 }, kneeAngle: { L: 0, R: 0 }
  };
  where.hips = J.hips; where.neck = J.neck; where.head = head.p;
  const hands = pose.hands(info);
  for (const s of SIDES) {
    const r = side[s], h = hands[s], off = h.offset ?? [0.088, 0.03];
    let elev = 0, fd = h.fore?.clone().normalize() ?? h.at!.clone().sub(info.S[s]).normalize();
    const place = () => {
      // The shoulder blade turns up as the arm rises, about 1 degree for every 2 of the arm.
      const e = (h.lift ?? 0) + clamp((elev - 50) / 120, 0, 1) * 24;
      const qc = chest.q.clone().multiply(new Quaternion().setFromEuler(new Euler(0, -r.sg * (h.reach ?? 0) * D, r.sg * e * D)));
      const cl = { q: qc, p: from(chest, 'spine01', 'clavicle.' + s) }, S = from(cl, 'clavicle.' + s, 'upperarm01.' + s);
      let d: Vec, t: Vec;
      if (h.axis) {
        t = (typeof h.axis === 'function' ? h.axis(fd) : h.axis).clone().normalize();
        d = fd.clone().addScaledVector(t, -fd.dot(t)).normalize();
      } else {
        d = h.dir!.clone().normalize();
        const p = h.palm!.clone().addScaledVector(d, -h.palm!.dot(d)).normalize();
        t = s === 'L' ? p.clone().cross(d) : d.clone().cross(p);
      }
      const palm = s === 'L' ? d.clone().cross(t) : t.clone().cross(d), qh = turn(r.d, r.t, d, t);
      const hold = d.clone().multiplyScalar(off[0]).addScaledVector(palm, off[1]);
      let res: ReturnType<typeof ik>;
      if (h.at) res = ik(S, h.at.clone().sub(hold), r.l1, r.l2, h.pole);
      else {
        const mid = S.clone().addScaledVector(h.upper!.clone().normalize(), r.l1), end = mid.clone().addScaledVector(h.fore!.clone().normalize(), r.l2);
        const ax = end.clone().sub(S).normalize(), bend = mid.clone().sub(S).addScaledVector(ax, -mid.clone().sub(S).dot(ax));
        res = { mid, end, hinge: (bend.length() > 0.012 ? bend : h.pole.clone().addScaledVector(ax, -h.pole.dot(ax))).normalize().cross(ax), miss: 0 };
      }
      fd = res.end.clone().sub(res.mid).normalize();
      elev = Math.acos(clamp(-res.mid.clone().sub(S).normalize().dot(V(0, 1, 0).applyQuaternion(chest.q)), -1, 1)) / D;
      return { qc, cl, S, qh, res, hold };
    };
    let a = place();
    for (let i = 0; i < 6; i++) a = place();
    const { qc, cl, S, qh, res, hold } = a;
    J.miss = Math.max(J.miss, res.miss);
    const uu = res.mid.clone().sub(S), ff = res.end.clone().sub(res.mid), qu = turn(r.u, r.hinge, uu, res.hinge), qf = turn(r.f, r.hinge, ff, res.hinge);
    const un = r.u.clone().normalize(), fn = r.f.clone().normalize();
    const tu = twist(qc.clone().invert().multiply(qu), un), swing = qu.clone().multiply(tu.clone().invert());
    const tw = twist(qf.clone().invert().multiply(qh), fn);
    put('clavicle.' + s, qc, cl.p);
    about('shoulder01.' + s, qc.clone().slerp(swing, 0.42), r.S, S);
    about('upperarm01.' + s, swing.clone().multiply(slerp(tu, 0.5)), r.S, S);
    about('upperarm02.' + s, qu, r.S, S);
    about('lowerarm01.' + s, qf.clone().multiply(slerp(tw, 0.2)), r.E, res.mid);
    about('lowerarm02.' + s, qf.clone().multiply(slerp(tw, 0.65)), r.E, res.mid);
    about('wrist.' + s, qh, r.W, res.end);
    fingers(rig, s, qh, res.end, h.flat ? 0 : h.curl ?? 1, h.flat ? 1 : h.thumb ?? h.curl ?? 1, h.flat ?? false, about);
    where['shoulder' + s] = S; where['elbow' + s] = res.mid; where['wrist' + s] = res.end;
    J.grip[s] = { p: res.end.clone().add(hold), q: qh, axis: r.t.clone().applyQuaternion(qh) };
    where['hand' + s] = J.grip[s].p;
    J.elbowAngle[s] = uu.angleTo(ff) / D;

    // Leg
    const F = pose.feet[s], H = from(root, 'root', 'upperleg01.' + s);
    let base: Quaternion, qa: Quaternion, L: ReturnType<typeof ik>;
    if (F.thigh) {
      const mid = H.clone().addScaledVector(F.thigh.clone().normalize(), r.l3), shank = F.shank!.clone().normalize(), end = mid.clone().addScaledVector(shank, r.l4);
      const ax = end.clone().sub(H).normalize(), p = F.pole!.clone().addScaledVector(ax, -F.pole!.dot(ax)).normalize();
      L = { mid, end, hinge: p.clone().cross(ax), miss: 0 };
      const front = L.hinge.clone().cross(shank).negate().normalize(), a2 = (F.point ?? 0) * D;
      base = qa = F.q ?? facing(front.clone().multiplyScalar(Math.cos(a2)).addScaledVector(shank, Math.sin(a2)), shank.clone().multiplyScalar(-Math.cos(a2)).addScaledVector(front, Math.sin(a2)));
    } else {
      base = F.q ?? rot(0, F.yaw ?? 0);
      qa = base.clone().multiply(rot(F.heel ?? 0));
      L = ik(H, rig.ankle(s, F), r.l3, r.l4, F.pole ?? V(0, 0.25, 1).applyQuaternion(base));
    }
    const qt = turn(r.th, r.kh, L.mid.clone().sub(H), L.hinge), shin = L.end.clone().sub(L.mid), qs = turn(r.sh, r.kh, shin, L.hinge);
    J.miss = Math.max(J.miss, L.miss);
    const tt = twist(qp.clone().invert().multiply(qt), r.th.clone().normalize()), sw = qt.clone().multiply(tt.clone().invert());
    about('upperleg01.' + s, qp.clone().slerp(sw.clone().multiply(slerp(tt, 0.5)), 0.92), r.H, H);
    about('upperleg02.' + s, qt, r.H, H);
    about('lowerleg01.' + s, qs, r.K, L.mid);
    about('lowerleg02.' + s, F.thigh ? qs : qs.clone().slerp(turn(r.sh, FWD, shin, FWD.clone().applyQuaternion(base)), Math.abs(F.heel ?? 0) > 50 ? 0 : 0.3), r.K, L.mid);
    about('foot.' + s, qa, r.A, L.end);
    about('toes.' + s, F.heel ? base : qa, at('toes.' + s), at('toes.' + s).clone().sub(r.A).applyQuaternion(qa).add(L.end));
    where['hip' + s] = H; where['knee' + s] = L.mid; where['ankle' + s] = L.end;
    where['foot' + s] = r.ball.clone().sub(r.A).applyQuaternion(qa).add(L.end);
    J.kneeAngle[s] = L.mid.clone().sub(H).angleTo(shin) / D;
  }
  return { M, J };
}

const THUMB = [[0.62, 0.55, 0.56], [0.66, -0.05, 0.75], [0.62, -0.72, 0.3]] as const;
const FINGER = [62, 78, 40] as const;
/** The fingers close around a handle and the thumb crosses it from the other side. */
function fingers(rig: Rig, s: Side, qh: Quaternion, wrist: Vec, curl: number, thumb: number, flat: boolean, about: (b: string, q: Quaternion, joint: Vec, p: Vec) => void) {
  const { at } = rig, r = rig.side[s], bend = r.d.clone().cross(r.palm).normalize();
  for (let f = 1; f <= 5; f++) {
    let q = qh, p = at(`finger${f}-1.${s}`).clone().sub(r.W).applyQuaternion(qh).add(wrist);
    for (let k = 1; k <= 3; k++) {
      const b = `finger${f}-${k}.${s}`;
      if (f === 1) {
        const n = Math.min(k, 2), rest = at(`finger1-${n + 1}.${s}`).clone().sub(at(`finger1-${n}.${s}`)).normalize(), [x, y, z] = flat ? [0.72, 0.68, 0.06] as const : THUMB[k - 1]!;
        const want = r.d.clone().multiplyScalar(x).addScaledVector(r.t, y).addScaledVector(r.palm, z).normalize();
        q = qh.clone().multiply(slerp(new Quaternion().setFromUnitVectors(rest, want), thumb));
      } else if (flat) {
        // Straight fingers, still spread a little, resting on the floor.
        const n = Math.min(k, 2), rest = at(`finger${f}-${n + 1}.${s}`).clone().sub(at(`finger${f}-${n}.${s}`)).normalize(), want = rest.clone().addScaledVector(r.palm, -rest.dot(r.palm)).normalize();
        q = qh.clone().multiply(new Quaternion().setFromUnitVectors(rest, want));
      } else q = q.clone().multiply(axisTurn(bend, FINGER[k - 1]! * curl));
      about(b, q, at(b), p);
      if (k < 3) p = at(`finger${f}-${k + 1}.${s}`).clone().sub(at(b)).applyQuaternion(q).add(p);
    }
  }
}

/** Bends the mesh in JavaScript: [x, y, z, vertex] for each. For fitting and tests, not for drawing. */
export function skin(rig: Rig, mesh: Mesh, M: Record<string, Matrix4>): [number, number, number, number][] {
  const mats = rig.m.bones.map((b) => M[b]!.elements), out: [number, number, number, number][] = [];
  for (let i = 0; i < rig.m.verts; i++) {
    const x = mesh.position[i * 3]!, y = mesh.position[i * 3 + 1]!, z = mesh.position[i * 3 + 2]!;
    let a = 0, b = 0, c = 0;
    for (let k = 0; k < 4; k++) {
      const w = mesh.skinWeight[i * 4 + k]! / 255;
      if (!w) continue;
      const e = mats[mesh.skinIndex[i * 4 + k]!]!;
      a += w * (e[0]! * x + e[4]! * y + e[8]! * z + e[12]!); b += w * (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!); c += w * (e[2]! * x + e[6]! * y + e[10]! * z + e[14]!);
    }
    out.push([a, b, c, i]);
  }
  return out;
}
