// Demonstration data: how each exercise moves, what it works and how to set
// up for it. Coordinates are centimetres, floor at y = 0, y grows downwards;
// see rig.ts for the angle convention.
import { solveFront, solveSide, type Joints, type Pose, type Vec } from './rig';
export type { Zone } from './muscles';
import { MORE } from './more';


export type Prop =
  | { kind: 'floor' }
  /** A static outline (bench, frame, pad) as an SVG path in world units. */
  | { kind: 'shape'; d: string; layer?: 'back' | 'front'; solid?: boolean }
  /** Dumbbell seen end-on (handle points at the viewer). */
  | { kind: 'dumbbell'; hand: 'near' | 'far' | 'both'; grip?: 'neutral' }
  /** One dumbbell held upright against the chest with both hands. */
  | { kind: 'goblet' }
  /** A cable from a fixed pulley to the hand. */
  | { kind: 'cable'; from: Vec; hand?: 'near' | 'both'; to?: 'wrist' | 'ankle' | 'hands'; lever?: boolean }
  /** A loaded barbell: end-on plate in the side view, full bar in the front view. */
  | { kind: 'barbell' }
  /** A foam roller pad on the shin / ankle or on top of the shoulders. */
  | { kind: 'roller'; at: 'ankle' | 'shoulder'; side?: 1 | -1; pivot?: Vec }
  /** The kneeling pad of an assisted pull-up machine, moving with the knees. */
  | { kind: 'kneePad'; pivot: Vec }
  /** A straight bar held in the hands, seen end-on (side) or full width (front). */
  | { kind: 'bar'; width?: number }
  /** A foot plate under the soles, moving with the feet. */
  | { kind: 'platform'; length: number; rail?: [Vec, Vec] };

export interface View {
  label: 'Side' | 'Front';
  /** [x, y, width, height]; the player keeps a 5:4 frame. */
  /** [x, y, width, height]; computed from the movement when left out. */
  box?: [number, number, number, number];
  start: Pose;
  /** Optional halfway pose, for paths that are not a straight blend (e.g. elbows sweeping down and out). */
  mid?: Pose;
  end: Pose;
  props: Prop[];
  /** The point whose path is drawn as the range of motion. */
  trace: 'wrist' | 'hip' | 'ankle';
}

export interface Phase {
  /** What the lifter does in this part of the rep. */
  label: string;
  seconds: number;
}

export interface Demo {
  slug: string;
  views: View[];
  /**
   * One rep: start → finish → start. `out` moves start → finish, `back`
   * finish → start. `hold` pauses at the finish position, `rest` at the start.
   */
  tempo: { out: Phase; hold: number; back: Phase; rest: number };
  /** Start / finish captions for the step buttons. */
  positions: { start: string; finish: string };
  /** How to use it, in the order you would set up. */
  setup: { title: string; text: string }[];
}

const STAND = -91; // hip joint height when standing tall (ankle 7 + shank 42 + thigh 42)

