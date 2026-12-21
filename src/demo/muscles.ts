// Which muscles each exercise trains. "Main" muscles do most of the work
// (the prime movers); "helping" muscles assist or stabilise. Mappings follow
// the target / synergist conventions used by ExRx.net and NASM's exercise
// library, checked against EMG research where sources disagree.

export type Zone =
  | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'adductors'
  | 'chest' | 'abs' | 'obliques' | 'lats' | 'upperBack' | 'lowerBack' | 'traps'
  | 'frontDelts' | 'sideDelts' | 'rearDelts' | 'biceps' | 'brachialis' | 'triceps' | 'forearms';

export const ZONE_INFO: Record<Zone, { name: string; latin: string }> = {
  quads: { name: 'Quadriceps', latin: 'Quadriceps femoris' },
  hamstrings: { name: 'Hamstrings', latin: 'Biceps femoris, semitendinosus, semimembranosus' },
  glutes: { name: 'Glutes', latin: 'Gluteus maximus' },
  calves: { name: 'Calves', latin: 'Gastrocnemius, soleus' },
  adductors: { name: 'Inner thighs', latin: 'Adductor magnus, longus, brevis' },
  chest: { name: 'Chest', latin: 'Pectoralis major' },
  abs: { name: 'Abs', latin: 'Rectus abdominis' },
  obliques: { name: 'Obliques', latin: 'External and internal obliques' },
  lats: { name: 'Lats', latin: 'Latissimus dorsi' },
  upperBack: { name: 'Upper back', latin: 'Rhomboids, middle trapezius, teres major' },
  lowerBack: { name: 'Lower back', latin: 'Erector spinae' },
  traps: { name: 'Traps', latin: 'Upper trapezius' },
  frontDelts: { name: 'Front shoulders', latin: 'Anterior deltoid' },
  sideDelts: { name: 'Side shoulders', latin: 'Lateral deltoid' },
  rearDelts: { name: 'Rear shoulders', latin: 'Posterior deltoid' },
  biceps: { name: 'Biceps', latin: 'Biceps brachii' },
  brachialis: { name: 'Brachialis', latin: 'Brachialis' },
  triceps: { name: 'Triceps', latin: 'Triceps brachii' },
  forearms: { name: 'Forearms', latin: 'Brachioradialis and wrist flexors' }
};

export interface MuscleUse { primary: Zone[]; secondary: Zone[] }

const m = (primary: Zone[], secondary: Zone[] = []): MuscleUse => ({ primary, secondary });

export const MUSCLES: Record<string, MuscleUse> = {
  // Chest: horizontal pressing is led by the pectorals, with the triceps
  // extending the elbow and the front deltoid flexing the shoulder.
  'barbell-bench-press': m(['chest'], ['triceps', 'frontDelts']),
  'dumbbell-bench-press': m(['chest'], ['triceps', 'frontDelts']),
  'incline-dumbbell-press': m(['chest'], ['frontDelts', 'triceps']),
  'machine-chest-press': m(['chest'], ['triceps', 'frontDelts']),
  'cable-fly': m(['chest'], ['frontDelts']),
  'push-up': m(['chest'], ['triceps', 'frontDelts', 'abs']),

  // Back: vertical pulls are led by the lats; horizontal rows share the work
  // between the lats and the mid-back (rhomboids, middle traps).
  'lat-pulldown': m(['lats'], ['biceps', 'brachialis', 'upperBack', 'rearDelts']),
  'seated-cable-row': m(['upperBack', 'lats'], ['rearDelts', 'biceps', 'brachialis']),
  'one-arm-dumbbell-row': m(['lats', 'upperBack'], ['rearDelts', 'biceps', 'brachialis']),
  'barbell-row': m(['upperBack', 'lats'], ['rearDelts', 'biceps', 'brachialis', 'lowerBack']),
  'assisted-pull-up': m(['lats'], ['biceps', 'brachialis', 'upperBack']),
  'inverted-row': m(['upperBack', 'lats'], ['rearDelts', 'biceps', 'abs']),

  // Shoulders
  'seated-dumbbell-press': m(['frontDelts'], ['sideDelts', 'triceps', 'traps']),
  'machine-shoulder-press': m(['frontDelts'], ['sideDelts', 'triceps', 'traps']),
  'lateral-raise': m(['sideDelts'], ['frontDelts', 'traps']),
  'face-pull': m(['rearDelts'], ['upperBack', 'traps']),
  'overhead-press': m(['frontDelts'], ['sideDelts', 'triceps', 'traps', 'abs']),

  // Biceps: hammer curls (neutral grip) shift the work to the brachioradialis
  // and brachialis, with the biceps assisting.
  'dumbbell-curl': m(['biceps'], ['brachialis', 'forearms']),
  'cable-curl': m(['biceps'], ['brachialis', 'forearms']),
  'hammer-curl': m(['forearms', 'brachialis'], ['biceps']),
  'barbell-curl': m(['biceps'], ['brachialis', 'forearms']),

  // Triceps
  'rope-pushdown': m(['triceps']),
  'overhead-dumbbell-extension': m(['triceps']),
  'bench-dip': m(['triceps'], ['chest', 'frontDelts']),

  // Legs
  'goblet-squat': m(['quads', 'glutes'], ['adductors', 'abs']),
  'leg-press': m(['quads', 'glutes'], ['adductors', 'calves']),
  'back-squat': m(['quads', 'glutes'], ['adductors', 'lowerBack', 'abs']),
  'leg-extension': m(['quads']),
  'lying-leg-curl': m(['hamstrings'], ['calves']),
  'dumbbell-split-squat': m(['quads', 'glutes'], ['adductors']),
  'standing-calf-raise': m(['calves']),

  // Glutes: hip hinges are led by the hamstrings and glutes; the adductor
  // magnus also extends the hip.
  'romanian-deadlift': m(['hamstrings', 'glutes'], ['lowerBack', 'adductors']),
  'dumbbell-romanian-deadlift': m(['hamstrings', 'glutes'], ['lowerBack', 'adductors']),
  'hip-thrust': m(['glutes'], ['hamstrings', 'quads', 'adductors']),
  'glute-bridge': m(['glutes'], ['hamstrings']),
  'cable-kickback': m(['glutes'], ['hamstrings']),

  // Core
  plank: m(['abs'], ['obliques']),
  'dead-bug': m(['abs'], ['obliques']),
  'bird-dog': m(['lowerBack', 'glutes'], ['abs']),
  'pallof-press': m(['obliques'], ['abs'])
};

export const musclesFor = (slug: string): MuscleUse => MUSCLES[slug] ?? { primary: [], secondary: [] };
