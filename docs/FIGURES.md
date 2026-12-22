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

## Rules

- Figures are clothed adults with one neutral look. Do not add before/after pairs, scores or comparisons with the user.
- The figure never changes with the user's progress.
- Under-18s and people who follow a doctor's food advice see the balanced figure for every direction.
