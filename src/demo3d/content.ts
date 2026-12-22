// What the 3D demonstration says and where the camera looks. No three.js here.
// Set-up text comes from src/demo/specs.ts; this adds a camera for each step.
import type { Zone } from '../demo/muscles';
import type { Demo } from '../demo/specs';

type Centre = 'feet' | 'hands' | 'knees' | 'chest' | 'hips' | 'head';
/** A camera for a set-up step: joints to mark, a machine part to light, and where in the rep (`t`) to stop. */
export interface Shot { mark?: string[]; part?: string; yaw?: number; pitch?: number; size?: number; t?: number; centre?: Centre; play?: boolean }
export interface Mistake {
  id: string; name: string; mark: string[]; why: string; fix: string; yaw: number; pitch?: number;
  /** Which line of the exercise's written mistakes this shows, so it is not repeated. */
  line?: number;
}

const FEET = ['footL', 'footR'], HANDS = ['handL', 'handR'], KNEES = ['kneeL', 'kneeR'], ELBOWS = ['elbowL', 'elbowR'], HEELS = ['ankleL', 'ankleR'], SHOULDERS = ['shoulderL', 'shoulderR'];

/** What most steps with this title need. */
const USUAL: Record<string, Shot> = {
  Feet: { mark: FEET, centre: 'feet', pitch: 28, size: 1.1 },
  Hands: { mark: HANDS, part: 'handle', centre: 'hands', pitch: 10, size: 1 },
  Movement: { play: true },
  Range: { t: 1 }, 'At the bottom': { t: 1 },
  Seat: { part: 'seat', centre: 'hips', size: 1.6 },
  Bench: { part: 'pad', centre: 'hips', size: 1.8 },
  Pulley: { part: 'pulley' }, Pulleys: { part: 'pulley' }
};
/** Steps that need their own camera. */
const SHOTS: Record<string, Record<string, Shot>> = {
  'barbell-bench-press': { Feet: { yaw: -35 }, Hands: { yaw: -20, pitch: 24, size: 1.3 }, Range: { yaw: -80, pitch: 8 } },
  'dumbbell-bench-press': { Bench: { yaw: -80, pitch: 14, size: 1.6, centre: 'chest' }, Feet: { yaw: -30, pitch: 26, size: 1.2 }, Hands: { yaw: -18, pitch: 16 }, 'At the bottom': { mark: ELBOWS, yaw: 0, pitch: 62, size: 1.4, centre: 'chest' } },
  'incline-dumbbell-press': { Bench: { part: 'back', yaw: -88, pitch: 6 }, Hands: { yaw: -20 } },
  'machine-chest-press': { Seat: { yaw: -80, mark: HANDS }, Back: { part: 'back', yaw: -85, centre: 'chest', size: 1.4 }, Hands: { yaw: -40, size: 1.2 } },
  'cable-fly': { Pulleys: { yaw: 0, pitch: 6 }, Position: { yaw: -80, mark: FEET }, Hands: { yaw: 0, size: 1.9 }, Range: { t: 0, yaw: -10, pitch: 40, mark: HANDS } },
  'push-up': { Position: { mark: HANDS, yaw: -30, pitch: 34, centre: 'hands', size: 1.1 }, Body: { mark: ['hips'], yaw: -88, pitch: 4 }, Feet: { yaw: -110, pitch: 14 } },
  'lat-pulldown': { Seat: { mark: FEET, yaw: -110, pitch: 10, size: 1.5, centre: 'knees' }, 'Thigh pad': { part: 'thighs', yaw: -120, pitch: 16, size: 1, centre: 'knees' }, Hands: { yaw: 160, pitch: 4, size: 1.3 }, 'At the bottom': { mark: ELBOWS, yaw: -100, pitch: 4, size: 1.3, centre: 'chest' }, Weights: { part: 'stack', yaw: -60, pitch: 8, t: 0.7 } },
  'seated-cable-row': { Feet: { part: 'plates', yaw: -50, pitch: 20 }, Hands: { yaw: -50, size: 0.9 }, Range: { t: 0, yaw: -88 } },
  'one-arm-dumbbell-row': { Position: { mark: ['kneeL', 'handL'], yaw: 60, pitch: 22, size: 1.7 }, Hands: { yaw: -40, size: 1.4 }, Feet: { mark: ['footR'], yaw: -50 } },
  'barbell-row': { Position: { yaw: -88, pitch: 4 }, Range: { t: 0, yaw: -88, pitch: 4 } },
  'assisted-pull-up': { Setup: { part: 'step', yaw: 150, pitch: 10 }, Hands: { yaw: 170, size: 1.3, pitch: 0 }, Knees: { part: 'knees', mark: KNEES, yaw: -120, centre: 'knees', size: 1.4 }, Range: { t: 0 } },
  'inverted-row': { Bar: { part: 'handle', yaw: -70 }, Hands: { yaw: -30, size: 1.2 }, Feet: { mark: HEELS, yaw: -40 } },
  'seated-dumbbell-press': { Bench: { part: 'back', yaw: -85 }, Hands: { yaw: 0, size: 1.4 }, Range: { t: 0, yaw: 0 } },
  'machine-shoulder-press': { Seat: { yaw: -30, mark: HANDS }, Back: { part: 'back', yaw: -85, centre: 'chest', size: 1.5 }, Hands: { yaw: 0, size: 1.4 } },
  'lateral-raise': { Hands: { yaw: -10, size: 1.3 }, Range: { yaw: 0, mark: HANDS } },
  'face-pull': { Hands: { yaw: -110, size: 0.9 }, Range: { yaw: 180, mark: HANDS, size: 1.5, centre: 'chest' } },
  'overhead-press': { Position: { yaw: -80 }, Hands: { yaw: 0, size: 1.2 }, Body: { mark: ['hips'], t: 1, yaw: -88 } },
  'dumbbell-curl': { Hands: { yaw: -10, size: 1.1 }, Range: { yaw: -88 } },
  'cable-curl': { Position: { yaw: -85 }, Hands: { yaw: -40, size: 1 } },
  'hammer-curl': { Hands: { yaw: -40, size: 1.1 }, Range: { yaw: -88 } },
  'barbell-curl': { Hands: { yaw: -20, size: 1.2 }, Range: { yaw: -88 } },
  'rope-pushdown': { Position: { yaw: -88 }, Hands: { yaw: -40, size: 0.9 }, Range: { t: 0, yaw: -88, mark: ELBOWS } },
  'overhead-dumbbell-extension': { Position: { part: 'back' }, Hands: { yaw: 150, size: 1, part: 'weight', pitch: 14 }, Range: { yaw: -90 } },
  'bench-dip': { Position: { mark: HANDS, part: 'pad', yaw: -50, pitch: 20 }, Range: { mark: ELBOWS, yaw: -88 } },
  'goblet-squat': { Feet: { yaw: -20, pitch: 34, size: 1 }, Hands: { part: 'weight', yaw: -28, pitch: 4, size: 0.95 }, 'Upper body': { yaw: -70, pitch: 4, size: 1.1, centre: 'chest' }, 'At the bottom': { mark: KNEES, yaw: -14, pitch: 6, size: 1.5, centre: 'knees' } },
  'back-squat': { Rack: {}, Bar: { mark: HANDS, part: 'handle', yaw: 155, pitch: 14, centre: 'chest', size: 1.4 }, Range: { yaw: -80, pitch: 4 } },
  'leg-press': { Seat: { t: 1, part: 'back', yaw: -85 }, Hands: { yaw: -50 }, Feet: { part: 'plate', yaw: -130, pitch: 14, size: 1.3 }, Range: { yaw: -88, pitch: 4, mark: ['kneeR'] } },
  'leg-extension': { Seat: { mark: ['kneeR'], yaw: -85, size: 1.4 }, Pad: { part: 'roller', yaw: -40, centre: 'feet', size: 1 }, Hands: { yaw: -60 } },
  'lying-leg-curl': { Bench: { mark: ['kneeR'], yaw: -85, size: 1.9 }, Pad: { part: 'roller', yaw: -120, pitch: 24, centre: 'feet', size: 1.1 }, Hands: { yaw: -40 } },
  'dumbbell-split-squat': { Position: { mark: FEET, yaw: -85, pitch: 8 }, Hands: { yaw: -50, size: 1.2 }, Feet: { yaw: 0, pitch: 24, size: 1.3 }, Range: { mark: ['kneeL'], yaw: -88, pitch: 3 } },
  'standing-calf-raise': { Machine: { part: 'shoulders', mark: SHOULDERS, yaw: 140, pitch: 20, centre: 'chest', size: 1.2 }, Feet: { part: 'step', yaw: -100, pitch: 10, size: 0.9 }, Body: { mark: KNEES, yaw: -95 }, Range: { yaw: -95, centre: 'feet', size: 1 } },
  'romanian-deadlift': { Feet: { yaw: -20, pitch: 34, size: 1 }, Hands: { yaw: -16, pitch: 8, size: 0.9 }, Knees: { mark: KNEES, yaw: -34, pitch: 4, size: 1.4, t: 0.6, centre: 'knees' }, 'At the bottom': { mark: ['spine03'], yaw: -88, pitch: 3, size: 1.6, centre: 'knees' } },
  'dumbbell-romanian-deadlift': { Position: { yaw: -30 }, Hands: { yaw: -20, size: 1 }, Feet: { yaw: -20 }, Range: { yaw: -88, pitch: 3 } },
  'hip-thrust': { Bench: { yaw: -80, pitch: 8, t: 0 }, Bar: { part: 'cushion', mark: HANDS, yaw: -30, pitch: 26, centre: 'hips', size: 1.4 }, Feet: { t: 1, yaw: -60, pitch: 14, size: 1.2 }, Range: { t: 0, yaw: -80, pitch: 6 } },
  'glute-bridge': { Hands: { part: 'mat', yaw: -40, pitch: 34 }, Feet: { yaw: -60 }, Range: { yaw: -88, pitch: 3 } },
  'cable-kickback': { Pulley: { part: 'strap', yaw: -70, centre: 'feet', size: 1.1 }, Hands: { yaw: -50, size: 1.2 }, Feet: { mark: ['footL', 'kneeL'], yaw: 50, pitch: 12, size: 1.4 }, Range: { yaw: -88 } },
  plank: { Position: { mark: ELBOWS, t: 1, yaw: -85, pitch: 6 }, Hands: { part: 'mat', t: 1, yaw: -20, pitch: 34, size: 1.2 }, Feet: { t: 1, yaw: -110, pitch: 14 }, Range: { yaw: -88, pitch: 3 } },
  'dead-bug': { Back: { mark: ['spine04'], part: 'mat', yaw: -88, pitch: 3 }, Range: { yaw: -80 } },
  'bird-dog': { Position: { mark: ['handL', 'handR', 'kneeL', 'kneeR'], yaw: -60 }, Back: { mark: ['spine03'], yaw: -88, pitch: 4 }, Range: { yaw: -80 } },
  'pallof-press': { Pulley: { yaw: -10 }, Hands: { yaw: 10, size: 1 }, Feet: { mark: FEET, yaw: 0 }, Range: { yaw: 40, pitch: 20 } }
};
export const shotFor = (slug: string, step: Demo['setup'][number]): Shot => ({ ...USUAL[step.title], ...SHOTS[slug]?.[step.title] });

