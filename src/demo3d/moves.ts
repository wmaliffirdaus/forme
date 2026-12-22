// How each exercise moves. `pose(t, bad, rig, f)` gives the whole body at
// t = 0 (start) to 1 (finish). `bad` names a common mistake from content.ts.
// `f` holds small per-body offsets found by scripts/figures/fit.ts, so skin
// meets pads, floor and handles on every body.
// Metres and degrees: x = the figure's left, y = up, z = forward.
import { Quaternion } from 'three';
import { D, V, clamp, facing, mix, rot, type Chest, type Fit, type Foot, type Hand, type Pair, type Pose, type Rig, type Side, type Vec } from './body';

export interface Move {
  view: { yaw: number; pitch?: number; at: [number, number, number]; size: number };
  /** The joint whose path is drawn. */
  trace?: string;
  pose: (t: number, bad: string | null, rig: Rig, f: Fit) => Pose;
}

const both = <T>(make: (s: 1 | -1, side: Side) => T): Pair<T> => ({ L: make(1, 'L'), R: make(-1, 'R') });
/** 0 at both ends, 1 halfway. */
const arc = (t: number) => Math.sin(Math.PI * clamp(t, 0, 1));
/** A fitted offset, blended when there is one per part of the rep. */
const fit = (f: Fit, k: string, t = 0): number => {
  const a = f[k];
  if (a === undefined) return 0;
  if (typeof a === 'number') return a;
  const x = clamp(t, 0, 1) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(x));
  return mix(a[i]!, a[i + 1]!, x - i);
};
/** A direction in the side plane: 0 = up, 90 = forward, 180 = down, 270 = back. */
const yz = (deg: number, x = 0) => V(x, Math.cos(deg * D), Math.sin(deg * D));
/** Overhand and underhand grips on a straight bar. */
const over = (s: number) => V(-s, 0, 0);
const under = (s: number) => V(s, 0, 0);
/** Palms facing each other; the thumb stays on top as the forearm turns. */
const neutral = (d: Vec) => d.clone().cross(V(1, 0, 0));
const reach = (rig: Rig, k: number, dx: number, dz = 0) => Math.sqrt(Math.max(0, (rig.arm * k) ** 2 - dx ** 2 - dz ** 2));

interface Stand { z?: number; knee?: number; lean?: number; w?: number; yaw?: number; at?: number; heel?: number }
function standing(rig: Rig, { z = -0.035, knee = 6, lean = 0, w = 0.12, yaw = 8, at = 0.09, heel = 0 }: Stand = {}) {
  const feet = both<Foot>((s) => ({ at: [s * w, 0, at], yaw: s * yaw, heel, pole: V(s * 0.16, 0.1, 1) })), q = rot(lean);
  return { feet, pelvis: { p: rig.stand(feet, z, knee, q), q } };
}

/** Lying or leaning back with dumbbells: `a` is the backrest angle, 0 = flat. */
function dumbbellPress(rig: Rig, c: Chest, t: number, a: number, out: number): Pair<Hand> {
  const down = V(0, -Math.sin(a * D), Math.cos(a * D)), front = V(0, Math.cos(a * D), Math.sin(a * D)), l = rig.upper * 0.92;
  return both((s, side) => {
    const S = c.S[side];
    // Elbow at the bottom is just below the bench; the forearm stays upright.
    const low = S.clone().add(V(s * Math.sin(out * D) * l, 0, 0)).addScaledVector(down, Math.cos(out * D) * l).addScaledVector(front, -0.1).add(V(-s * 0.005, rig.fore, 0));
    const p = low.lerp(S.clone().add(V(s * 0.02, rig.arm * 0.972, 0.03)), 1 - t);
    p.x += s * 0.035 * arc(t);
    return { at: p, axis: V(-s, 0, out > 80 ? 0 : mix(0.12, 0.32, t)), pole: V(s * Math.sin(out * D), 0, 0).addScaledVector(down, Math.cos(out * D)).addScaledVector(front, -0.35), reach: -6 };
  });
}

/** Seated with the back against a pad reclined by `a` degrees. */
const seated = (rig: Rig, f: Fit, a: number, y = 0.6, z = 0): Pick<Pose, 'pelvis' | 'feet'> => ({
  pelvis: { p: V(0, y + fit(f, 'y'), z + fit(f, 'z')), q: rot(-a) },
  feet: both((s) => ({ at: [s * 0.2, 0, z + rig.thigh + 0.09], yaw: s * 10, pole: V(s * 0.2, 1, 0.5) }))
});

/** A handle on an arm that swings from a pivot above: the height for a given distance forward. */
export const swing = (z: number, pivotY: number, pivotZ: number, r: number) => pivotY - Math.sqrt(Math.max(0, r * r - (z - pivotZ) ** 2));

/** Curls: the upper arm hangs still and only the forearm turns, from `a0` to `a1` degrees. */
function curl(c: Chest, t: number, a0: number, a1: number, grip: Hand['axis'][], f: Fit, elbow = 0): Pair<Hand> {
  const a = mix(a0, a1, t) * D;
  return both((s, side) => ({
    upper: c.dir(s * (0.1 + fit(f, 'out')), -1, 0.06).applyAxisAngle(V(1, 0, 0), -elbow * D), fore: V(s * 0.04 * Math.cos(a), -Math.cos(a), Math.sin(a)),
    axis: grip[side === 'L' ? 0 : 1], pole: V(0, -0.2, -1)
  }));
}

function squat(t: number, bad: string | null, rig: Rig, lean: number, back = 0.26) {
  const cave = bad === 'knees' ? t : 0, lift = bad === 'heels' ? t : 0, early = bad === 'hips' ? arc(t) : 0;
  const feet = both<Foot>((s) => ({ at: [s * 0.2, 0, 0.09], yaw: s * 20, heel: lift * 28, pole: V(s * mix(0.36, 0.5, t) - s * cave * 0.56, 0.1, 1) }));
  const q = rot(mix(1, lean, t) + lift * 10 + early * 24);
  return { feet, pelvis: { p: rig.stand(feet, mix(-0.03, -back, t) + lift * 0.13 - early * 0.04, mix(7, 116, t) - early * 26, q), q }, lift, early };
}

