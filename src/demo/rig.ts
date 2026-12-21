// A 2D figure rig for exercise demonstrations.
//
// Proportions follow standard anthropometric ratios (Winter, "Biomechanics
// and Motor Control of Human Movement") for a 170 cm adult, 1 unit = 1 cm.
// Angles are screen directions in degrees: 0 = up, 90 = forward (right),
// 180 = down, -90 = back (left). Hands and feet can be pinned to a point
// (floor, handle, platform) and the elbow or knee is then solved with
// two-bone inverse kinematics, so planted limbs never slide.

export type Vec = [number, number];

export const SEG = {
  trunk: 49, // hip joint to shoulder joint (0.288 H)
  neck: 20, // shoulder joint to head centre
  headR: 10.5,
  upperArm: 31, // 0.186 H
  forearm: 28, // elbow to grip (0.146 H + palm)
  thigh: 42, // 0.245 H
  shank: 42, // 0.246 H
  toe: 20, // ankle to toe tip
  heel: 6, // ankle to heel
  ankleH: 7, // ankle height above the sole
  shoulderHalf: 21, // front view: half shoulder width (0.259 H / 2)
  hipHalf: 9 // front view: half hip-joint width
} as const;

const rad = (d: number) => (d * Math.PI) / 180;
export const dir = (a: number): Vec => [Math.sin(rad(a)), -Math.cos(rad(a))];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k];
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpV = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const dist = (a: Vec, b: Vec) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Two-bone IK: the middle joint on the side the hint points to. */
export function solveTwoBone(root: Vec, target: Vec, l1: number, l2: number, hint: Vec): { mid: Vec; end: Vec } {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const d = Math.hypot(dx, dy) || 1e-6;
  const reach = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, d));
  const ux = dx / d;
  const uy = dy / d;
  const end: Vec = [root[0] + ux * reach, root[1] + uy * reach];
  const a = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const px = root[0] + ux * a;
  const py = root[1] + uy * a;
  const c1: Vec = [px - uy * h, py + ux * h];
  const c2: Vec = [px + uy * h, py - ux * h];
  const score = (c: Vec) => (c[0] - px) * hint[0] + (c[1] - py) * hint[1];
  return { mid: score(c1) >= score(c2) ? c1 : c2, end };
}

/** Where a hand or foot goes: a fixed point, or a point fixed to the chest. */
export type Target =
  | { at: Vec } // a fixed point (floor, handle, platform)
  | { chest: Vec } // [forward, down] from the shoulder joint, moves with the trunk
  | { hip: Vec }; // offset from the hip, moves with the hip

export interface Limb {
  /** Absolute segment angles [upper, lower]; or use `to`. */
  angles?: [number, number];
  to?: Target;
  /** Direction the elbow / knee bends towards. */
  bend?: Vec;
  /** Foot direction (heel → toe), legs only. Default 90 (flat, facing right). */
  foot?: number;
  /**
   * Projected length (0–1) for a limb that swings towards the viewer, such
   * as the elbows flaring out on a press. 1 = in the picture plane.
   */
  fore?: number;
  /** Extra projection for the upper segment only (elbows flaring sideways). */
  foreUpper?: number;
}

export interface Pose {
  hip: Vec; // side view: hip joint; front view: centre between the hips
  trunk: number; // direction hip → shoulder
  head?: number; // relative to the trunk
  arm: Limb;
  armFar?: Limb; // defaults to `arm`
  leg: Limb;
  legFar?: Limb;
}

export interface Joints {
  hip: Vec;
  shoulder: Vec;
  head: Vec;
  trunk: number;
  elbow: Vec;
  wrist: Vec;
  elbowFar: Vec;
  wristFar: Vec;
  knee: Vec;
  ankle: Vec;
  kneeFar: Vec;
  ankleFar: Vec;
  foot: number;
  footFar: number;
  // front view only: the mirrored side
  hipL?: Vec;
  hipR?: Vec;
  shoulderL?: Vec;
  shoulderR?: Vec;
}

function chestPoint(shoulder: Vec, trunk: number, rel: Vec): Vec {
  const fwd = dir(trunk + 90);
  const down = scale(dir(trunk), -1);
  return add(shoulder, add(scale(fwd, rel[0]), scale(down, rel[1])));
}