/** Cameras [yaw, pitch] for muscles that the equipment, the arms or the floor would hide. */
const UNDER: [number, number] = [150, 14];
export const MUSCLE_VIEW: Record<string, Partial<Record<Zone, [number, number]>>> = {
  'barbell-bench-press': { triceps: UNDER }, 'dumbbell-bench-press': { triceps: UNDER }, 'incline-dumbbell-press': { triceps: UNDER },
  'push-up': { chest: [-40, -28], abs: [-55, -36], triceps: [-120, 20] },
  'inverted-row': { upperBack: [-140, -36], lats: [-125, -26], rearDelts: [-140, -26], abs: [-60, 30], biceps: [-60, 12] },
  'cable-curl': { biceps: [-48, 6], brachialis: [-62, 6], forearms: [-48, 6] },
  'overhead-dumbbell-extension': { triceps: [-100, 4] },
  'leg-press': { quads: [-70, 24], glutes: [-60, -16], adductors: [-120, 44], hamstrings: [-60, -16], calves: [-60, -10] },
  'hip-thrust': { glutes: [-55, -26], hamstrings: [-55, -26], quads: [-40, 24] },
  'glute-bridge': { glutes: [-60, -24], hamstrings: [-60, -28] },
  plank: { abs: [-55, -34], obliques: [-85, 6] }
};