function hinge(t: number, bad: string | null, rig: Rig, f: Fit) {
  const round = bad === 'round' ? t : 0, sq = bad === 'squat' ? t : 0;
  const feet = both<Foot>((s) => ({ at: [s * 0.13, 0, 0.09], yaw: s * 8, pole: V(s * 0.16, 0.1, 1) }));
  const q = rot(mix(1, (f.lean as number) || 71, t) - round * 26 - sq * 30);
  return { feet, round, sq, pelvis: { p: rig.stand(feet, mix(-0.045, -0.228, t) + sq * 0.05, mix(8, 24, t) + sq * 72, q), q }, spine: { flex: mix(0, -3, t) + round * 62 }, neck: mix(0, -14, t) - round * 6 };
}

/** The arms hang straight and hold a weight close to the legs. */
const hanging = (rig: Rig, c: Chest, x: number, z: number, s: number, side: Side) => {
  const S = c.S[side];
  return V(s * x, S.y - reach(rig, 0.998, x - Math.abs(S.x), z - S.z), z);
};

/** The body as one straight line from the ankles, `e` degrees above the floor. `face` -1 looks down, 1 looks up. */
function line(rig: Rig, ank: Vec, e: number, face: 1 | -1) {
  const up = V(0, Math.sin(e * D), face * -Math.cos(e * D)), long = rig.thigh + rig.shank - 0.002;
  return { p: V(0, ank.y, ank.z).addScaledVector(up, long), up, q: rot(face === 1 ? -90 + e : 90 - e) };
}

