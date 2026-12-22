# 3D figures

The direction screen (`/progress/goal`) shows a 3D figure for each fitness direction. `src/figure/Figure3D.tsx` loads the viewer (`viewer.ts`, three.js, MIT) and one figure file when the screen opens.

## Source and licence

The figures are generated from MakeHuman (MPFB) body data, which is CC0 (public domain). It was taken from the `anny` 0.6.2 package on PyPI, folder `anny/data/mpfb2`, whose `LICENSE.md` is the CC0 1.0 text. No MakeHuman or Anny program code is used.

## Rebuild

```
pip download --no-deps -d /tmp/anny anny==0.6.2 && python3 -m zipfile -e /tmp/anny/anny-0.6.2-py3-none-any.whl /tmp/anny/x
python3 scripts/figures/build.py /tmp/anny/x   # needs numpy
node scripts/figures/stills.mjs
```

- `build.py` mixes the adult shapes, poses the body, adds training clothes, gives the female figure a moderate natural bust, keeps the chest free of surface detail, and stops with an error if covered skin sits above the fabric.
- `female.bin` and `male.bin` are gzip files: triangle lists, the balanced figure, four other shapes stored as differences, and seven muscle areas. `tests/direction.test.ts` checks them.
- `stills/` holds front, side and back pictures for devices without WebGL 2.

## Exercise demonstrations

Each exercise page, the live workout card and the workout info sheet show the same kind of figure doing the exercise (`src/demo3d/`). Phones without WebGL 2 get the 2D version in `src/demo/`.

- `body.ts` turns a pose into bone positions (arms, legs, hands, grip). `moves.ts` has one pose function per exercise, and also the poses for its common mistakes. `gear.ts` builds the equipment. `stage.ts` draws everything with three.js.
- `content.ts` has the mistakes and a camera for each set-up step. The set-up text is in `src/demo/specs.ts` and `more.ts`, and the muscles are in `src/demo/muscles.ts`, shared with the 2D version.
- `scripts/figures/contacts.ts` lists where the body must touch or clear the equipment. `fit.ts` finds small offsets that make both figures meet those points and writes `fit.json`. `tests/demo3d.test.ts` checks the result, the joint limits and the reach for all 40 exercises.
- `stage-*.js`, `three-*.js` and the `.bin` files are not in the first download. The service worker keeps them after a demonstration first opens.

After you change a pose, a contact or the equipment, run the fit again. It must print "every contact is within tolerance".

```
python3 -I scripts/figures/rig.py /tmp/anny/x   # only when the body itself changes
npm run fit:figures
```

The movements follow common coaching guidance. A coach or physiotherapist has not reviewed them.

## Rules

- Figures are clothed adults with one neutral look. Do not add before/after pairs, scores or comparisons with the user.
- The figure never changes with the user's progress.
- Under-18s and people who follow a doctor's food advice see the balanced figure for every direction.