const BASE: Demo[] = [
  {
    slug: 'goblet-squat',
    tempo: { out: { label: 'Sit down between your heels', seconds: 2 }, hold: 0.4, back: { label: 'Drive up through the whole foot', seconds: 1.3 }, rest: 0.8 },
    positions: { start: 'Standing tall, dumbbell at the chest', finish: 'Thighs about parallel, heels down' },
    setup: [
      { title: 'Position', text: 'Stand with feet shoulder width apart, toes turned out slightly.' },
      { title: 'Hands', text: 'Cup the top end of one dumbbell with both hands, held upright against your chest.' },
      { title: 'Feet', text: 'Whole foot on the floor. Weight over the middle of the foot, heels never lift.' },
      { title: 'Movement', text: 'Hips go down and slightly back while the knees travel forward over the toes. Chest stays tall.' },
      { title: 'Range', text: 'Lower until your thighs are about parallel to the floor, or as deep as you can with heels down and a flat back.' }
    ],
    views: [
      {
        label: 'Side',
        box: [-95, -186, 240, 192],
        trace: 'hip',
        start: { hip: [0, STAND], trunk: 2, head: -2, arm: { to: { chest: [13, 9] }, bend: [0.2, 1] }, leg: { to: { at: [0, -7] }, bend: [1, 0] } },
        end: { hip: [-24, -44], trunk: 28, head: -22, arm: { to: { chest: [13, 9] }, bend: [0.2, 1] }, leg: { to: { at: [0, -7] }, bend: [1, 0] } },
        props: [{ kind: 'floor' }, { kind: 'goblet' }]
      },
      {
        label: 'Front',
        box: [-120, -186, 240, 192],
        trace: 'hip',
        start: { hip: [0, STAND], trunk: 0, arm: { to: { hip: [5, -36] }, bend: [0.4, 1], fore: 0.62 }, leg: { to: { at: [15, -7] }, bend: [1, 0] } },
        end: { hip: [0, -46], trunk: 0, arm: { to: { hip: [5, -31] }, bend: [0.4, 1], fore: 0.62 }, leg: { to: { at: [15, -7] }, bend: [1, 0], fore: 0.48 } },
        props: [{ kind: 'floor' }, { kind: 'goblet' }]
      }
    ]
  },
  {
    slug: 'dumbbell-bench-press',
    tempo: { out: { label: 'Lower the dumbbells to chest level', seconds: 2 }, hold: 0.3, back: { label: 'Press up over the chest', seconds: 1.2 }, rest: 0.7 },
    positions: { start: 'Arms straight above the chest', finish: 'Dumbbells beside the chest, elbows just below the bench' },
    setup: [
      { title: 'Position', text: 'Lie on a flat bench with head, upper back and hips on the pad. Shoulder blades pulled back and down.' },
      { title: 'Hands', text: 'Hold the dumbbells with palms facing your feet, wrists straight and stacked over the elbows.' },
      { title: 'Feet', text: 'Feet flat on the floor, a little wider than the hips, knees bent at about 90°.' },
      { title: 'Movement', text: 'Lower the dumbbells down and slightly out, elbows about 45° from your body, then press back up and slightly in.' },
      { title: 'Range', text: 'Stop when the dumbbells are level with your chest and your elbows are just below the bench.' }
    ],
    views: [
      {
        label: 'Side',
        box: [-82, -138, 210, 168],
        trace: 'wrist',
        start: { hip: [32, -54], trunk: -90, head: 0, arm: { to: { at: [-15, -111] }, bend: [0.2, 1] }, leg: { to: { at: [66, -7] }, bend: [0.2, -1], foot: 90 } },
        end: { hip: [32, -54], trunk: -90, head: 0, arm: { to: { at: [-13, -70] }, bend: [0.15, 1], fore: 0.64 }, leg: { to: { at: [66, -7] }, bend: [0.2, -1], foot: 90 } },
        props: [
          { kind: 'floor' },
          { kind: 'shape', layer: 'back', solid: true, d: 'M -60 -44 L 40 -44 L 40 -36 L -60 -36 Z' },
          { kind: 'shape', layer: 'back', d: 'M -45 -36 L -45 0 M 26 -36 L 26 0 M -54 0 L -36 0 M 17 0 L 35 0' },
          { kind: 'dumbbell', hand: 'both' }
        ]
      }
    ]
  },
  {
    slug: 'lat-pulldown',
    tempo: { out: { label: 'Pull elbows down to your ribs', seconds: 1.2 }, hold: 0.4, back: { label: 'Let the bar rise with control', seconds: 2 }, rest: 0.6 },
    positions: { start: 'Arms long overhead, thighs locked under the pad', finish: 'Bar at the upper chest, elbows by your ribs' },
    setup: [
      { title: 'Seat', text: 'Sit facing the machine. Set the thigh pad so it presses down on your thighs and stops you lifting off the seat.' },
      { title: 'Hands', text: 'Stand to take the bar, grip it slightly wider than your shoulders with palms facing away, then sit down with it.' },
      { title: 'Feet', text: 'Feet flat on the floor, knees at about 90°, thighs tucked under the pad.' },
      { title: 'Movement', text: 'Lean back only slightly (10–15°). Pull the bar down in front of your face to the upper chest, driving the elbows down and back.' },
      { title: 'Range', text: 'Top: arms almost straight, shoulders stretched. Bottom: bar near the collarbone. Never behind the neck.' }
    ],
    views: [
      {
        label: 'Front',
        trace: 'wrist',
        start: { hip: [0, -57], trunk: 0, arm: { to: { at: [38, -158] }, bend: [1, 0] }, leg: { to: { at: [22, -7] }, bend: [1, 0], fore: 0.6 } },
        mid: { hip: [0, -57], trunk: 0, arm: { to: { at: [40, -130] }, bend: [1, 0.4] }, leg: { to: { at: [22, -7] }, bend: [1, 0], fore: 0.6 } },
        end: { hip: [0, -57], trunk: 0, arm: { to: { at: [38, -101] }, bend: [0.6, 1] }, leg: { to: { at: [22, -7] }, bend: [1, 0], fore: 0.6 } },
        props: [
          { kind: 'floor' },
          { kind: 'shape', layer: 'back', d: 'M -70 0 L -70 -226 L 70 -226 L 70 0 M -84 0 L -56 0 M 56 0 L 84 0' },
          { kind: 'shape', layer: 'back', d: 'M -4 -222 a 4 4 0 1 0 8 0 a 4 4 0 1 0 -8 0' },
          { kind: 'shape', layer: 'back', solid: true, d: 'M -26 -50 L 26 -50 L 26 -43 L -26 -43 Z' },
          { kind: 'shape', layer: 'back', d: 'M 0 -43 L 0 0 M -18 0 L 18 0' },
          { kind: 'shape', layer: 'front', solid: true, d: 'M -32 -66 L 32 -66 L 32 -59 L -32 -59 Z' },
          { kind: 'cable', from: [0, -218], to: 'hands' },
          { kind: 'bar' }
        ]
      },
      {
        label: 'Side',
        box: [-110, -232, 290, 232],
        trace: 'wrist',
        // Wide grip: the elbows travel down and out to the sides (towards you in
        // this view), so the arm looks shorter halfway and the bar passes in
        // front of the face.
        start: { hip: [0, -57], trunk: -6, head: 4, arm: { to: { at: [9, -160] }, bend: [-0.2, 1] }, leg: { to: { at: [46, -7] }, bend: [0.4, -1] } },
        mid: { hip: [0, -57], trunk: -10, head: -2, arm: { to: { at: [8, -128] }, bend: [-0.2, 1], fore: 0.62 }, leg: { to: { at: [46, -7] }, bend: [0.4, -1] } },
        end: { hip: [0, -57], trunk: -14, head: -8, arm: { to: { chest: [13, 3] }, bend: [-0.6, 1], fore: 0.62 }, leg: { to: { at: [46, -7] }, bend: [0.4, -1] } },
        props: [
          { kind: 'floor' },
          // column, top beam and pulley
          { kind: 'shape', layer: 'back', d: 'M -62 0 L -62 -222 L 16 -222 M -78 0 L -46 0' },
          { kind: 'shape', layer: 'back', d: 'M 16 -222 m -5 0 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0' },
          // seat and post
          { kind: 'shape', layer: 'back', solid: true, d: 'M -18 -49 L 26 -49 L 26 -42 L -18 -42 Z' },
          { kind: 'shape', layer: 'back', d: 'M 4 -42 L 4 0 M -12 0 L 20 0 M -62 -45 L -18 -45' },
          // thigh pad on its post
          { kind: 'shape', layer: 'front', solid: true, d: 'M 24 -69 L 44 -69 L 44 -61 L 24 -61 Z' },
          { kind: 'shape', layer: 'back', d: 'M 34 -61 L 34 -45 L 26 -45' },
          { kind: 'cable', from: [16, -217], hand: 'near' },
          { kind: 'bar' }
        ]
      }
    ]
  },
  {
    slug: 'leg-press',
    tempo: { out: { label: 'Lower the platform towards you', seconds: 2 }, hold: 0.3, back: { label: 'Press through the whole foot', seconds: 1.4 }, rest: 0.6 },
    positions: { start: 'Legs almost straight, knees soft (not locked)', finish: 'Knees at about 90°, lower back still on the pad' },
    setup: [
      { title: 'Seat', text: 'Sit with your back and hips flat against the pad. Set the backrest so your knees are at about 90° at the bottom.' },
      { title: 'Hands', text: 'Hold the side handles. Release the safety stops only once your feet are on the platform.' },
      { title: 'Feet', text: 'Whole foot on the platform, shoulder width, in the middle. Heels stay down the whole time.' },
      { title: 'Movement', text: 'Bend the knees to bring the platform towards your chest, then press it back along the rails. Knees follow the line of your toes.' },
      { title: 'Range', text: 'Lower until your knees are at about 90°, or just before your hips start to lift. Stop short of locking out.' }
    ],
    views: [
      {
        label: 'Side',
        box: [-92, -170, 212, 170],
        trace: 'ankle',
        start: { hip: [0, -45], trunk: -52, head: 20, arm: { to: { at: [5, -44] }, bend: [0, 1] }, leg: { to: { at: [69, -86] }, bend: [-0.7, -0.7], foot: -45 } },
        end: { hip: [0, -45], trunk: -52, head: 20, arm: { to: { at: [5, -44] }, bend: [0, 1] }, leg: { to: { at: [51, -68] }, bend: [-0.7, -0.7], foot: -45 } },
        props: [
          { kind: 'floor' },
          // backrest (reclined) and seat
          { kind: 'shape', layer: 'back', solid: true, d: 'M -6.8 -36.3 L -50.1 -70.2 L -54.4 -64.7 L -11.1 -30.8 Z' },
          { kind: 'shape', layer: 'back', solid: true, d: 'M -14 -36 L 14 -36 L 14 -29 L -14 -29 Z' },
          { kind: 'shape', layer: 'back', d: 'M 0 -29 L 0 0 M -40 0 L 40 0 M -36 -52 L -36 0' },
          // rails at 45°
          { kind: 'shape', layer: 'back', d: 'M 40 -46 L 116 -122 M 60 -20 L 60 0 L 116 0 L 116 -122' },
          { kind: 'platform', length: 40, rail: [[40, -46], [116, -122]] }
        ]
      }
    ]
  },
  {
    slug: 'lateral-raise',
    tempo: { out: { label: 'Raise out to the sides, elbows first', seconds: 1.2 }, hold: 0.3, back: { label: 'Lower slowly to your sides', seconds: 2.2 }, rest: 0.6 },
    positions: { start: 'Arms by your sides, slight bend in the elbows', finish: 'Arms at shoulder height, hands no higher than elbows' },
    setup: [
      { title: 'Position', text: 'Stand tall with feet hip width apart and a soft bend in the knees.' },
      { title: 'Hands', text: 'Light dumbbells, palms facing your body at the start and the floor at the top.' },
      { title: 'Feet', text: 'Feet flat, weight even. Your body stays still: no rocking to swing the weights.' },
      { title: 'Movement', text: 'Raise the arms out to the sides in a wide arc, leading with the elbows. Shoulders stay down, away from the ears.' },
      { title: 'Range', text: 'Stop at shoulder height. Going higher shifts the work to the neck muscles.' }
    ],
    views: [
      {
        label: 'Front',
        box: [-120, -186, 240, 192],
        trace: 'wrist',
        start: { hip: [0, STAND], trunk: 0, arm: { angles: [171, 175] }, leg: { to: { at: [13, -7] }, bend: [1, 0] } },
        end: { hip: [0, STAND], trunk: 0, arm: { angles: [92, 99] }, leg: { to: { at: [13, -7] }, bend: [1, 0] } },
        props: [{ kind: 'floor' }, { kind: 'dumbbell', hand: 'both' }]
      }
    ]
  }
];

export const DEMOS: Demo[] = [...BASE, ...MORE];

/** The figure at position t (0 = start, 1 = finish) of a view, through its halfway pose if it has one. */
export function solveView(view: View, t: number): Joints {
  const solve = view.label === 'Front' ? solveFront : solveSide;
  if (!view.mid) return solve(view.start, view.end, t);
  return t <= 0.5 ? solve(view.start, view.mid, t * 2) : solve(view.mid, view.end, (t - 0.5) * 2);
}

export const demoFor = (slug: string): Demo | undefined => DEMOS.find((d) => d.slug === slug);