export const MOVES: Record<string, Move> = {
  // ───────────── Chest
  'barbell-bench-press': {
    view: { yaw: -52, pitch: 20, at: [0, 0.66, -0.02], size: 1.95 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const flare = bad === 'flare', up = bad === 'hips' ? arc(t * 0.9 + 0.1) : 0;
      return {
        pelvis: { p: V(0, 0.558 + fit(f, 'y') + up * 0.1, 0.17), q: rot(-90 + fit(f, 'tilt') - up * 14) },
        spine: { flex: -6 + up * 6 }, neck: -6, tuck: fit(f, 'tuck'),
        feet: both((s) => ({ at: [s * 0.27, 0, 0.64], yaw: s * 12, pole: V(s * 0.35, 1, 0.3) })),
        hands: (c) => both((s, side) => {
          const x = 0.37, S = c.S[side], high = V(s * x, S.y + reach(rig, 0.96, x - Math.abs(S.x)), S.z + 0.01), low = flare ? c.point(0, -0.01, 0.1 + fit(f, 'chest')) : c.point(0, -0.14, 0.12 + fit(f, 'chest'));
          const p = high.clone().lerp(low.setX(s * x), t);
          return { at: p, axis: over(s), pole: V(s * Math.sin((flare ? 90 : 55) * D), -0.35, Math.cos((flare ? 90 : 55) * D)), reach: -6 };
        })
      };
    }
  },
  'dumbbell-bench-press': {
    view: { yaw: -52, pitch: 20, at: [0, 0.62, 0.1], size: 1.75 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const up = bad === 'hips' ? arc(t * 0.9 + 0.1) : 0;
      return {
        pelvis: { p: V(0, 0.558 + fit(f, 'y') + up * 0.1, 0.17), q: rot(-90 + fit(f, 'tilt') - up * 14) },
        spine: { flex: -6 + up * 6 }, neck: -6, tuck: fit(f, 'tuck'),
        feet: both((s) => ({ at: [s * 0.27, 0, 0.64], yaw: s * 12, pole: V(s * 0.35, 1, 0.3) })),
        hands: (c) => dumbbellPress(rig, c, t, 0, bad === 'flare' ? 88 : 52)
      };
    }
  },
  'incline-dumbbell-press': {
    view: { yaw: -58, pitch: 12, at: [0, 0.74, 0.05], size: 1.85 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const a = bad === 'steep' ? 62 : 30, shrug = bad === 'shrug' ? 1 - t : 0;
      return {
        gear: { back: a },
        pelvis: { p: V(0, 0.54 + fit(f, 'y'), 0.12 + fit(f, 'z')), q: rot(-90 + a) }, spine: { flex: -5 }, neck: -5, tuck: fit(f, 'tuck'),
        feet: both((s) => ({ at: [s * 0.24, 0, 0.62], yaw: s * 12, pole: V(s * 0.3, 1, 0.3) })),
        hands: (c) => { const h = dumbbellPress(rig, c, t, a, 50); for (const s of ['L', 'R'] as const) { h[s].lift = shrug * 26; h[s].reach = -6 + shrug * 14; h[s].at!.y += shrug * 0.05; } return h; }
      };
    }
  },
  'machine-chest-press': {
    view: { yaw: -58, pitch: 10, at: [0, 0.86, 0.12], size: 2 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const low = bad === 'seat' ? 0.13 : 0, off = bad === 'lean' ? t : 0, b = seated(rig, f, 5, 0.6 - low, -0.1);
      return {
        ...b, gear: { seat: fit(f, 'seat') - low }, pelvis: { p: b.pelvis.p, q: rot(-5 + off * 4) }, spine: { flex: -4 + off * 26 }, neck: 2 - off * 10,
        hands: (c) => both((s) => {
          const z0 = c.S.L.z - off * 0.12 + rig.arm * 0.27, z = mix(z0, z0 + rig.arm * 0.6, t), at = V(s * 0.31, swing(z, 1.84, 0.28, 0.9), z);
          return { at, axis: over(s), pole: V(s * 0.95, mix(-0.55, -0.7, t), -0.45), reach: mix(-6, 6, t) + off * 10 };
        })
      };
    }
  },
  'cable-fly': {
    view: { yaw: -24, pitch: 10, at: [0, 1, 0.1], size: 2.45 }, trace: 'handR',
    pose: (t, bad, rig) => {
      const feet: Pair<Foot> = { L: { at: [0.1, 0, 0.36], yaw: 4, pole: V(0.1, 0.1, 1) }, R: { at: [-0.12, 0, -0.16], yaw: -10, heel: 22, pole: V(-0.1, 0.1, 1) } }, q = rot(9);
      const press = bad === 'press' ? 1 - t : 0, far = bad === 'far' ? 1 - t : 0;
      return {
        feet, pelvis: { p: rig.stand(feet, 0.02, 16, q), q }, neck: -6,
        hands: (c) => both((s, side) => {
          const a = (mix(84, -11, t) + far * 34) * D, r = rig.arm * mix(0.955, 0.965, t) * (1 - press * 0.36), S = c.S[side];
          return { at: S.clone().add(V(s * Math.sin(a) * r, mix(-0.03, -0.09, t), Math.cos(a) * r)), axis: V(0, 1, 0), pole: V(s * mix(0.1, 1, t), -0.45, mix(-1, -0.2, t)), reach: mix(-8, 14, t) };
        })
      };
    }
  },
  'push-up': {
    view: { yaw: -66, pitch: 12, at: [0, 0.3, 0.84], size: 2.1 }, trace: 'chest',
    pose: (t, bad, rig, f) => {
      const sag = bad === 'sag' ? 1 : 0, wide = bad === 'flare' ? t : 0;
      const feet = both<Foot>((s) => ({ at: [s * 0.09, 0.012, 0], heel: 74, pole: V(0, -1, 0.1) })), ank = rig.ankle('L', feet.L);
      const e = mix(fit(f, 'e0') + 21, fit(f, 'e1') + 9, t), l = line(rig, ank, e - sag * 6, -1), top = line(rig, ank, fit(f, 'e0') + 21, -1);
      const hz = top.p.z + top.up.z * 0.46 + 0.01;
      return {
        feet, pelvis: { p: l.p, q: rot(90 - e - sag * 9) }, spine: { flex: -sag * 24 }, neck: -6 + sag * 6,
        hands: () => both((s) => ({ at: V(s * mix(0.27, 0.3, wide), 0, hz), dir: V(0, 0, 1), palm: V(0, -1, 0), pole: V(s * mix(0.8, 1.6, wide), 0.7, mix(-1, -0.1, wide)), flat: true, offset: [0.07, 0.03], reach: mix(8, -4, t) }))
      };
    }
  },

  // ───────────── Back
  'lat-pulldown': {
    view: { yaw: -142, pitch: 8, at: [0, 1.08, 0.22], size: 2.35 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const back = bad === 'lean' ? t : 0, behind = bad === 'neck' ? 1 : 0, lean = -mix(5, 13, t) - back * 30 + behind * 22;
      return {
        gear: { pad: fit(f, 'pad') }, pelvis: { p: V(0, 0.605 + fit(f, 'y'), -0.03), q: rot(lean) }, spine: { flex: -2 * t - 2 }, neck: mix(-6, 8, t) + back * 12 + behind * 16,
        feet: both((s) => ({ at: [s * 0.19, 0, rig.thigh + 0.04], yaw: s * 8, pole: V(s * 0.15, 1, 0.5) })),
        hands: (c) => both((s, side) => {
          const S = c.S[side], top = V(s * 0.4, S.y + 0.042 + reach(rig, 0.985, 0.4 - Math.abs(S.x), 0.1 - S.z), 0.1 - behind * 0.05);
          const end = behind ? c.point(0, 0.035, -0.14).setX(s * 0.43) : c.point(0, -0.035, 0.185).setX(s * 0.4), p = top.lerp(end, t);
          if (!behind) p.z += 0.03 * arc(t);
          return { at: p, axis: over(s), pole: V(s * mix(1, 0.62, t), mix(-0.2, -1, t), mix(0.1, -0.22, t) - behind * 0.3) };
        })
      };
    }
  },
  'seated-cable-row': {
    view: { yaw: -68, pitch: 10, at: [0, 0.72, 0.42], size: 2.1 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const rock = bad === 'rock' ? t : 0, round = bad === 'round' ? 1 - t : 0, sole = facing(V(0, 0.97, -0.25), V(0, -0.25, -0.97)), y = 0.54 + fit(f, 'y');
      // Knees stay a little bent.
      const leg = Math.sqrt(rig.thigh ** 2 + rig.shank ** 2 + 2 * rig.thigh * rig.shank * Math.cos(22 * D)), zf = Math.sqrt(leg ** 2 - (y - 0.4) ** 2);
      return {
        pelvis: { p: V(0, y, 0), q: rot(mix(8, -4, t) - rock * 30 - round * 4) }, spine: { flex: -2 + round * 46 }, neck: -2 + rock * 14 - round * 10,
        feet: both((s) => ({ at: [s * 0.13, 0.46, zf + 0.022], q: sole, pole: V(s * 0.25, 1, 0) })),
        hands: (c) => both((s, side) => {
          const S = c.S[side], far = V(s * 0.045, 0.86, S.z + reach(rig, 0.985, Math.abs(S.x) - 0.045, S.y - 0.86) + 0.01), near = c.point(0, -0.27, 0.15 + fit(f, 'grip')).setX(s * 0.045);
          return { at: far.lerp(near, t), axis: V(0, 1, mix(0, 0.25, t)), pole: V(s * 0.35, mix(-1, -0.35, t), mix(-0.2, -1, t)), reach: mix(14, -12, t) };
        })
      };
    }
  },
  'one-arm-dumbbell-row': {
    view: { yaw: -66, pitch: 14, at: [0, 0.66, 0.16], size: 1.8 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const turned = bad === 'twist' ? t : 0, shrug = bad === 'shrug' ? t : 0, q = rot(80 + fit(f, 'lean'), 0, 0), y = 0.92 + fit(f, 'y'), p = V(0.07, y, 0);
      return {
        pelvis: { p, q }, spine: { flex: -4, twist: -turned * 40 }, neck: -14,
        feet: { L: { thigh: V(0.02, -1, 0.04), shank: V(0, 0.02, -1), pole: V(0, 0, 1), point: 62 }, R: { at: [-0.2, 0, 0.06], yaw: -10, pole: V(-0.1, 0.1, 1) } },
        hands: (c) => ({
          L: { at: V(0.13, 0.44, c.S.L.z + 0.06), dir: V(0, 0, 1), palm: V(0, -1, 0), pole: V(1, 0, -0.4), flat: true, offset: [0.07, 0.03] },
          R: (() => {
            const S = c.S.R, low = V(S.x - 0.02, S.y - rig.arm * 0.985 - 0.005, S.z), high = V(-0.21 - fit(f, 'out'), y - 0.12 + shrug * 0.03, 0.17 + shrug * 0.16);
            return { at: low.lerp(high, t), axis: V(0.05, 0, 1), pole: V(-0.25 - shrug * 0.6, 0.7, -1), lift: shrug * 30, reach: mix(10, -12, t) };
          })()
        })
      };
    }
  },
  'barbell-row': {
    view: { yaw: -60, pitch: 6, at: [0, 0.78, 0.02], size: 1.95 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const rise = bad === 'stand' ? t : 0, round = bad === 'round' ? 1 : 0, b = standing(rig, { z: -0.2 + rise * 0.1, knee: 26 - rise * 10, lean: 52 - rise * 34 - round * 20, w: 0.14 });
      return {
        ...b, spine: { flex: -3 + round * 50 }, neck: -18,
        hands: (c) => both((s, side) => {
          const S = c.S[side], x = 0.27, low = V(s * x, S.y - reach(rig, 0.99, x - Math.abs(S.x), 0.02), S.z - 0.02), high = c.point(0, -0.26, 0.13 + fit(f, 'grip')).setX(s * x);
          return { at: low.lerp(high, t), axis: over(s), pole: V(s * 0.55, 0.5, -1), reach: mix(10, -12, t) };
        })
      };
    }
  },
  'assisted-pull-up': {
    view: { yaw: -140, pitch: 4, at: [0, 1.34, 0.14], size: 2.5 }, trace: 'chest',
    pose: (t0, bad, _rig, f) => {
      const t = bad === 'half' ? mix(0.42, 1, t0) : t0, kick = bad === 'kick' ? arc(t0 * 0.9 + 0.05) : 0;
      const y = mix(1.07 + fit(f, 'y0'), 1.45 + fit(f, 'y1'), t);
      return {
        pelvis: { p: V(0, y, mix(-0.02, -0.12, t)), q: rot(-mix(3, 13, t) + kick * 8) }, spine: { flex: -3 * t }, neck: mix(-4, 8, t), gear: { kick },
        feet: both((s) => ({ thigh: yz(174 - kick * 42, s * 0.08), shank: yz(268 - kick * 30, s * 0.02), pole: V(0, 0.2, 1), point: 50 })),
        hands: () => both((s) => ({ at: V(s * 0.31, 2.08, 0.03), axis: over(s), pole: V(s * mix(1, 0.75, t), -1, mix(0.1, -0.1, t)) }))
      };
    }
  },
  'inverted-row': {
    view: { yaw: -62, pitch: 10, at: [0, 0.55, -0.75], size: 1.9 }, trace: 'chest',
    pose: (t, bad, rig, f) => {
      const sag = bad === 'sag' ? 1 : 0, crane = bad === 'crane' ? t : 0, ank = V(0, 0.075 + fit(f, 'heel'), 0), long = rig.thigh + rig.shank;
      const e1 = 31 + fit(f, 'e1'), e = mix(11 + fit(f, 'e0'), e1, t), l = line(rig, ank, e - sag * 5, 1), bz = -Math.cos(e1 * D) * (long + 0.32);
      const leg = l.up.clone().negate();
      return {
        gear: { z: bz }, pelvis: { p: l.p, q: rot(-90 + e + sag * 8) }, spine: { flex: sag * 20 }, neck: 6 + crane * 44,
        feet: both((s) => ({ thigh: leg.clone().setX(s * 0.02), shank: leg.clone().setX(s * 0.02), pole: V(0, 1, 0), point: 14 })),
        hands: () => both((s) => ({ at: V(s * 0.3, 0.9, bz), axis: over(s), pole: V(s * 0.75, -0.7, 0.7), reach: mix(10, -10, t) }))
      };
    }
  },

  // ───────────── Shoulders
  'seated-dumbbell-press': {
    view: { yaw: -36, pitch: 8, at: [0, 0.98, 0.1], size: 2.2 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const over_ = bad === 'arch' ? t : 0, fwd = bad === 'forward' ? t : 0, b = seated(rig, f, 6, 0.57, 0);
      return {
        ...b, gear: { back: 84 }, spine: { flex: -3 - over_ * 30 }, neck: 3 + over_ * 6, pelvis: { p: b.pelvis.p.clone().add(V(0, 0, over_ * 0.07)), q: rot(-6 + over_ * 6) },
        hands: (c) => both((s, side) => {
          const S = c.S[side], low = S.clone().add(V(s * 0.2, rig.fore - 0.13, 0.06)), high = S.clone().add(V(s * 0.03, rig.arm * 0.985 + 0.045, 0.01 + fwd * 0.26 - over_ * 0.02));
          if (fwd) high.y -= 0.07;
          const p = low.lerp(high, t); p.x += s * 0.05 * arc(t);
          return { at: p, axis: V(-s, 0, 0.12), pole: V(s, -1, 0.3) };
        })
      };
    }
  },
  'machine-shoulder-press': {
    view: { yaw: -40, pitch: 8, at: [0, 0.98, 0.1], size: 2.25 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const low = bad === 'seat' ? 0.12 : 0, over_ = bad === 'arch' ? t : 0, b = seated(rig, f, 6, 0.6 - low, 0);
      return {
        ...b, gear: { seat: fit(f, 'seat') - low }, spine: { flex: -3 - over_ * 30 }, neck: 3 + over_ * 6, pelvis: { p: b.pelvis.p.clone().add(V(0, 0, over_ * 0.07)), q: rot(-6 + over_ * 6) },
        hands: () => both((s) => {
          const y = mix(1.17, 1.17 + rig.arm * 0.63, t), z = -0.55 + Math.sqrt(0.74 ** 2 - (y - 1.36) ** 2) - 0.1;
          return { at: V(s * 0.31, y, z), axis: V(-s, 0, 0), pole: V(s, -1, 0.35) };
        })
      };
    }
  },
  'lateral-raise': {
    view: { yaw: -18, pitch: 6, at: [0, 0.9, 0], size: 2 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const sway = bad === 'swing' ? arc(t) : 0, high = bad === 'high' ? t : 0, b = standing(rig, { knee: 9 + sway * 12, lean: -sway * 14, z: -0.035 + sway * 0.05 });
      return {
        ...b, neck: sway * 8,
        hands: () => both((s) => {
          const a = mix(9 + fit(f, 'out'), 86, t) + high * 40, side = (x: number, z: number) => V(s * Math.sin(x * D), -Math.cos(x * D), z);
          return { upper: side(a, 0.1 + 0.12 * t), fore: side(a - 1, mix(0.24, 0.42, t)), axis: V(-s * 0.2, 0, 1), pole: V(-s * 0.1, 0.1, -1), lift: high * 14 };
        })
      };
    }
  },
  'face-pull': {
    view: { yaw: -128, pitch: 10, at: [0, 1.02, 0.32], size: 2.3 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const back = bad === 'lean' ? t : 0, low = bad === 'low' ? t : 0, b = standing(rig, { knee: 12, lean: -1 - 3 * t - back * 22, z: -0.04 + back * 0.09, w: 0.14 });
      return {
        ...b, neck: back * 14,
        hands: (c) => both((s, side) => {
          const S = c.S[side], far = V(s * 0.06, S.y - 0.03, S.z + reach(rig, 0.985, Math.abs(S.x) - 0.06, 0.03) + 0.03), near = low ? c.point(s * 0.17, -0.1, 0.17) : c.point(s * (0.21 + fit(f, 'out')), 0.17, 0.05);
          return { at: far.lerp(near, t), axis: V(-s * 0.25 * t, mix(1, 0.35, t) + low * 0.6, -t + low), pole: V(s, low ? -0.8 : mix(-0.3, 0.12, t), mix(-0.2, -0.15, t)), reach: mix(12, -14, t) };
        })
      };
    }
  },
  'overhead-press': {
    view: { yaw: -34, pitch: 6, at: [0, 1.1, 0], size: 2.45 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const back = bad === 'lean' ? t : 0, fwd = bad === 'forward' ? t : 0, b = standing(rig, { knee: 5, lean: -1 - back * 5, z: -0.035 + back * 0.09 });
      return {
        ...b, spine: { flex: -2 - back * 24 }, neck: -13 * arc(clamp(t * 1.5, 0, 1)) - 2 + back * 12,
        hands: (c) => both((s, side) => {
          const x = 0.31, S = c.S[side], low = c.point(0, 0.015, 0.13 + fit(f, 'grip')).setX(s * x), high = V(s * x, S.y + reach(rig, 0.985, x - Math.abs(S.x)) + 0.05, S.z + 0.02 + fwd * 0.24 - back * 0.03);
          if (fwd) high.y -= 0.05;
          const p = low.clone().lerp(high, t);
          p.z = mix(low.z + 0.012 * arc(t), high.z, clamp((t - 0.45) / 0.55, 0, 1) ** 1.2);
          return { at: p, axis: over(s), pole: V(s * mix(0.35, 0.8, t), -1, 0.55) };
        })
      };
    }
  },

  // ───────────── Biceps
  'dumbbell-curl': {
    view: { yaw: -48, pitch: 6, at: [0, 0.9, 0], size: 1.95 }, trace: 'handR',
    pose: (t, bad, rig, f) => curlPose(t, bad, rig, f, 12, 142, [under(1), under(-1)])
  },
  'cable-curl': {
    view: { yaw: -58, pitch: 8, at: [0, 0.86, 0.3], size: 2.05 }, trace: 'handR',
    pose: (t, bad, rig, f) => curlPose(t, bad, rig, f, 16, 138, [under(1), under(-1)])
  },
  'hammer-curl': {
    view: { yaw: -48, pitch: 6, at: [0, 0.9, 0], size: 1.95 }, trace: 'handR',
    pose: (t, bad, rig, f) => curlPose(t, bad, rig, f, 8, 140, [neutral, neutral])
  },
  'barbell-curl': {
    view: { yaw: -48, pitch: 6, at: [0, 0.9, 0], size: 1.95 }, trace: 'handR',
    pose: (t, bad, rig, f) => curlPose(t, bad, rig, f, 16, 140, [under(1), under(-1)])
  },

  // ───────────── Triceps
  'rope-pushdown': {
    view: { yaw: -58, pitch: 6, at: [0, 1.02, 0.24], size: 2.35 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const drift = bad === 'elbows' ? 1 - t : 0, over_ = bad === 'lean' ? 1 : 0, b = standing(rig, { knee: 12, lean: 10 + over_ * 24, z: -0.06 - over_ * 0.08 });
      return {
        ...b, neck: -4 - over_ * 8,
        hands: (c) => {
          const h = curl(c, t, 118, 6, [neutral, neutral], f, drift * 42 + 10 + over_ * 6);
          for (const [k, s] of [['L', 1], ['R', -1]] as const) { h[k].fore!.x = s * mix(-0.62, 0.12, t); h[k].fore!.normalize(); }
          return h;
        }
      };
    }
  },
  'overhead-dumbbell-extension': {
    view: { yaw: -112, pitch: 8, at: [0, 1.02, 0.04], size: 2.2 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const flare = bad === 'flare' ? 1 : 0, arch = bad === 'arch' ? 1 : 0, b = seated(rig, f, 4, 0.57, 0);
      return {
        ...b, gear: { back: 86 }, spine: { flex: -2 - arch * 26 }, neck: 10, pelvis: { p: b.pelvis.p.clone().add(V(0, 0, arch * 0.07)), q: rot(-4 + arch * 8) },
        hands: (c) => both((s) => {
          const S = c.S.L, y0 = S.y + 0.05 + rig.arm * 0.89, high = V(0, y0, S.z - 0.03 - fit(f, 'behind')), a = 112 * D * t, E = V(0, S.y + rig.upper + 0.03, S.z + 0.02);
          const r = Math.hypot(high.y - E.y, high.z - E.z), a0 = Math.atan2(-(high.z - E.z), high.y - E.y), p = V(s * 0.042, E.y + r * Math.cos(a0 + a), E.z - r * Math.sin(a0 + a));
          return { at: p, dir: V(-s * 0.4, 0.1 - 0.5 * t, -1), palm: V(0, 1, -0.1), pole: V(s * (0.1 + flare * 1.3), mix(0.5, 1.4, t), mix(1, 0.45, t) - flare * 0.4), curl: 0.42, thumb: 0.35, offset: [0.07, 0.02], lift: 8 };
        })
      };
    }
  },
  'bench-dip': {
    view: { yaw: -70, pitch: 10, at: [0, 0.55, 0.16], size: 1.65 }, trace: 'hips',
    pose: (t, bad, _rig, f) => {
      const deep = bad === 'deep' ? t : 0, away = bad === 'away' ? 0.17 : 0;
      return {
        pelvis: { p: V(0, mix(0.54 + fit(f, 'y0'), 0.33 + fit(f, 'y1'), t) - deep * 0.12, 0.05 + fit(f, 'z') + away), q: rot(-4 - 4 * t) }, spine: { flex: 2 }, neck: -2,
        feet: both((s) => ({ at: [s * 0.13, 0, 0.6], yaw: s * 6, pole: V(s * 0.1, 1, 0.3) })),
        hands: () => both((s) => ({ at: V(s * 0.24, 0.44, -0.13), dir: V(0, 0, 1), palm: V(0, -1, 0), pole: V(s * 0.12, 0.1, -1), curl: 0.3, thumb: 0, offset: [0.07, 0.022] }))
      };
    }
  },

  // ───────────── Legs
  'goblet-squat': {
    view: { yaw: -40, at: [0, 0.86, 0], size: 1.95 },
    pose: (t, bad, rig, f) => {
      const b = squat(t, bad, rig, 33);
      return {
        ...b, gear: { z: 0.2 + fit(f, 'z') }, spine: { flex: mix(0, -4, t) }, neck: mix(0, -20, t) - b.lift * 5,
        hands: (c) => both((s) => ({ at: c.point(s * 0.042, -0.128, 0.2 + fit(f, 'z')), dir: c.dir(-s * 0.35, 0.42, 1), palm: c.dir(-s * 0.35, 1, -0.3), pole: c.dir(s * 0.5, -1, -0.1), curl: 0.5, thumb: 0.45, offset: [0.07, 0.02] }))
      };
    }
  },
  'back-squat': {
    view: { yaw: -44, at: [0, 0.88, -0.02], size: 2.05 }, trace: 'hips',
    pose: (t, bad, rig, f) => {
      const b = squat(t, bad, rig, 43, 0.27), round = bad === 'round' ? t : 0;
      return {
        ...b, spine: { flex: mix(0, -3, t) + round * 40 }, neck: mix(-3, -24, t),
        hands: (c) => both((s) => ({ at: V(s * 0.36, 0, 0).add(c.point(0, 0.03, -0.1 - fit(f, 'bar')).setX(0)), axis: over(s), pole: V(s * 0.2, -1, -0.35), reach: -14 }))
      };
    }
  },
  'leg-press': {
    view: { yaw: -68, pitch: 12, at: [0, 0.68, 0.22], size: 1.95 }, trace: 'footR',
    pose: (t, bad, rig, f) => {
      const roll = bad === 'deep' ? t : 0, lock = bad === 'lock' ? 1 - t : 0, k = mix(20 - lock * 19, 92 + roll * 34, t), u = V(0, Math.SQRT1_2, Math.SQRT1_2), v = V(0, Math.SQRT1_2, -Math.SQRT1_2);
      const q = facing(v, u.clone().negate()), hips = V(0, 0.44 + fit(f, 'y') + roll * 0.05, fit(f, 'z') + roll * 0.02), pel = rot(-46 - roll * 22);
      const far = Math.sqrt(rig.thigh ** 2 + rig.shank ** 2 + 2 * rig.thigh * rig.shank * Math.cos(k * D));
      return {
        pelvis: { p: hips, q: pel }, spine: { flex: 4 + roll * 24 }, neck: 2, tuck: fit(f, 'tuck'),
        feet: both((s, side) => {
          const H = rig.hip(side, pel).add(hips), dx = s * 0.17 - H.x, up = 0.06, d = Math.sqrt(far ** 2 - dx ** 2 - up ** 2), r = rig.side[side];
          const ank = H.clone().add(V(dx, 0, 0)).addScaledVector(u, d).addScaledVector(v, up), b = r.ball.clone().sub(r.A).applyQuaternion(q).add(ank);
          return { at: [b.x, b.y, b.z], q, pole: v.clone().add(V(s * 0.35, 0, 0)) };
        }),
        hands: () => both((s) => ({ at: V(s * 0.3, 0.44, -0.06), axis: V(0, 0, 1), pole: V(s * 0.6, 0.3, -1) }))
      };
    }
  },
  'leg-extension': {
    view: { yaw: -62, pitch: 10, at: [0, 0.76, 0.16], size: 1.85 }, trace: 'ankleR',
    pose: (t0, bad, rig, f) => {
      const t = bad === 'half' ? t0 * 0.6 : t0, up = bad === 'lift' ? t : 0, b = seated(rig, f, 6, 0.72, 0), a = mix(174, 93, t);
      return {
        pelvis: { p: b.pelvis.p.clone().add(V(0, up * 0.07, -up * 0.01)), q: rot(-6 - up * 12) }, spine: { flex: -2 - up * 8 }, neck: 2 + up * 10, gear: { roll: fit(f, 'roll') },
        feet: both((s) => ({ thigh: yz(91 + up * 8, s * 0.06), shank: yz(a, s * 0.02), pole: V(0, 1, 0.3), point: 12 })),
        hands: () => both((s) => ({ at: V(s * 0.27, 0.66, 0.03), axis: V(0, 0.1, 1), pole: V(s * 0.4, 0, -1) }))
      };
    }
  },
  'lying-leg-curl': {
    view: { yaw: -66, pitch: 14, at: [0, 0.66, 0], size: 2 }, trace: 'ankleR',
    pose: (t0, bad, _rig, f) => {
      const t = bad === 'half' ? t0 * 0.5 : t0, up = bad === 'hips' ? t : 0, a = mix(273, 382, t);
      return {
        pelvis: { p: V(0, 0.74 + fit(f, 'y') + up * 0.11, 0), q: rot(88 + fit(f, 'tilt') + up * 14) }, spine: { flex: -6 - up * 14 }, neck: -26, gear: { roll: fit(f, 'roll') },
        feet: both((s) => ({ thigh: yz(268 - up * 14, s * 0.06), shank: yz(a, s * 0.02), pole: V(0, -1, -0.3), point: 20 })),
        hands: (c) => both((s) => ({ at: V(s * 0.25, 0.44, c.S.L.z + 0.12), axis: V(-s * 0.2, 0, 1), pole: V(s, 0.1, -0.5) }))
      };
    }
  },
  'dumbbell-split-squat': {
    view: { yaw: -66, pitch: 6, at: [0, 0.84, 0], size: 1.95 }, trace: 'hips',
    pose: (t, bad, rig, f) => {
      const heel = bad === 'heel' ? t : 0, w = bad === 'narrow' ? -0.015 : 0.1, q = rot(mix(1, 5, t) + heel * 4);
      const feet: Pair<Foot> = { R: { at: [-w, 0, 0.42], yaw: -4, heel: heel * 26, pole: V(-0.12, 0.1, 1) }, L: { at: [w, 0.01, -0.42], yaw: 2, heel: mix(38, 54, t), pole: V(0.05, -0.5, 1) } };
      const p = rig.stand(feet, mix(-0.02, 0.005, t) + heel * 0.13, mix(16, 92, t) + heel * 6, q, 'R');
      return { feet, pelvis: { p, q }, spine: { side: bad === 'narrow' ? -7 : 0 }, neck: -3, hands: (c) => both((s) => ({ upper: c.dir(s * (0.17 + fit(f, 'out')), -1, 0.02), fore: V(s * 0.05, -1, 0.1), axis: neutral, pole: V(0, 0, -1) })) };
    }
  },
  'standing-calf-raise': {
    view: { yaw: -62, pitch: 6, at: [0, 1.02, 0.14], size: 2.2 }, trace: 'ankleR',
    pose: (t0, bad, rig, f) => {
      const t = bad === 'half' ? mix(0.4, 0.62, t0) : t0, bend = bad === 'knees' ? 1 - t0 : 0;
      const feet = both<Foot>((s) => ({ at: [s * 0.1, 0.12, 0], yaw: s * 4, heel: mix(-17, 38, t), pole: V(s * 0.1, 0.1, 1) })), q = rot(1 + bend * 6);
      return {
        feet, pelvis: { p: rig.stand(feet, mix(-0.1, -0.055, t) - bend * 0.05, 4 + bend * 48, q), q }, neck: -2, gear: { pad: fit(f, 'pad') },
        hands: (c) => both((s) => ({ at: c.point(s * 0.2, 0.0, 0.24), axis: c.dir(0, 0.35, -1), pole: V(s * 0.5, -1, 0) }))
      };
    }
  },

  // ───────────── Glutes and hamstrings
  'romanian-deadlift': {
    view: { yaw: -62, at: [0, 0.82, -0.02], size: 1.95 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const b = hinge(t, bad, rig, f);
      return { ...b, hands: (c) => both((s, side) => ({ at: hanging(rig, c, 0.275, mix(0.045, 0.055, t) + fit(f, 'z', t) + b.round * 0.16 + b.sq * 0.13, s, side), axis: over(s), pole: V(s * 0.5, 0, -1), reach: 2 })) };
    }
  },
  'dumbbell-romanian-deadlift': {
    view: { yaw: -56, at: [0, 0.82, -0.02], size: 1.95 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const b = hinge(t, bad, rig, f), drift = bad === 'drift' ? t * 0.2 : 0;
      return { ...b, hands: (c) => both((s, side) => ({ at: hanging(rig, c, 0.15, mix(0.045, 0.055, t) + fit(f, 'z', t) + b.sq * 0.13 + drift, s, side), axis: V(-s, 0, 0.15), pole: V(s * 0.8, 0, -1), reach: 2 })) };
    }
  },
  'hip-thrust': {
    view: { yaw: -40, pitch: 17, at: [0, 0.4, 0.05], size: 1.95 }, trace: 'hips',
    pose: (t, bad, rig, f) => {
      const arch = bad === 'arch' ? t : 0, far = bad === 'feet' ? 0.2 : 0;
      // The body turns about the bench edge, under the shoulder blades.
      const body = (k: number) => { const q = rot(-90 + mix(36, 1, k)); return { q, p: V(0, 0.45 + fit(f, 'edge', k), -0.33).sub(V(0, 0.29, -0.1).applyQuaternion(q)) }; };
      const b = body(t), top = body(1), z = top.p.z + rig.thigh + 0.14 + far;
      const bar = b.p.clone().add(V(0, 0.05, 0.13 + fit(f, 'bar', t)).applyQuaternion(b.q));
      return {
        pelvis: { p: b.p.clone().add(V(0, arch * 0.05, 0)), q: b.q.clone().multiply(rot(arch * 10)) }, spine: { flex: 2 - arch * 30 }, neck: mix(16, 34, t),
        feet: both((s) => ({ at: [s * 0.18, 0, z], yaw: s * 10, pole: V(s * 0.25, 1, 0.1) })),
        hands: () => both((s) => ({ at: V(s * 0.33, bar.y + arch * 0.05, bar.z), axis: over(s), pole: V(s, 0.1, -0.6) }))
      };
    }
  },
  'glute-bridge': {
    view: { yaw: -66, pitch: 14, at: [0, 0.24, 0], size: 1.6 }, trace: 'hips',
    pose: (t, bad, _rig, f) => {
      const arch = bad === 'arch' ? t : 0, toes = bad === 'toes' ? t : 0, e = mix(0, 25 + fit(f, 'e1'), t);
      const S = V(0, 0.1 + fit(f, 'y', t), -0.36), p = S.clone().add(V(0, Math.sin(e * D), Math.cos(e * D)).multiplyScalar(0.46)).add(V(0, -0.028, 0));
      return {
        pelvis: { p: p.add(V(0, arch * 0.045, 0)), q: rot(-90 - e + arch * 10) }, spine: { flex: 4 * (1 - t) - arch * 34 }, neck: -4 + e * 0.95, tuck: fit(f, 'tuck', t),
        feet: both((s) => ({ at: [s * 0.12, 0, 0.53], yaw: s * 4, heel: toes * 26, pole: V(s * 0.1, 1, 0.2) })),
        hands: () => both((s) => ({ at: V(s * 0.27, 0, 0.1), dir: V(0, 0, 1), palm: V(0, -1, 0), pole: V(s, 0.15, -0.3), flat: true, offset: [0.07, 0.03] }))
      };
    }
  },
  'cable-kickback': {
    view: { yaw: -68, pitch: 6, at: [0, 0.86, 0.1], size: 2 }, trace: 'ankleR',
    pose: (t, bad, rig) => {
      const arch = bad === 'arch' ? t : 0, tip = bad === 'lean' ? t : 0, feet = { L: { at: [0.09, 0, 0.07], yaw: 4, pole: V(0.05, 0.1, 1) } } as Pair<Foot>, q = rot(24 + tip * 26 + arch * 6), p = rig.stand(feet, -0.1 - tip * 0.05, 16, q);
      const a = mix(162, 206, t) + arch * 16 + tip * 12;
      feet.R = { thigh: yz(a, -0.02), shank: yz(a + mix(56, 14, t) + 46 * arc(t), 0), pole: V(0, 0.1, 1), point: mix(0, 20, t) };
      return {
        feet, pelvis: { p, q }, spine: { flex: -2 - arch * 28 }, neck: -10,
        hands: () => both((s) => ({ at: V(s * 0.24, 1.12, 0.5), axis: V(0, 1, 0), pole: V(s * 0.6, -1, -0.2) }))
      };
    }
  },

  // ───────────── Core
  plank: {
    view: { yaw: -66, pitch: 10, at: [0, 0.26, 0.84], size: 2.1 }, trace: 'hips',
    pose: (t, bad, rig, f) => {
      const sag = bad === 'sag' ? t : 0, pike = bad === 'pike' ? t : 0;
      const feet = both<Foot>((s) => ({ at: [s * 0.09, 0.012, 0], heel: 68, pole: V(0, -1, 0.1) })), ank = rig.ankle('L', feet.L);
      const flat = line(rig, ank, 8.5 + fit(f, 'e1'), -1), top = flat.p.clone().addScaledVector(flat.up, 0.46);
      // It starts on the knees with the shoulders a little behind the elbows.
      const shift = (1 - t) * 0.09, S = top.clone().add(V(0, 0, -shift)), e = mix(fit(f, 'e0') + 14, 8.5 + fit(f, 'e1'), t) + sag * 13 - pike * 30;
      const p = S.clone().add(V(0, -Math.sin(e * D), -Math.cos(e * D)).multiplyScalar(0.46));
      return {
        feet, pelvis: { p, q: rot(90 - e + sag * 4) }, spine: { flex: -sag * 16 + pike * 6 }, neck: -4 + sag * 10,
        hands: () => both((s) => ({ upper: V(s * 0.02, -1, shift / rig.upper), fore: V(-s * 0.16, -0.06, 1), dir: V(-s * 0.1, 0, 1), palm: V(0, -1, 0), pole: V(0, 0, -1), flat: true, reach: 10 }))
      };
    }
  },
  'dead-bug': {
    view: { yaw: -62, pitch: 16, at: [0, 0.3, -0.05], size: 1.75 }, trace: 'ankleR',
    pose: (t, bad, _rig, f) => {
      const arch = bad === 'arch' ? t : 0;
      return {
        pelvis: { p: V(0, 0.11 + fit(f, 'y', t), 0.1), q: rot(-90 + fit(f, 'tilt') + arch * 9) }, spine: { flex: 4 - arch * 34 }, neck: -4, tuck: fit(f, 'tuck'),
        feet: {
          L: { thigh: yz(2, 0.08), shank: yz(90), pole: V(0, 1, -0.2), point: 4 },
          R: { thigh: yz(mix(2, 79, t), -0.08), shank: yz(mix(90, 82, t)), pole: V(0, 1, -0.2), point: mix(4, 14, t) }
        },
        hands: () => ({
          L: { upper: yz(mix(0, -83, t), 0.06), fore: yz(mix(0, -85, t)), dir: yz(mix(0, -85, t)), palm: yz(mix(90, 5, t), -0.6), pole: yz(mix(-90, -170, t), 0.4), curl: 0.12, thumb: 0.05 },
          R: { upper: yz(0, -0.06), fore: yz(0), dir: yz(0), palm: yz(90, 0.6), pole: yz(-90, -0.4), curl: 0.12, thumb: 0.05 }
        })
      };
    }
  },
  'bird-dog': {
    view: { yaw: -66, pitch: 12, at: [0, 0.42, 0.14], size: 2.3 }, trace: 'handR',
    pose: (t, bad, _rig, f) => {
      const roll = bad === 'rotate' ? t : 0, arch = bad === 'arch' ? t : 0, q = new Quaternion().setFromAxisAngle(V(0, 0, 1), roll * 24 * D).multiply(rot(86 + fit(f, 'lean') - arch * 6));
      const p = V(0, 0.48 + fit(f, 'y'), 0);
      return {
        pelvis: { p, q }, spine: { flex: -2 - arch * 28 }, neck: -8 - arch * 6,
        feet: {
          R: { thigh: yz(180, 0), shank: yz(270), pole: V(0, 0, 1), point: 62 },
          L: { thigh: yz(mix(180, 270 + arch * 14, t)), shank: yz(mix(270, 270 + arch * 12, t)), pole: yz(mix(90, 180, t)), point: mix(62, 24, t) }
        },
        hands: (c) => {
          const z = c.S.L.z + 0.03;
          return {
            L: { at: V(0.17, 0, z), dir: V(0, 0, 1), palm: V(0, -1, 0), pole: V(0.5, 0, -1), flat: true, offset: [0.07, 0.03] },
            R: { at: V(-0.17, 0, z).lerp(V(-0.17, c.S.R.y + 0.07, c.S.R.z + 0.54), t).add(V(0, 0.03 * arc(t), -0.12 * arc(t))), dir: V(0, 0, 1), palm: V(t, t - 1, 0), pole: V(-0.5, mix(0, -1, t), mix(-1, 0, t)), flat: true, offset: [0.07, 0.03] }
          };
        }
      };
    }
  },
  'pallof-press': {
    view: { yaw: -30, pitch: 10, at: [0.25, 0.98, 0.1], size: 2.25 }, trace: 'handR',
    pose: (t, bad, rig, f) => {
      const turned = bad === 'twist' ? t : 0, tip = bad === 'lean' ? 1 : 0, b = standing(rig, { knee: 16, lean: 2, w: 0.17, z: -0.05 });
      return {
        ...b, pelvis: { p: b.pelvis.p.clone().add(V(-tip * 0.06, 0, 0)), q: b.pelvis.q.clone().multiply(rot(0, turned * 12, 0)) }, spine: { twist: turned * 34, side: tip * 16 },
        hands: (c) => both((s) => ({ at: c.point(s * 0.044, -0.1, mix(0.16 + fit(f, 'grip'), rig.arm * 0.95, t)), axis: c.dir(-s, 0, 0), pole: c.dir(s * mix(1, 0.6, t), -1, -0.1), reach: mix(0, 12, t) }))
      };
    }
  }
};

function curlPose(t: number, bad: string | null, rig: Rig, f: Fit, a0: number, a1: number, grip: Hand['axis'][]): Pose {
  const sway = bad === 'swing' ? t : 0, fwd = bad === 'elbows' ? t : 0;
  const b = standing(rig, { knee: 6 + arc(t) * sway * 14, lean: -sway * 6, z: -0.035 + sway * 0.06 });
  return { ...b, spine: { flex: -sway * 16 }, neck: sway * 12, hands: (c) => curl(c, t, a0 + fit(f, 'front'), a1, grip, f, fwd * 38) };
}

export const poseOf = (slug: string, t: number, bad: string | null, rig: Rig): Pose => MOVES[slug]!.pose(t, bad, rig, rig.m.fit[slug] ?? {});