const SWING: Mistake = { id: 'swing', name: 'Swinging your body', mark: ['spine03'], why: 'Your hips and back move the weight, so your arms do less.', fix: 'Stand still and use a lighter weight.', yaw: -90 };
const CURL_ELBOWS: Mistake = { id: 'elbows', name: 'Elbows move forward', mark: ELBOWS, why: 'Your shoulders start to lift the weight.', fix: 'Keep your elbows beside your ribs.', yaw: -90 };
const ARCH = (why: string, fix: string, line?: number): Mistake => ({ id: 'arch', name: 'Arching your lower back', mark: ['spine04'], why, fix, yaw: -90, line });

export const MISTAKES: Record<string, Mistake[]> = {
  'barbell-bench-press': [
    { id: 'flare', name: 'Elbows flare out to 90°', mark: ELBOWS, why: 'It puts more stress on the front of the shoulders.', fix: 'Keep your elbows about 45 to 70° from your sides.', yaw: 0, pitch: 62, line: 1 },
    { id: 'hips', name: 'Hips lift off the bench', mark: ['hips'], why: 'It arches your lower back to help the weight up.', fix: 'Keep your hips down and use a lighter weight.', yaw: -58, pitch: 8, line: 2 }
  ],
  'dumbbell-bench-press': [
    { id: 'flare', name: 'Elbows flare out to 90°', mark: ELBOWS, why: 'It puts more stress on the front of the shoulders.', fix: 'Keep your elbows about 45 to 60° from your body.', yaw: 0, pitch: 62 },
    { id: 'hips', name: 'Hips lift off the bench', mark: ['hips'], why: 'It arches your lower back to help the weight up.', fix: 'Keep your hips down and use a lighter weight.', yaw: -90, line: 2 }
  ],
  'incline-dumbbell-press': [
    { id: 'steep', name: 'Bench set too steep', mark: ['spine02'], why: 'It turns the exercise into a shoulder press.', fix: 'Set the backrest to about 30°.', yaw: -90, line: 0 },
    { id: 'shrug', name: 'Shoulders shrug up at the top', mark: SHOULDERS, why: 'Your neck and shoulders take over from your chest.', fix: 'Keep your shoulder blades back and down on the pad.', yaw: -30, pitch: 14, line: 1 }
  ],
  'machine-chest-press': [
    { id: 'seat', name: 'Seat set too low', mark: HANDS, why: 'The handles sit too high, so your shoulders do more of the work.', fix: 'Raise the seat until the handles are level with mid-chest.', yaw: -70, line: 0 },
    { id: 'lean', name: 'Back comes off the pad', mark: ['spine02'], why: 'Your body weight pushes the handles, so your chest works less.', fix: 'Keep your back against the pad and use a lighter weight.', yaw: -90 }
  ],
  'cable-fly': [
    { id: 'press', name: 'Bending and straightening the arms', mark: ELBOWS, why: 'It turns the fly into a press.', fix: 'Keep the same slight bend in your elbows all the way.', yaw: -10, pitch: 46, line: 0 },
    { id: 'far', name: 'Arms go too far back', mark: SHOULDERS, why: 'It overstretches the front of the shoulders.', fix: 'Stop when your hands are level with your body.', yaw: 0, pitch: 62, line: 1 }
  ],
  'push-up': [
    { id: 'sag', name: 'Hips sag', mark: ['hips'], why: 'It bends your lower back and takes work away from your chest.', fix: 'Brace your stomach and squeeze your glutes.', yaw: -90, line: 0 },
    { id: 'flare', name: 'Elbows go straight out', mark: ELBOWS, why: 'It puts more stress on the front of the shoulders.', fix: 'Point your elbows back at about 45°.', yaw: -30, pitch: 58, line: 1 }
  ],
  'lat-pulldown': [
    { id: 'lean', name: 'Leaning far back', mark: ['spine02'], why: 'Your body weight moves the bar, so your back works less.', fix: 'Keep a small lean of 10 to 15° and use a lighter weight.', yaw: -90, line: 0 },
    { id: 'neck', name: 'Pulling behind the neck', mark: ['neck'], why: 'It forces your shoulders into a weak position.', fix: 'Pull the bar in front of your face to your upper chest.', yaw: -90, line: 1 }
  ],
  'seated-cable-row': [
    { id: 'rock', name: 'Rocking back and forth', mark: ['spine02'], why: 'Your body weight moves the handle, so your back muscles work less.', fix: 'Keep your upper body almost still.', yaw: -90, line: 0 },
    { id: 'round', name: 'Rounding the back on the return', mark: ['spine03'], why: 'It puts the load on your lower back.', fix: 'Let your shoulders reach forward and keep your lower back flat.', yaw: -90, line: 1 }
  ],
  'one-arm-dumbbell-row': [
    { id: 'twist', name: 'Twisting your upper body', mark: ['spine02'], why: 'The twist lifts the weight, so your back muscles work less.', fix: 'Keep both shoulders level with the floor.', yaw: 0, pitch: 12, line: 0 },
    { id: 'shrug', name: 'Pulling up to the shoulder', mark: ['shoulderR'], why: 'Your neck and upper shoulder take over.', fix: 'Pull your elbow back towards your hip.', yaw: -90, line: 1 }
  ],
  'barbell-row': [
    { id: 'stand', name: 'Standing up during the pull', mark: ['hips'], why: 'Your legs and hips lift the bar for you.', fix: 'Keep the same back angle for every rep.', yaw: -90, line: 0 },
    { id: 'round', name: 'Rounding the back', mark: ['spine03'], why: 'It puts more load on your lower back.', fix: 'Keep your chest up and your back flat.', yaw: -90, line: 1 }
  ],
  'assisted-pull-up': [
    { id: 'half', name: 'Stopping short at the bottom', mark: ELBOWS, why: 'You skip the part where your back muscles are stretched.', fix: 'Lower until your arms are straight.', yaw: 180, line: 1 },
    { id: 'kick', name: 'Kicking the legs', mark: KNEES, why: 'The kick lifts you, so your back works less.', fix: 'Keep your knees still on the pad. Add assistance if you need it.', yaw: -90, line: 0 }
  ],
  'inverted-row': [
    { id: 'sag', name: 'Hips sag', mark: ['hips'], why: 'Your body stops moving as one straight line.', fix: 'Squeeze your glutes and brace your stomach.', yaw: -90, line: 0 },
    { id: 'crane', name: 'Reaching with the chin', mark: ['neck'], why: 'It strains your neck and shortens the pull.', fix: 'Look at the ceiling and bring your chest to the bar.', yaw: -90, line: 1 }
  ],
  'seated-dumbbell-press': [
    ARCH('It turns the lift into a chest press and loads your lower back.', 'Keep your back on the pad and brace your stomach.', 0),
    { id: 'forward', name: 'Pressing forward', mark: HANDS, why: 'The weight moves away from your shoulders and gets harder to control.', fix: 'Finish with the dumbbells right above your shoulders.', yaw: -90 }
  ],
  'machine-shoulder-press': [
    { id: 'seat', name: 'Seat set too low', mark: HANDS, why: 'The handles start too high, so you lose the lower part of the movement.', fix: 'Raise the seat until the handles start level with your shoulders.', yaw: -40, line: 0 },
    ARCH('It turns the lift into a chest press and loads your lower back.', 'Keep your back on the pad and use a lighter weight.')
  ],
  'lateral-raise': [
    { ...SWING, why: 'Your legs and back move the weight, so your shoulders do less.', line: 0 },
    { id: 'high', name: 'Lifting above the shoulders', mark: HANDS, why: 'The work moves to your neck and upper back.', fix: 'Stop at shoulder height.', yaw: 0, line: 2 }
  ],
  'face-pull': [
    { id: 'lean', name: 'Leaning back', mark: ['spine02'], why: 'Your body weight pulls the rope for you.', fix: 'Stand tall and use a lighter weight.', yaw: -90, line: 0 },
    { id: 'low', name: 'Pulling to the chest', mark: HANDS, why: 'It becomes a row, and your rear shoulders do less.', fix: 'Pull towards your eyes with your elbows high.', yaw: -90, line: 1 }
  ],
  'overhead-press': [
    { id: 'lean', name: 'Leaning far back', mark: ['spine04'], why: 'It arches and loads your lower back.', fix: 'Squeeze your glutes and brace your stomach.', yaw: -90, line: 0 },
    { id: 'forward', name: 'Pressing the bar forward', mark: HANDS, why: 'The bar moves away from your balance point.', fix: 'Press straight up, close to your face.', yaw: -90, line: 1 }
  ],
  'dumbbell-curl': [{ ...SWING, line: 0 }, { ...CURL_ELBOWS, line: 1 }],
  'cable-curl': [{ ...SWING, name: 'Leaning back', line: 0 }, CURL_ELBOWS],
  'hammer-curl': [SWING, CURL_ELBOWS],
  'barbell-curl': [{ ...SWING, line: 0 }, CURL_ELBOWS],
  'rope-pushdown': [
    { id: 'elbows', name: 'Elbows drift forward', mark: ELBOWS, why: 'Your shoulders and back help to pull the rope down.', fix: 'Keep your elbows beside your ribs.', yaw: -90, line: 0 },
    { id: 'lean', name: 'Leaning over the rope', mark: ['spine02'], why: 'Your body weight pushes the rope down.', fix: 'Keep only a slight lean and use a lighter weight.', yaw: -90, line: 1 }
  ],
  'overhead-dumbbell-extension': [
    { id: 'flare', name: 'Elbows open wide', mark: ELBOWS, why: 'It takes work away from your triceps.', fix: 'Point your elbows forward.', yaw: 0, pitch: 10, line: 0 },
    ARCH('It puts load on your lower back.', 'Brace your stomach and keep your ribs down.', 1)
  ],
  'bench-dip': [
    { id: 'deep', name: 'Going too deep', mark: SHOULDERS, why: 'It overstretches the front of the shoulders.', fix: 'Stop when your elbows are at about 90°.', yaw: -90, line: 0 },
    { id: 'away', name: 'Hips far from the bench', mark: ['hips'], why: 'It puts more strain on your shoulders.', fix: 'Keep your back close to the bench.', yaw: -90 }
  ],
  'goblet-squat': [
    { id: 'knees', name: 'Knees fall inward', mark: KNEES, why: 'It puts extra stress on the knees.', fix: 'Push your knees out over your toes.', yaw: 0, line: 1 },
    { id: 'heels', name: 'Heels lift', mark: HEELS, why: 'Your weight moves onto your toes and you lose balance.', fix: 'Keep your whole foot down. Go less deep if you need to.', yaw: -80, line: 0 }
  ],
  'back-squat': [
    { id: 'knees', name: 'Knees fall inward', mark: KNEES, why: 'It puts extra stress on the knees.', fix: 'Push your knees out over your toes.', yaw: 0, line: 1 },
    { id: 'round', name: 'Rounding the back at the bottom', mark: ['spine03'], why: 'It puts more load on your lower back.', fix: 'Go only as deep as your back stays flat.', yaw: -55, line: 0 },
    { id: 'hips', name: 'Hips rise first', mark: ['hips'], why: 'Your chest drops and your back has to finish the lift.', fix: 'Lift your chest and hips at the same speed.', yaw: -55, line: 2 }
  ],
  'leg-press': [
    { id: 'deep', name: 'Hips roll up at the bottom', mark: ['hips'], why: 'It rounds and loads your lower back.', fix: 'Stop just before your hips leave the pad.', yaw: -90, line: 0 },
    { id: 'lock', name: 'Locking the knees', mark: KNEES, why: 'The load moves from your muscles to your knee joints.', fix: 'Stop just before your legs are straight.', yaw: -90, line: 1 }
  ],
  'leg-extension': [
    { id: 'lift', name: 'Hips lift off the seat', mark: ['hips'], why: 'Your body helps the weight up, so your thighs work less.', fix: 'Hold the handles and use a lighter weight.', yaw: -90 },
    { id: 'half', name: 'Stopping halfway', mark: KNEES, why: 'You miss the part where your thighs work hardest.', fix: 'Lift until your legs are straight, then lower slowly.', yaw: -90 }
  ],
  'lying-leg-curl': [
    { id: 'hips', name: 'Hips lift off the pad', mark: ['hips'], why: 'It arches your lower back, and your hamstrings do less.', fix: 'Press your hips into the pad.', yaw: -90, line: 0 },
    { id: 'half', name: 'Stopping halfway', mark: KNEES, why: 'You miss the part where the muscle is shortest.', fix: 'Use a weight you can curl all the way.', yaw: -90 }
  ],
  'dumbbell-split-squat': [
    { id: 'heel', name: 'Front heel lifts', mark: ['ankleR'], why: 'Your weight moves onto your toes and front knee.', fix: 'Take a longer stride and push through your whole foot.', yaw: -90, line: 0 },
    { id: 'narrow', name: 'Feet in one line', mark: FEET, why: 'It is hard to keep your balance.', fix: 'Keep your feet hip width apart.', yaw: 0, pitch: 10, line: 1 }
  ],
  'standing-calf-raise': [
    { id: 'half', name: 'Short, bouncing reps', mark: HEELS, why: 'Your calves miss the stretch and the full squeeze.', fix: 'Lower your heels below the step, then rise all the way.', yaw: -90, line: 0 },
    { id: 'knees', name: 'Bending the knees', mark: KNEES, why: 'Your thighs help to push the weight up.', fix: 'Keep your knees straight but not locked.', yaw: -90 }
  ],
  'romanian-deadlift': [
    { id: 'round', name: 'Rounding the back', mark: ['spine02'], why: 'It moves the load from your hips to your lower back.', fix: 'Keep your chest up and stop where your back stays flat.', yaw: -90, line: 0 },
    { id: 'squat', name: 'Turning it into a squat', mark: KNEES, why: 'Your knees do the work instead of your hamstrings.', fix: 'Keep your knees soft and still. Push your hips back.', yaw: -90, line: 1 }
  ],
  'dumbbell-romanian-deadlift': [
    { id: 'squat', name: 'Turning it into a squat', mark: KNEES, why: 'Your knees do the work instead of your hamstrings.', fix: 'Keep your knees soft and still. Push your hips back.', yaw: -90, line: 0 },
    { id: 'drift', name: 'Dumbbells drift away', mark: HANDS, why: 'It puts more load on your lower back.', fix: 'Keep the dumbbells close to your legs.', yaw: -90, line: 1 }
  ],
  'hip-thrust': [
    { ...ARCH('Your back finishes the lift instead of your glutes.', 'Keep your ribs down and stop when your body is straight.', 0), yaw: -45, pitch: 12 },
    { id: 'feet', name: 'Feet too far away', mark: FEET, why: 'Your hamstrings take over from your glutes.', fix: 'Place your feet so your shins are upright at the top.', yaw: -50, pitch: 14, line: 1 }
  ],
  'glute-bridge': [
    ARCH('Your back does the work instead of your glutes.', 'Stop when knees, hips and shoulders make a straight line.', 0),
    { id: 'toes', name: 'Heels lift', mark: HEELS, why: 'Your thighs take over from your glutes.', fix: 'Push through your heels.', yaw: -90 }
  ],
  'cable-kickback': [
    ARCH('Your back lifts the leg instead of your glutes.', 'Brace your stomach and stop before your back moves.', 0),
    { id: 'lean', name: 'Tipping your body forward', mark: ['spine02'], why: 'The leg looks higher, but your glutes do no extra work.', fix: 'Hold the frame and keep your upper body still.', yaw: -90 }
  ],
  plank: [
    { id: 'sag', name: 'Hips sag', mark: ['hips'], why: 'It bends and loads your lower back.', fix: 'Squeeze your glutes and brace your stomach. Rest when you lose the line.', yaw: -90, line: 0 },
    { id: 'pike', name: 'Hips too high', mark: ['hips'], why: 'Your abs do less work.', fix: 'Lower your hips until your body is one straight line.', yaw: -90 }
  ],
  'dead-bug': [{ id: 'arch', name: 'Lower back lifts', mark: ['spine04'], why: 'Your abs stop doing the work, and your lower back takes the load.', fix: 'Press your back into the floor and reach less far.', yaw: -90, line: 0 }],
  'bird-dog': [
    { id: 'rotate', name: 'Hips rotate', mark: ['hips'], why: 'You lose the control that this exercise trains.', fix: 'Keep both hip bones facing the floor.', yaw: 180, pitch: 14, line: 0 },
    ARCH('The leg goes higher, but your lower back takes the load.', 'Lift your leg only to hip height.')
  ],
  'pallof-press': [
    { id: 'twist', name: 'Body twists to the cable', mark: ['spine02'], why: 'Your abs are not resisting the pull.', fix: 'Use a lighter weight and keep your chest facing forward.', yaw: 0, pitch: 40, line: 0 },
    { id: 'lean', name: 'Leaning away', mark: ['spine03'], why: 'Your body weight holds the cable for you.', fix: 'Stand tall with your weight on both feet.', yaw: 0 }
  ]
};