function limb(a: Limb, b: Limb, t: number, root: Vec, L1: number, L2: number, shoulder: Vec, trunk: number, hipNow: Vec): { mid: Vec; end: Vec } {
  const k = lerp(a.fore ?? 1, b.fore ?? 1, t);
  const l1 = L1 * k * lerp(a.foreUpper ?? 1, b.foreUpper ?? 1, t);
  const l2 = L2 * k;
  if (a.angles && b.angles) {
    const u = lerp(a.angles[0], b.angles[0], t);
    const v = lerp(a.angles[1], b.angles[1], t);
    const mid = add(root, scale(dir(u), l1));
    return { mid, end: add(mid, scale(dir(v), l2)) };
  }
  if (!a.to || !b.to) throw new Error('A limb must use angles in both key poses, or targets in both.');
  let target: Vec;
  if ('chest' in a.to && 'chest' in b.to) target = chestPoint(shoulder, trunk, lerpV(a.to.chest, b.to.chest, t));
  else if ('hip' in a.to && 'hip' in b.to) target = add(hipNow, lerpV(a.to.hip, b.to.hip, t));
  else {
    const w = (x: Target, h: Vec) => ('at' in x ? x.at : 'hip' in x ? add(h, x.hip) : chestPoint(shoulder, trunk, x.chest));
    target = lerpV(w(a.to, hipNow), w(b.to, hipNow), t);
  }
  const bend = lerpV(a.bend ?? [1, 0], b.bend ?? [1, 0], t);
  return solveTwoBone(root, target, l1, l2, bend);
}

/** The figure between two key poses (t = 0 → a, t = 1 → b), side view. */
export function solveSide(a: Pose, b: Pose, t: number): Joints {
  const hip = lerpV(a.hip, b.hip, t);
  const trunk = lerp(a.trunk, b.trunk, t);
  const shoulder = add(hip, scale(dir(trunk), SEG.trunk));
  const head = add(shoulder, scale(dir(trunk + lerp(a.head ?? 0, b.head ?? 0, t)), SEG.neck));
  const arm = limb(a.arm, b.arm, t, shoulder, SEG.upperArm, SEG.forearm, shoulder, trunk, hip);
  const armF = limb(a.armFar ?? a.arm, b.armFar ?? b.arm, t, shoulder, SEG.upperArm, SEG.forearm, shoulder, trunk, hip);
  const leg = limb(a.leg, b.leg, t, hip, SEG.thigh, SEG.shank, shoulder, trunk, hip);
  const legF = limb(a.legFar ?? a.leg, b.legFar ?? b.leg, t, hip, SEG.thigh, SEG.shank, shoulder, trunk, hip);
  return {
    hip, shoulder, head, trunk,
    elbow: arm.mid, wrist: arm.end, elbowFar: armF.mid, wristFar: armF.end,
    knee: leg.mid, ankle: leg.end, kneeFar: legF.mid, ankleFar: legF.end,
    foot: lerp(a.leg.foot ?? 90, b.leg.foot ?? 90, t),
    footFar: lerp((a.legFar ?? a.leg).foot ?? 90, (b.legFar ?? b.leg).foot ?? 90, t)
  };
}

/**
 * Front view: the pose describes the figure's right side (screen left is
 * its right, so it is drawn at -x); the other side is its mirror image.
 * `arm` / `leg` angles are for the side drawn at +x.
 */
export function solveFront(a: Pose, b: Pose, t: number): Joints {
  const hip = lerpV(a.hip, b.hip, t);
  const shoulderC: Vec = [hip[0], hip[1] - SEG.trunk];
  const head: Vec = [hip[0], hip[1] - SEG.trunk - SEG.neck];
  const shoulderR: Vec = [hip[0] + SEG.shoulderHalf, shoulderC[1] + 3];
  const hipR: Vec = [hip[0] + SEG.hipHalf, hip[1]];
  const mirror = (p: Vec): Vec => [2 * hip[0] - p[0], p[1]];
  const arm = limb(a.arm, b.arm, t, shoulderR, SEG.upperArm, SEG.forearm, shoulderC, 0, hip);
  const leg = limb(a.leg, b.leg, t, hipR, SEG.thigh, SEG.shank, shoulderC, 0, hip);
  return {
    hip, shoulder: shoulderC, head, trunk: 0,
    elbow: arm.mid, wrist: arm.end, elbowFar: mirror(arm.mid), wristFar: mirror(arm.end),
    knee: leg.mid, ankle: leg.end, kneeFar: mirror(leg.mid), ankleFar: mirror(leg.end),
    foot: 180, footFar: 180,
    hipR, hipL: mirror(hipR), shoulderR, shoulderL: mirror(shoulderR)
  };
}
