// Demonstrations for the rest of the library. Same conventions as specs.ts:
// centimetres, floor at y = 0, y grows downwards, angles 0 = up, 90 = forward.
// Supine figures lie with the head to the left, prone ones with the head to
// the right, so the chest always faces the right way for the rig.
import type { Limb } from './rig';
import type { Demo, Phase, Prop } from './specs';

const STAND = -91;
const floor: Prop = { kind: 'floor' };
const feet: Limb = { to: { at: [0, -7] }, bend: [1, 0] };
const feetFront: Limb = { to: { at: [13, -7] }, bend: [1, 0] };
const hang: Limb = { angles: [178, 176] };

const rect = (x1: number, y1: number, x2: number, y2: number) => `M ${x1} ${y1} L ${x2} ${y1} L ${x2} ${y2} L ${x1} ${y2} Z`;
const ring = (cx: number, cy: number, r: number) => `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;

/** A flat bench: pad from x1 to x2 with its top at `top`. */
const bench = (x1: number, x2: number, top = -44): Prop[] => [
  { kind: 'shape', layer: 'back', solid: true, d: rect(x1, top, x2, top + 7) },
  { kind: 'shape', layer: 'back', d: `M ${x1 + 12} ${top + 7} L ${x1 + 12} 0 M ${x2 - 12} ${top + 7} L ${x2 - 12} 0 M ${x1 + 4} 0 L ${x1 + 20} 0 M ${x2 - 20} 0 L ${x2 - 4} 0` }
];
/** A cable column at x with a pulley at height py; the cable leaves from [x - 5, py]. */
const column = (x: number, py: number, top = -210): Prop[] => [
  { kind: 'shape', layer: 'back', d: `M ${x} 0 L ${x} ${top} M ${x - 14} 0 L ${x + 14} 0` },
  { kind: 'shape', layer: 'back', d: ring(x - 5, py, 4) }
];
const tempo = (out: string, outS: number, hold: number, back: string, backS: number, rest = 0.6): Demo['tempo'] => ({
  out: { label: out, seconds: outS } as Phase, hold, back: { label: back, seconds: backS } as Phase, rest
});
const steps = (...items: [string, string][]) => items.map(([title, text]) => ({ title, text }));

export const MORE: Demo[] = [
  // ───────────── Chest
  {
    slug: 'barbell-bench-press',
    tempo: tempo('Lower the bar to mid-chest', 2, 0.3, 'Press up and slightly back', 1.2, 0.7),
    positions: { start: 'Bar locked out over the shoulders', finish: 'Bar touching mid-chest, forearms vertical' },
    setup: steps(
      ['Position', 'Lie with your eyes under the bar. Head, upper back and hips stay on the bench; shoulder blades squeezed together.'],
      ['Hands', 'Grip slightly wider than shoulder width, wrists straight over the elbows. Use a spotter or safety arms.'],
      ['Feet', 'Feet flat on the floor and planted, knees bent at about 90°.'],
      ['Movement', 'Lower in a slight arc to mid-chest with elbows about 45–70° from your sides, then press up and back over the shoulders.'],
      ['Range', 'Touch the chest lightly without bouncing. Finish with straight arms; do not lift your hips.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [32, -54], trunk: -90, arm: { to: { at: [-15, -111] }, bend: [0.2, 1] }, leg: { to: { at: [66, -7] }, bend: [0.2, -1] } },
      end: { hip: [32, -54], trunk: -90, arm: { to: { at: [-6, -68] }, bend: [0.2, 1], fore: 0.7 }, leg: { to: { at: [66, -7] }, bend: [0.2, -1] } },
      props: [floor, ...bench(-60, 40), { kind: 'shape', layer: 'back', d: 'M -52 0 L -52 -124 L -40 -124 M -58 0 L -46 0' }, { kind: 'barbell' }]
    }]
  },
  {
    slug: 'incline-dumbbell-press',
    tempo: tempo('Lower to the upper chest', 2, 0.3, 'Press up and slightly in', 1.2, 0.7),
    positions: { start: 'Arms straight above the upper chest', finish: 'Dumbbells at upper-chest level' },
    setup: steps(
      ['Bench', 'Set the backrest to about 30°. Steeper turns it into a shoulder press.'],
      ['Position', 'Sit back with head, upper back and hips on the pad. Shoulder blades pulled back.'],
      ['Hands', 'Palms facing forward, wrists stacked over the elbows.'],
      ['Feet', 'Feet flat on the floor.'],
      ['Movement', 'Lower the dumbbells to the sides of the upper chest, elbows about 45° from your body, then press up and slightly in.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [20, -50], trunk: -60, arm: { to: { at: [-19, -128] }, bend: [0.2, 1] }, leg: { to: { at: [62, -7] }, bend: [0.2, -1] } },
      end: { hip: [20, -50], trunk: -60, arm: { to: { at: [-13, -88] }, bend: [0.3, 1], fore: 0.64 }, leg: { to: { at: [62, -7] }, bend: [0.2, -1] } },
      props: [floor,
        { kind: 'shape', layer: 'back', solid: true, d: 'M 15 -41.3 L -37 -71.3 L -40.5 -65.2 L 11.5 -35.2 Z' },
        { kind: 'shape', layer: 'back', solid: true, d: rect(6, -42, 40, -35) },
        { kind: 'shape', layer: 'back', d: 'M 23 -35 L 23 0 M -20 -55 L -20 0 L 23 0' },
        { kind: 'dumbbell', hand: 'both' }]
    }]
  },
  {
    slug: 'machine-chest-press',
    tempo: tempo('Press the handles forward', 1.2, 0.3, 'Return slowly to a chest stretch', 2, 0.6),
    positions: { start: 'Handles beside mid-chest, elbows behind you', finish: 'Arms almost straight, elbows soft' },
    setup: steps(
      ['Seat', 'Adjust the seat height so the handles line up with the middle of your chest.'],
      ['Back', 'Sit with your back and head against the pad; keep them there throughout.'],
      ['Hands', 'Full grip on the handles, wrists straight.'],
      ['Feet', 'Feet flat on the floor or the footrest.'],
      ['Movement', 'Press forward until your arms are almost straight, then return until you feel a stretch across the chest. Do not let the weight stack touch.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, -55], trunk: -5, arm: { to: { at: [9, -93] }, bend: [-0.3, 1], fore: 0.72 }, leg: { to: { at: [42, -7] }, bend: [0.2, -1] } },
      end: { hip: [0, -55], trunk: -5, arm: { to: { at: [50, -94] }, bend: [-0.3, 1] }, leg: { to: { at: [42, -7] }, bend: [0.2, -1] } },
      props: [floor,
        { kind: 'shape', layer: 'back', solid: true, d: 'M -10 -54 L -14.8 -108.8 L -21.8 -108.2 L -17 -53.4 Z' },
        { kind: 'shape', layer: 'back', solid: true, d: rect(-14, -47, 20, -40) },
        { kind: 'shape', layer: 'back', d: 'M 3 -40 L 3 0 M -16 0 L 22 0 M -32 0 L -32 -165 L 0 -165' },
        { kind: 'cable', from: [0, -165], lever: true }]
    }]
  },
  {
    slug: 'cable-fly',
    tempo: tempo('Hug your hands together', 1.4, 0.4, 'Open the arms slowly', 2, 0.5),
    positions: { start: 'Arms open wide at shoulder height, elbows softly bent', finish: 'Hands together in front of the chest' },
    setup: steps(
      ['Pulleys', 'Set both pulleys at shoulder height and pick light, equal weights.'],
      ['Position', 'Take a handle in each hand and step forward one stride so the cables are tight. Staggered stance, slight forward lean.'],
      ['Hands', 'Palms facing forward at the start, facing each other at the finish.'],
      ['Movement', 'Keep the same small bend in the elbows and bring the hands together in a wide arc, as if hugging a large tree.'],
      ['Range', 'Open until you feel a stretch across the chest with hands level with the body, not behind it.']
    ),
    views: [{
      label: 'Front', trace: 'wrist',
      start: { hip: [0, STAND], trunk: 0, arm: { to: { hip: [76, -40] }, bend: [0, 1] }, leg: feetFront },
      end: { hip: [0, STAND], trunk: 0, arm: { to: { hip: [4, -37] }, bend: [0, 1], fore: 0.32 }, leg: feetFront },
      props: [floor,
        { kind: 'shape', layer: 'back', d: 'M 105 0 L 105 -200 M 91 0 L 119 0 M -105 0 L -105 -200 M -119 0 L -91 0' },
        { kind: 'cable', from: [100, -131], hand: 'both' }]
    }]
  },
  {
    slug: 'push-up',
    tempo: tempo('Lower as one straight line', 1.8, 0.2, 'Push the floor away', 1.1, 0.6),
    positions: { start: 'Arms straight, body straight from head to heels', finish: 'Chest a few centimetres from the floor' },
    setup: steps(
      ['Position', 'Hands on the floor slightly wider than your shoulders, fingers forward.'],
      ['Body', 'Brace your stomach and squeeze your glutes so your hips neither sag nor pike.'],
      ['Feet', 'On your toes, feet hip width. Knees on the floor make it easier.'],
      ['Movement', 'Lower with elbows about 45° from your body, then press back up. Head stays in line with the spine.'],
      ['Range', 'Down until the chest is a few centimetres from the floor; up to straight arms.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [-8.7, -46.4], trunk: 72.7, arm: { to: { at: [34, -3] }, bend: [-1, -0.6] }, leg: { to: { at: [-88.4, -21.6] }, bend: [0, 1], foot: 160 } },
      end: { hip: [-4.9, -21.8], trunk: 90, arm: { to: { at: [34, -3] }, bend: [-1, -0.6], foreUpper: 0.45 }, leg: { to: { at: [-88.4, -21.6] }, bend: [0, 1], foot: 160 } },
      props: [floor]
    }]
  },

  // ───────────── Back
  {
    slug: 'seated-cable-row',
    tempo: tempo('Row to your lower ribs', 1.2, 0.4, 'Reach forward with control', 2, 0.5),
    positions: { start: 'Arms long, chest tall, slight forward reach', finish: 'Handle at the lower ribs, shoulder blades squeezed' },
    setup: steps(
      ['Seat', 'Sit on the bench facing the machine, close enough that your arms are straight with the plates lifted.'],
      ['Feet', 'Feet on the foot plates, knees slightly bent.'],
      ['Hands', 'Neutral grip on the handle (palms facing each other).'],
      ['Movement', 'Keep your torso nearly upright. Pull the handle to the lower ribs, driving the elbows back close to your sides.'],
      ['Range', 'Return until the arms are straight and the shoulders reach forward, without rounding your lower back.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, -40], trunk: 8, arm: { to: { at: [60, -82] }, bend: [-1, 0] }, leg: { to: { at: [62, -25] }, bend: [0.2, -1], foot: -10 } },
      end: { hip: [0, -40], trunk: -5, head: 3, arm: { to: { chest: [10, 22] }, bend: [-1, 0] }, leg: { to: { at: [62, -25] }, bend: [0.2, -1], foot: -10 } },
      props: [floor,
        { kind: 'shape', layer: 'back', solid: true, d: rect(-28, -32, 42, -26) },
        { kind: 'shape', layer: 'back', d: 'M -15 -26 L -15 0 M 30 -26 L 30 0 M -28 0 L 120 0' },
        { kind: 'shape', layer: 'back', solid: true, d: rect(72, -40, 78, -8) },
        ...column(112, -82, -130),
        { kind: 'cable', from: [107, -82] }, { kind: 'bar' }]
    }]
  },
  {
    slug: 'one-arm-dumbbell-row',
    tempo: tempo('Pull the dumbbell to your hip', 1.2, 0.4, 'Lower to a straight arm', 1.8, 0.5),
    positions: { start: 'Working arm hanging straight, back flat', finish: 'Dumbbell beside the hip, elbow past the torso' },
    setup: steps(
      ['Position', 'One knee and the same-side hand on a flat bench. Back flat, roughly parallel to the floor.'],
      ['Hands', 'Support hand under the shoulder. Working hand holds the dumbbell with the palm facing you.'],
      ['Feet', 'Standing foot flat on the floor, slightly out to the side, knee soft.'],
      ['Movement', 'Pull the dumbbell up and back towards your hip, keeping the elbow close. Do not twist the torso.'],
      ['Range', 'Up until the elbow passes your back; down until the arm is straight and the shoulder stretches.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, -86], trunk: 82, head: 5, arm: { to: { at: [52, -32] }, bend: [-1, 0] }, armFar: { to: { at: [55, -42] }, bend: [-1, 0] }, leg: { to: { at: [-12, -7] }, bend: [1, 0] }, legFar: { angles: [165, -90], foot: -180 } },
      end: { hip: [0, -86], trunk: 82, head: 5, arm: { to: { at: [24, -72] }, bend: [-0.3, -1] }, armFar: { to: { at: [55, -42] }, bend: [-1, 0] }, leg: { to: { at: [-12, -7] }, bend: [1, 0] }, legFar: { angles: [165, -90], foot: -180 } },
      props: [floor, ...bench(-40, 72, -40), { kind: 'dumbbell', hand: 'near', grip: 'neutral' }]
    }]
  },
  {
    slug: 'barbell-row',
    tempo: tempo('Row the bar to your lower ribs', 1.1, 0.3, 'Lower with control', 1.8, 0.5),
    positions: { start: 'Hinged to about 45°, bar hanging below the shoulders', finish: 'Bar at the lower ribs, torso angle unchanged' },
    setup: steps(
      ['Position', 'Feet hip width, bar over the middle of the feet. Hinge at the hips with knees softly bent and a flat back.'],
      ['Hands', 'Shoulder-width overhand grip, arms straight.'],
      ['Feet', 'Weight over the middle of the foot; heels down.'],
      ['Movement', 'Pull the bar to your lower ribs, driving the elbows back. Keep the torso still: no standing up to lift the bar.'],
      ['Range', 'Lower until the arms are straight, keeping the same back angle.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [-28, -84], trunk: 55, head: -15, arm: { to: { at: [10, -52] }, bend: [-1, -0.3] }, leg: feet },
      end: { hip: [-28, -84], trunk: 55, head: -15, arm: { to: { chest: [8, 20] }, bend: [-0.6, -1], fore: 0.9 }, leg: feet },
      props: [floor, { kind: 'barbell' }]
    }]
  },
  {
    slug: 'assisted-pull-up',
    tempo: tempo('Pull your chin over the handles', 1.3, 0.3, 'Lower all the way down', 2, 0.5),
    positions: { start: 'Arms straight, knees on the pad', finish: 'Chin above the handles, chest tall' },
    setup: steps(
      ['Setup', 'Choose the assistance weight: more weight makes it easier. Step onto the platform first.'],
      ['Hands', 'Grip the handles slightly wider than your shoulders, palms facing away.'],
      ['Knees', 'Kneel on the pad one knee at a time and let it rise until your arms are straight.'],
      ['Movement', 'Pull your elbows down towards your ribs until your chin passes the handles. Keep the body still; no swinging.'],
      ['Range', 'Lower until your arms are fully straight before the next rep.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [0, -130], trunk: -8, arm: { to: { at: [2, -236] }, bend: [-0.4, 1] }, leg: { angles: [178, -88], foot: -178 } },
      end: { hip: [2, -172], trunk: -15, head: -8, arm: { to: { at: [2, -236] }, bend: [-0.4, 1], fore: 0.85 }, leg: { angles: [178, -88], foot: -178 } },
      props: [floor,
        { kind: 'shape', layer: 'back', d: 'M -62 0 L -62 -248 L 6 -248 L 6 -238 M -78 0 L -46 0' },
        { kind: 'kneePad', pivot: [-62, -60] }, { kind: 'bar' }]
    }]
  },
  {
    slug: 'inverted-row',
    tempo: tempo('Pull your chest to the bar', 1.2, 0.4, 'Lower slowly', 1.8, 0.5),
    positions: { start: 'Arms straight, body straight from head to heels', finish: 'Chest at the bar, shoulder blades squeezed' },
    setup: steps(
      ['Bar', 'Set a bar in a rack or Smith machine at about waist height.'],
      ['Position', 'Lie underneath with the bar over your lower chest.'],
      ['Hands', 'Grip slightly wider than your shoulders, palms facing away.'],
      ['Feet', 'Heels on the floor, legs straight. Bend your knees to make it easier.'],
      ['Movement', 'Keep a straight line from head to heels and pull your chest to the bar, then lower to straight arms.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [7.9, -24.7], trunk: -77.8, arm: { to: { at: [-9, -86] }, bend: [0.3, 1] }, leg: { to: { at: [90, -7] }, bend: [0, -1], foot: 0 } },
      end: { hip: [18.9, -51.8], trunk: -57.7, arm: { to: { at: [-9, -86] }, bend: [0.3, 1], fore: 0.85 }, leg: { to: { at: [90, -7] }, bend: [0, -1], foot: 0 } },
      props: [floor, { kind: 'shape', layer: 'back', d: 'M -14 0 L -14 -120 M -22 0 L -6 0' }, { kind: 'bar' }]
    }]
  },

  // ───────────── Shoulders
  {
    slug: 'seated-dumbbell-press',
    tempo: tempo('Press up and slightly in', 1.2, 0.3, 'Lower to ear level', 1.8, 0.6),
    positions: { start: 'Dumbbells at shoulder height, forearms vertical', finish: 'Arms straight overhead' },
    setup: steps(
      ['Bench', 'Set the backrest upright (about 80–90°) and sit with your back against it.'],
      ['Hands', 'Dumbbells at shoulder height, palms facing forward, forearms vertical.'],
      ['Feet', 'Feet flat and wide for balance.'],
      ['Movement', 'Press up and slightly in until the arms are straight. Keep the lower back against the pad; do not arch.'],
      ['Range', 'Lower until the dumbbells are about level with your ears.']
    ),
    views: [{
      label: 'Front', trace: 'wrist',
      start: { hip: [0, -56], trunk: 0, arm: { angles: [100, 4] }, leg: { to: { at: [22, -7] }, bend: [1, 0], fore: 0.6 } },
      end: { hip: [0, -56], trunk: 0, arm: { angles: [14, 6] }, leg: { to: { at: [22, -7] }, bend: [1, 0], fore: 0.6 } },
      props: [floor, { kind: 'shape', layer: 'back', solid: true, d: rect(-17, -130, 17, -52) }, { kind: 'shape', layer: 'back', solid: true, d: rect(-26, -50, 26, -43) }, { kind: 'shape', layer: 'back', d: 'M 0 -43 L 0 0 M -20 0 L 20 0' }, { kind: 'dumbbell', hand: 'both' }]
    }]
  },
  {
    slug: 'machine-shoulder-press',
    tempo: tempo('Press the handles up', 1.2, 0.3, 'Return slowly', 2, 0.6),
    positions: { start: 'Handles at shoulder height', finish: 'Arms almost straight overhead' },
    setup: steps(
      ['Seat', 'Adjust the seat so the handles start level with your shoulders.'],
      ['Back', 'Back and head against the pad throughout.'],
      ['Hands', 'Grip the handles with wrists straight over the elbows.'],
      ['Feet', 'Feet flat on the floor.'],
      ['Movement', 'Press up until the arms are almost straight, then lower slowly until the handles are back at shoulder height.']
    ),
    views: [{
      label: 'Front', trace: 'wrist',
      start: { hip: [0, -56], trunk: 0, arm: { angles: [100, 4] }, leg: { to: { at: [22, -7] }, bend: [1, 0], fore: 0.6 } },
      end: { hip: [0, -56], trunk: 0, arm: { angles: [16, 8] }, leg: { to: { at: [22, -7] }, bend: [1, 0], fore: 0.6 } },
      props: [floor, { kind: 'shape', layer: 'back', solid: true, d: rect(-17, -130, 17, -52) }, { kind: 'shape', layer: 'back', solid: true, d: rect(-26, -50, 26, -43) }, { kind: 'shape', layer: 'back', d: 'M 0 -43 L 0 0 M -20 0 L 20 0 M -62 0 L -62 -110 M 62 0 L 62 -110' }, { kind: 'cable', from: [62, -110], hand: 'both', lever: true }]
    }]
  },
  {
    slug: 'face-pull',
    tempo: tempo('Pull the rope to your face', 1.2, 0.5, 'Return with control', 1.8, 0.5),
    positions: { start: 'Arms reaching towards the pulley', finish: 'Hands beside your ears, elbows high and wide' },
    setup: steps(
      ['Pulley', 'Set a rope attachment at upper-chest height and take a step back.'],
      ['Hands', 'Hold the rope ends with thumbs pointing back towards you.'],
      ['Feet', 'Stand tall, feet hip width, knees soft.'],
      ['Movement', 'Pull the rope towards your face, spreading the ends apart and keeping the elbows high. Squeeze the shoulder blades together.'],
      ['Range', 'Finish with hands beside your ears; return until the arms are straight.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, STAND], trunk: -3, arm: { to: { at: [55, -146] }, bend: [-1, -0.3] }, leg: feet },
      end: { hip: [0, STAND], trunk: -6, arm: { to: { at: [5, -158] }, bend: [-1, -0.3], fore: 0.6 }, leg: feet },
      props: [floor, ...column(112, -148), { kind: 'cable', from: [107, -148] }]
    }]
  },
  {
    slug: 'overhead-press',
    tempo: tempo('Press straight up', 1.2, 0.4, 'Lower to the upper chest', 1.8, 0.6),
    positions: { start: 'Bar on the upper chest, hands just outside the shoulders', finish: 'Bar locked out over the middle of the feet' },
    setup: steps(
      ['Position', 'Take the bar from a rack at chest height and step back. Feet hip width.'],
      ['Hands', 'Grip just outside the shoulders, forearms vertical, wrists straight.'],
      ['Body', 'Squeeze your glutes and brace your stomach so you do not lean back.'],
      ['Movement', 'Press straight up, moving your head back slightly to let the bar pass, then bring the head through at the top.'],
      ['Range', 'Lock out overhead, then lower under control to the upper chest.']
    ),
    views: [{
      label: 'Front', trace: 'wrist',
      start: { hip: [0, STAND], trunk: 0, arm: { angles: [165, 10] }, leg: feetFront },
      end: { hip: [0, STAND], trunk: 0, arm: { angles: [6, 2] }, leg: feetFront },
      props: [floor, { kind: 'barbell' }]
    }]
  },

  // ───────────── Biceps
  {
    slug: 'dumbbell-curl',
    tempo: tempo('Curl up, elbows still', 1.1, 0.3, 'Lower slowly', 2, 0.5),
    positions: { start: 'Arms straight at your sides, palms forward', finish: 'Dumbbells at shoulder height, elbows by your sides' },
    setup: steps(
      ['Position', 'Stand tall, feet hip width, knees soft.'],
      ['Hands', 'Dumbbells at your sides, palms facing forward.'],
      ['Movement', 'Bend only at the elbows to curl the weights up. Upper arms stay against your sides.'],
      ['Range', 'Up until the forearms are near vertical; down to fully straight arms.'],
      ['Tip', 'If you need to swing your body, the weight is too heavy.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, STAND], trunk: 0, arm: { angles: [180, 176] }, leg: feet },
      end: { hip: [0, STAND], trunk: 0, arm: { angles: [174, 28] }, leg: feet },
      props: [floor, { kind: 'dumbbell', hand: 'both' }]
    }]
  },
  {
    slug: 'cable-curl',
    tempo: tempo('Curl the bar to your chest', 1.1, 0.3, 'Lower with control', 2, 0.5),
    positions: { start: 'Arms straight, bar in front of the thighs', finish: 'Bar near the chest, elbows by your sides' },
    setup: steps(
      ['Pulley', 'Attach a straight bar to the low pulley.'],
      ['Position', 'Stand facing the machine, about a step away, so the cable stays tight at the bottom.'],
      ['Hands', 'Shoulder-width grip, palms facing up.'],
      ['Movement', 'Curl the bar up by bending at the elbows only; keep the upper arms still.'],
      ['Range', 'Up to the chest, down to straight arms.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, STAND], trunk: 0, arm: { angles: [176, 172] }, leg: feet },
      end: { hip: [0, STAND], trunk: 0, arm: { angles: [172, 30] }, leg: feet },
      props: [floor, ...column(58, -12, -170), { kind: 'cable', from: [53, -12] }, { kind: 'bar' }]
    }]
  },
  {
    slug: 'hammer-curl',
    tempo: tempo('Curl up, thumbs leading', 1.1, 0.3, 'Lower slowly', 2, 0.5),
    positions: { start: 'Arms straight, palms facing your body', finish: 'Dumbbells at shoulder height, palms still facing in' },
    setup: steps(
      ['Position', 'Stand tall, feet hip width, knees soft.'],
      ['Hands', 'Neutral grip: palms facing each other, thumbs pointing forward.'],
      ['Movement', 'Curl up keeping the neutral grip; the upper arms stay by your sides.'],
      ['Range', 'Up until the forearms are near vertical; down to straight arms.'],
      ['Tip', 'Works the forearm (brachioradialis) and brachialis more than a normal curl.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, STAND], trunk: 0, arm: { angles: [180, 176] }, leg: feet },
      end: { hip: [0, STAND], trunk: 0, arm: { angles: [174, 28] }, leg: feet },
      props: [floor, { kind: 'dumbbell', hand: 'both', grip: 'neutral' }]
    }]
  },
  {
    slug: 'barbell-curl',
    tempo: tempo('Curl the bar to your chest', 1.1, 0.3, 'Lower to straight arms', 2, 0.5),
    positions: { start: 'Arms straight, bar at the thighs', finish: 'Bar at chest height, elbows by your sides' },
    setup: steps(
      ['Position', 'Stand tall, feet hip width, knees soft.'],
      ['Hands', 'Shoulder-width grip, palms facing up.'],
      ['Movement', 'Curl by bending the elbows only. No leaning back or swinging.'],
      ['Range', 'Up to the chest; down to fully straight arms.'],
      ['Tip', 'An EZ bar is easier on the wrists if a straight bar feels uncomfortable.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, STAND], trunk: 0, arm: { angles: [176, 172] }, leg: feet },
      end: { hip: [0, STAND], trunk: 0, arm: { angles: [172, 30] }, leg: feet },
      props: [floor, { kind: 'barbell' }]
    }]
  },

  // ───────────── Triceps
  {
    slug: 'rope-pushdown',
    tempo: tempo('Push down and spread the rope', 1.1, 0.4, 'Let the hands rise to chest height', 1.8, 0.5),
    positions: { start: 'Elbows bent at your sides, hands at chest height', finish: 'Arms straight, rope ends apart' },
    setup: steps(
      ['Pulley', 'Attach a rope to the high pulley.'],
      ['Position', 'Stand close, facing the machine, with a slight forward lean and soft knees.'],
      ['Hands', 'Hold the rope ends with palms facing each other.'],
      ['Movement', 'Pin your elbows to your sides and push down until the arms are straight, spreading the rope ends at the bottom.'],
      ['Range', 'Return until the forearms are just above parallel; the elbows never move forward.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, STAND], trunk: 10, arm: { angles: [176, 40] }, leg: feet },
      end: { hip: [0, STAND], trunk: 10, arm: { angles: [176, 178] }, leg: feet },
      props: [floor, ...column(58, -205, -215), { kind: 'cable', from: [53, -205] }]
    }]
  },
  {
    slug: 'overhead-dumbbell-extension',
    tempo: tempo('Lower behind your head', 2, 0.3, 'Extend back up', 1.2, 0.6),
    positions: { start: 'Arms straight overhead, dumbbell held in both hands', finish: 'Dumbbell behind the head, elbows pointing up' },
    setup: steps(
      ['Position', 'Sit tall on a bench with back support, feet flat.'],
      ['Hands', 'Cup the top end of one dumbbell with both hands, arms straight overhead.'],
      ['Movement', 'Keep the elbows pointing up and close to your head; bend them to lower the dumbbell behind your head.'],
      ['Range', 'Lower until you feel a stretch in the back of the arms, then extend back to straight.'],
      ['Tip', 'Brace your stomach so the lower back does not arch.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, -55], trunk: 0, arm: { angles: [2, 0] }, leg: { to: { at: [42, -7] }, bend: [0.2, -1] } },
      end: { hip: [0, -55], trunk: 0, arm: { angles: [6, -135] }, leg: { to: { at: [42, -7] }, bend: [0.2, -1] } },
      props: [floor, ...bench(-30, 26, -47), { kind: 'goblet' }]
    }]
  },
  {
    slug: 'bench-dip',
    tempo: tempo('Lower by bending the elbows', 1.8, 0.2, 'Press back up', 1.1, 0.6),
    positions: { start: 'Arms straight, hands on the bench edge', finish: 'Elbows bent to about 90°, pointing back' },
    setup: steps(
      ['Position', 'Sit on the edge of a bench, hands beside your hips, fingers forward. Slide your hips off the bench.'],
      ['Feet', 'Feet flat on the floor with knees bent; straighter legs make it harder.'],
      ['Movement', 'Lower by bending the elbows straight back (not out). Keep your back close to the bench.'],
      ['Range', 'Down to about 90° at the elbow, or less if your shoulders feel strained. Press back to straight arms.'],
      ['Tip', 'Stop if you feel pain at the front of the shoulder.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [-4, -56], trunk: -10, arm: { to: { at: [-22, -47] }, bend: [-1, 0] }, leg: { to: { at: [35, -7] }, bend: [0.2, -1] } },
      end: { hip: [-2, -30], trunk: -8, arm: { to: { at: [-22, -47] }, bend: [-1, 0] }, leg: { to: { at: [35, -7] }, bend: [0.2, -1] } },
      props: [floor, ...bench(-90, -18, -45)]
    }]
  },

  // ───────────── Legs
  {
    slug: 'back-squat',
    tempo: tempo('Sit down and back', 2, 0.3, 'Drive up, chest leading', 1.3, 0.8),
    positions: { start: 'Standing tall, bar on the upper back', finish: 'Thighs about parallel, bar over the mid-foot' },
    setup: steps(
      ['Rack', 'Set the bar at chest height and the safety bars just below your lowest position.'],
      ['Bar', 'Rest the bar on the upper back (not the neck). Hands just outside the shoulders, elbows down.'],
      ['Feet', 'Step back, feet shoulder width, toes slightly out. Whole foot on the floor.'],
      ['Movement', 'Brace, then sit down and back with knees following the toes. The bar stays over the middle of the foot.'],
      ['Range', 'Thighs about parallel, or as deep as you can keep a flat back and heels down.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [0, STAND], trunk: 3, head: -3, arm: { to: { chest: [-6, 2] }, bend: [-0.5, 1], fore: 0.5 }, leg: feet },
      end: { hip: [-28, -45], trunk: 40, head: -30, arm: { to: { chest: [-6, 2] }, bend: [-0.5, 1], fore: 0.5 }, leg: feet },
      props: [floor, { kind: 'barbell' }]
    }]
  },
  {
    slug: 'leg-extension',
    tempo: tempo('Straighten the legs', 1.1, 0.6, 'Lower slowly', 2, 0.5),
    positions: { start: 'Knees bent at about 90°', finish: 'Legs straight, brief pause' },
    setup: steps(
      ['Seat', 'Adjust the backrest so the backs of your knees sit at the edge of the seat and the knee lines up with the machine’s pivot.'],
      ['Pad', 'Set the roller pad on the front of your shins, just above the ankles.'],
      ['Hands', 'Hold the side handles to stay seated.'],
      ['Movement', 'Straighten your legs, pause briefly at the top, then lower slowly.'],
      ['Range', 'From about 90° to straight; do not let the weight drop.']
    ),
    views: [{
      label: 'Side', trace: 'ankle',
      start: { hip: [0, -60], trunk: -3, arm: { to: { at: [12, -54] }, bend: [0, 1] }, leg: { angles: [92, 175], foot: 85 } },
      end: { hip: [0, -60], trunk: -3, arm: { to: { at: [12, -54] }, bend: [0, 1] }, leg: { angles: [92, 88], foot: -2 } },
      props: [floor,
        { kind: 'shape', layer: 'back', solid: true, d: rect(-12, -52, 42, -45) },
        { kind: 'shape', layer: 'back', solid: true, d: 'M -10 -59 L -13 -114 L -20 -114 L -17 -59 Z' },
        { kind: 'shape', layer: 'back', d: 'M 10 -45 L 10 0 M -10 0 L 30 0 M -17 -59 L -30 -59 L -30 0' },
        { kind: 'roller', at: 'ankle', side: 1, pivot: [44, -58] }]
    }]
  },
  {
    slug: 'lying-leg-curl',
    tempo: tempo('Curl your heels towards your glutes', 1.2, 0.4, 'Lower slowly', 2, 0.5),
    positions: { start: 'Legs straight, pad just above the heels', finish: 'Knees bent past 90°, hips still on the pad' },
    setup: steps(
      ['Bench', 'Lie face down with your knees just off the end of the pad, in line with the machine’s pivot.'],
      ['Pad', 'Set the roller on the back of your lower legs, just above the heels.'],
      ['Hands', 'Hold the handles under the front of the bench.'],
      ['Movement', 'Curl your heels towards your glutes while pressing your hips into the pad.'],
      ['Range', 'Curl as far as you can without the hips lifting, then lower until the legs are almost straight.']
    ),
    views: [{
      label: 'Side', trace: 'ankle',
      start: { hip: [0, -62], trunk: 90, head: 10, arm: { to: { at: [62, -42] }, bend: [0, -1] }, leg: { angles: [-90, -92], foot: 178 } },
      end: { hip: [0, -62], trunk: 90, head: 10, arm: { to: { at: [62, -42] }, bend: [0, -1] }, leg: { angles: [-90, 15], foot: -75 } },
      props: [floor, ...bench(-42, 80, -52), { kind: 'roller', at: 'ankle', side: -1, pivot: [-44, -60] }]
    }]
  },
  {
    slug: 'dumbbell-split-squat',
    tempo: tempo('Lower the back knee', 1.8, 0.3, 'Push through the front foot', 1.2, 0.6),
    positions: { start: 'Long stride, standing tall', finish: 'Back knee just above the floor, front shin near vertical' },
    setup: steps(
      ['Position', 'Take a long stride: front foot flat, back foot on the ball of the foot.'],
      ['Hands', 'Dumbbells hanging at your sides.'],
      ['Feet', 'Feet hip width apart side to side, like standing on train tracks, for balance.'],
      ['Movement', 'Drop straight down by bending both knees; torso stays tall. Front knee follows the toes.'],
      ['Range', 'Lower until the back knee is just above the floor, then push through the whole front foot to rise.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [-8, -84], trunk: 3, arm: hang, leg: { to: { at: [25, -7] }, bend: [1, 0] }, legFar: { to: { at: [-45, -14] }, bend: [1, 0.6], foot: 130 } },
      end: { hip: [-8, -52], trunk: 3, arm: hang, leg: { to: { at: [25, -7] }, bend: [1, 0] }, legFar: { to: { at: [-45, -14] }, bend: [1, 0.6], foot: 130 } },
      props: [floor, { kind: 'dumbbell', hand: 'both', grip: 'neutral' }]
    }]
  },
  {
    slug: 'standing-calf-raise',
    tempo: tempo('Rise onto your toes', 1, 0.8, 'Lower the heels below the step', 1.8, 0.6),
    positions: { start: 'Heels below the platform, calves stretched', finish: 'High on the balls of the feet' },
    setup: steps(
      ['Machine', 'Set the shoulder pads so you have to bend your knees slightly to get under them.'],
      ['Feet', 'Balls of the feet on the platform edge, heels hanging off, feet hip width.'],
      ['Body', 'Stand tall with knees straight but not locked.'],
      ['Movement', 'Rise as high as you can onto your toes, pause, then lower slowly.'],
      ['Range', 'Pause at the top and at the bottom, with the heels below the platform.']
    ),
    views: [{
      label: 'Side', trace: 'ankle',
      start: { hip: [-1, -97], trunk: 0, arm: { to: { chest: [8, -4] }, bend: [0, 1] }, leg: { to: { at: [-0.3, -13.2] }, bend: [1, 0], foot: 70 } },
      end: { hip: [7, -109], trunk: 0, arm: { to: { chest: [8, -4] }, bend: [0, 1] }, leg: { to: { at: [7.9, -25] }, bend: [1, 0], foot: 130 } },
      props: [floor,
        { kind: 'shape', layer: 'back', solid: true, d: rect(14, -12, 34, 0) },
        { kind: 'shape', layer: 'back', d: 'M -40 0 L -40 -190 M -52 0 L -28 0' },
        { kind: 'roller', at: 'shoulder', pivot: [-40, -150] }]
    }]
  },

  // ───────────── Glutes
  {
    slug: 'romanian-deadlift',
    tempo: tempo('Push the hips back', 2, 0.3, 'Drive the hips forward', 1.3, 0.6),
    positions: { start: 'Standing tall, bar at the thighs', finish: 'Hips back, bar below the knees, back flat' },
    setup: steps(
      ['Position', 'Stand tall holding the bar at hip height, feet hip width.'],
      ['Hands', 'Overhand grip just outside the thighs, arms straight.'],
      ['Feet', 'Weight on the middle of the foot; knees softly bent and staying in place.'],
      ['Movement', 'Push your hips back and slide the bar down your thighs, back flat. Stand up by driving the hips forward.'],
      ['Range', 'Lower until you feel a strong stretch in the hamstrings (usually just below the knee) while the back stays flat.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, -90], trunk: 0, arm: { to: { at: [7, -82] }, bend: [-1, 0] }, leg: feet },
      end: { hip: [-35, -82], trunk: 70, head: -5, arm: { to: { at: [8, -42] }, bend: [-1, 0] }, leg: feet },
      props: [floor, { kind: 'barbell' }]
    }]
  },
  {
    slug: 'dumbbell-romanian-deadlift',
    tempo: tempo('Push the hips back', 2, 0.3, 'Drive the hips forward', 1.3, 0.6),
    positions: { start: 'Standing tall, dumbbells at the thighs', finish: 'Hips back, dumbbells below the knees, back flat' },
    setup: steps(
      ['Position', 'Stand tall with dumbbells in front of your thighs, feet hip width.'],
      ['Hands', 'Palms facing your body, arms straight.'],
      ['Feet', 'Weight on the middle of the foot; knees softly bent.'],
      ['Movement', 'Hinge at the hips, sliding the dumbbells down your legs with a flat back. Drive the hips forward to stand.'],
      ['Range', 'Lower until you feel a strong hamstring stretch while the back stays flat.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, -90], trunk: 0, arm: { to: { at: [7, -82] }, bend: [-1, 0] }, leg: feet },
      end: { hip: [-35, -82], trunk: 70, head: -5, arm: { to: { at: [8, -42] }, bend: [-1, 0] }, leg: feet },
      props: [floor, { kind: 'dumbbell', hand: 'both' }]
    }]
  },
  {
    slug: 'hip-thrust',
    tempo: tempo('Drive the hips up', 1.1, 0.8, 'Lower with control', 1.6, 0.5),
    positions: { start: 'Hips low, upper back on the bench edge', finish: 'Body flat from shoulders to knees, shins vertical' },
    setup: steps(
      ['Bench', 'Sit with the bottom of your shoulder blades against the edge of a bench.'],
      ['Bar', 'Roll a padded bar over the crease of your hips and hold it in place with both hands.'],
      ['Feet', 'Feet flat, about shoulder width, placed so your shins are vertical at the top.'],
      ['Movement', 'Tuck the chin, drive through your heels and lift the hips until the body is flat. Squeeze the glutes; do not arch the lower back.'],
      ['Range', 'Lower until the hips are a few centimetres above the floor.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [20, -22], trunk: -58, head: 20, arm: { to: { hip: [7, -12] }, bend: [-0.5, 0.5], fore: 0.7 }, leg: { to: { at: [55, -7] }, bend: [0.2, -1] } },
      end: { hip: [28, -48], trunk: -90, head: 30, arm: { to: { hip: [1, -14] }, bend: [-0.5, 0.5], fore: 0.7 }, leg: { to: { at: [55, -7] }, bend: [0.2, -1] } },
      props: [floor, ...bench(-80, -18, -42), { kind: 'barbell' }]
    }]
  },
  {
    slug: 'glute-bridge',
    tempo: tempo('Lift the hips', 1, 1, 'Lower slowly', 1.6, 0.6),
    positions: { start: 'Lying on your back, knees bent, feet flat', finish: 'Straight line from knees to shoulders' },
    setup: steps(
      ['Position', 'Lie on your back with knees bent and feet flat, hip width apart.'],
      ['Hands', 'Arms on the floor by your sides, palms down.'],
      ['Feet', 'Heels about a hand’s length from your glutes.'],
      ['Movement', 'Press through your heels and lift the hips. Squeeze your glutes at the top; keep the ribs down.'],
      ['Range', 'Up until knees, hips and shoulders form a straight line. Do not arch the lower back.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [24, -10], trunk: -90, arm: { to: { at: [20, -3] }, bend: [0, -1] }, leg: { to: { at: [62, -7] }, bend: [0.2, -1] } },
      end: { hip: [19.8, -29.9], trunk: -114, head: 24, arm: { to: { at: [20, -3] }, bend: [0, -1] }, leg: { to: { at: [62, -7] }, bend: [0.2, -1] } },
      props: [floor]
    }]
  },
  {
    slug: 'cable-kickback',
    tempo: tempo('Kick the leg back and slightly up', 1.1, 0.5, 'Return with control', 1.6, 0.5),
    positions: { start: 'Working foot under the hip, slight forward lean', finish: 'Leg behind you, glute squeezed, lower back still' },
    setup: steps(
      ['Pulley', 'Attach an ankle strap to the low pulley and fasten it around your working ankle.'],
      ['Hands', 'Face the machine and hold the frame for balance.'],
      ['Feet', 'Standing leg slightly bent, weight on the whole foot.'],
      ['Movement', 'Lean forward slightly and kick the working leg back by squeezing the glute. Do not arch the lower back.'],
      ['Range', 'Back until the glute is fully squeezed, then return the foot under the hip.']
    ),
    views: [{
      label: 'Side', trace: 'ankle',
      start: { hip: [0, -88], trunk: 25, arm: { to: { at: [44, -110] }, bend: [0, 1] }, leg: { angles: [178, 182], foot: 92 }, legFar: { to: { at: [0, -7] }, bend: [1, 0] } },
      end: { hip: [0, -88], trunk: 25, arm: { to: { at: [44, -110] }, bend: [0, 1] }, leg: { angles: [210, 208], foot: 118 }, legFar: { to: { at: [0, -7] }, bend: [1, 0] } },
      props: [floor, ...column(52, -10, -170), { kind: 'cable', from: [47, -10], to: 'ankle' }]
    }]
  },

  // ───────────── Core
  {
    slug: 'plank',
    tempo: tempo('Lift the knees: one straight line', 1.2, 4, 'Lower the knees to rest', 1.2, 1),
    positions: { start: 'On forearms and knees', finish: 'On forearms and toes, straight line from head to heels' },
    setup: steps(
      ['Position', 'Forearms on the floor, elbows directly under the shoulders.'],
      ['Hands', 'Forearms parallel or hands lightly together; shoulders pushed away from the floor.'],
      ['Feet', 'On your toes, feet hip width. Knees down makes it easier.'],
      ['Movement', 'Brace your stomach and squeeze your glutes so the body forms one straight line. Breathe steadily.'],
      ['Range', 'Hold for the set time. Stop when your hips sag or your lower back aches.']
    ),
    views: [{
      label: 'Side', trace: 'hip',
      start: { hip: [-8.6, -30], trunk: 83, arm: { angles: [180, 90] }, leg: { to: { at: [-82, -9] }, bend: [0, 1], foot: -90 } },
      end: { hip: [-8.3, -27.9], trunk: 80.5, arm: { angles: [180, 90] }, leg: { to: { at: [-91, -19] }, bend: [0, 1], foot: -195 } },
      props: [floor]
    }]
  },
  {
    slug: 'dead-bug',
    tempo: tempo('Lower opposite arm and leg', 2, 0.4, 'Return to the start', 1.5, 0.6),
    positions: { start: 'Arms up, knees bent at 90° over the hips', finish: 'Opposite arm and leg reaching long, lower back on the floor' },
    setup: steps(
      ['Position', 'Lie on your back with arms pointing to the ceiling and knees bent at 90° above your hips.'],
      ['Back', 'Press your lower back gently into the floor and keep it there.'],
      ['Movement', 'Slowly lower one arm overhead and the opposite leg towards the floor, breathing out.'],
      ['Range', 'Go only as far as you can keep the lower back down, then return and switch sides.'],
      ['Tip', 'Move slowly; speed makes it easier, not better.']
    ),
    views: [{
      label: 'Side', trace: 'ankle',
      start: { hip: [24, -10], trunk: -90, arm: { angles: [0, 0] }, armFar: { angles: [0, 0] }, leg: { angles: [0, 90], foot: 0 }, legFar: { angles: [0, 90], foot: 0 } },
      end: { hip: [24, -10], trunk: -90, arm: { angles: [-80, -82] }, armFar: { angles: [0, 0] }, leg: { angles: [0, 90], foot: 0 }, legFar: { angles: [78, 82], foot: -8 } },
      props: [floor]
    }]
  },
  {
    slug: 'bird-dog',
    tempo: tempo('Reach opposite arm and leg long', 1.5, 1.5, 'Return to hands and knees', 1.3, 0.6),
    positions: { start: 'Hands under shoulders, knees under hips', finish: 'Arm and opposite leg level with the body, hips square' },
    setup: steps(
      ['Position', 'On hands and knees: hands under the shoulders, knees under the hips.'],
      ['Back', 'Flat back, neck in line with the spine; brace the stomach.'],
      ['Movement', 'Reach one arm forward and the opposite leg back until both are level with your body.'],
      ['Range', 'Hold briefly without letting the hips rotate or the back arch, then return and switch sides.'],
      ['Tip', 'Imagine a glass of water balanced on your lower back.']
    ),
    views: [{
      label: 'Side', trace: 'wrist',
      start: { hip: [0, -50], trunk: 78, head: 12, arm: { angles: [180, 180] }, armFar: { to: { at: [48, -3] }, bend: [-1, 0] }, leg: { angles: [180, 270], foot: 270 }, legFar: { angles: [180, 270], foot: 270 } },
      end: { hip: [0, -50], trunk: 78, head: 12, arm: { angles: [88, 88] }, armFar: { to: { at: [48, -3] }, bend: [-1, 0] }, leg: { angles: [180, 270], foot: 270 }, legFar: { angles: [272, 272], foot: 182 } },
      props: [floor]
    }]
  },
  {
    slug: 'pallof-press',
    tempo: tempo('Press straight out', 1.2, 2, 'Bring it back to the chest', 1.2, 0.6),
    positions: { start: 'Handle at the centre of the chest', finish: 'Arms straight in front, resisting the twist' },
    setup: steps(
      ['Pulley', 'Set the cable at chest height and stand side-on to it, a step away so the cable is tight.'],
      ['Hands', 'Hold the handle with both hands at the middle of your chest.'],
      ['Feet', 'Feet shoulder width, knees soft, hips and shoulders square to the front.'],
      ['Movement', 'Press the handle straight out and hold. The cable tries to twist you: do not let it.'],
      ['Range', 'Hold for two seconds at full reach, then bring it back. Do both sides.']
    ),
    views: [
      {
        label: 'Front', trace: 'wrist',
        start: { hip: [0, -88], trunk: 0, arm: { to: { hip: [3, -45] }, bend: [0.3, 1], fore: 0.5 }, leg: { to: { at: [16, -7] }, bend: [1, 0] } },
        end: { hip: [0, -88], trunk: 0, arm: { to: { hip: [3, -45] }, bend: [0.3, 1], fore: 0.18 }, leg: { to: { at: [16, -7] }, bend: [1, 0] } },
        props: [floor, { kind: 'shape', layer: 'back', d: 'M -112 0 L -112 -200 M -126 0 L -98 0' }, { kind: 'cable', from: [-107, -133] }, { kind: 'bar' }]
      },
      {
        label: 'Side', trace: 'wrist',
        start: { hip: [0, -88], trunk: 0, arm: { to: { chest: [12, 9] }, bend: [0, 1] }, leg: { to: { at: [2, -7] }, bend: [1, 0] } },
        end: { hip: [0, -88], trunk: 0, arm: { to: { chest: [55, 8] }, bend: [0, 1] }, leg: { to: { at: [2, -7] }, bend: [1, 0] } },
        props: [floor, { kind: 'bar' }]
      }
    ]
  }
];

