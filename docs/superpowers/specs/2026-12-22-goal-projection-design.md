# Goal projection

**Why:** show how training may progress from the user's own habits, honestly. Approved from mockups on 22 Dec 2026.

**Goals:** pick or explore a goal (strength, muscle, fitness); a 4, 8 and 12 week timeline; "Same habits" and "Full plan" outcomes; workout, protein and sleep habits; up to three suggestions.

**Not included:** body shape, before/after images, muscle gain predictions, fat loss projection, guaranteed results.

**Approaches:** fixed rules on the device (chosen: free, offline, testable) or AI-written text (cost per use, numbers hard to check).

## Rules (`src/domain/projection.ts`)

- Window: the last 28 days, or less if the first workout is newer (at least 14).
- Shown only after 4 workouts in 3 different calendar weeks (last 12 weeks), and at least one in the last 28 days. Strength also needs one weighted exercise logged in 3 workouts.
- Strength starts from the best estimated single lift (Epley, 12 reps or fewer) in the last 28 days and grows along a logarithmic curve, so it slows down as training weeks add up. Yearly range by experience: new 15-50%, returning 12-45%, experienced 3-15%. The shape and the 30-50% first-year figure come from Steele et al. (2022). The lower ends, the experienced range and the adjustments below are FORME's own cautious choices.
- Fewer workouts than planned lower the range. Flat or falling recent lifts, or less than one workout a week, put the low end at no change. Low protein or short sleep lowers only the high end.
- Muscle and fitness project counts (sets, workouts) at the current pace, plus or minus 10%.
- Assisted exercises are left out: more weight makes them easier.
- Nutrition numbers follow the existing safety rules (hidden under 18, or when the user chose to hide them).

The goal is stored in the existing `profiles.goals[0]`. No database change.

## Update: fitness directions and 3D figures (approved from a prototype, 22 Dec 2026)

- Directions: Balanced, Lean, Athletic, Muscular, Bulky, or the user's own goal. Each has one 3D figure (own goal uses Balanced), a muscle focus, and three logged habits.
- Figures are visual inspiration. They do not change with progress, and FORME still does not predict body shape or muscle gain.
- Under-18s and people who follow a doctor's food advice see one neutral figure and general food guidance.
- Without WebGL 2, the screen shows labelled pictures instead.
- The earlier strength, muscle and fitness screen is now "Full projection", one tap deeper.
