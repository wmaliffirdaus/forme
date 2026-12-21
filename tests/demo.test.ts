import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../src/data/exercises';
import { DEMOS, demoFor } from '../src/demo/specs';
import { MUSCLES, ZONE_INFO, type Zone } from '../src/demo/muscles';
import { ANATOMY } from '../src/demo/anatomy';
import { SEG, dist, solveFront, solveSide, type Limb, type Vec } from '../src/demo/rig';

describe('exercise demonstrations', () => {
  it('every exercise has a demonstration and a muscle mapping', () => {
    for (const e of EXERCISES) {
      expect(demoFor(e.slug), e.slug).toBeDefined();
      const m = MUSCLES[e.slug];
      expect(m, e.slug).toBeDefined();
      expect(m!.primary.length, e.slug).toBeGreaterThan(0);
      expect(m!.primary.filter((z) => m!.secondary.includes(z)), `${e.slug} lists a muscle as both main and helping`).toEqual([]);
    }
    expect(DEMOS.length).toBe(EXERCISES.length);
    expect(new Set(DEMOS.map((d) => d.slug)).size).toBe(DEMOS.length);
  });

  it('every muscle used can be seen on the figure and has a name', () => {
    const drawn = new Set(Object.values(ANATOMY).flatMap((v) => v.regions.map((r) => r.zone)));
    for (const [slug, m] of Object.entries(MUSCLES)) {
      for (const z of [...m.primary, ...m.secondary] as Zone[]) {
        expect(drawn.has(z), `${slug}: ${z}`).toBe(true);
        expect(ZONE_INFO[z].name.length).toBeGreaterThan(0);
      }
    }
  });

  it('hands and feet stay on their handles, floor and platforms through the whole rep', () => {
    // A planted hand or foot that the limb cannot reach would slide across
    // the picture; allow 2 cm for a deliberately straight (locked) limb.
    for (const d of DEMOS) {
      for (const v of d.views) {
        const solve = v.label === 'Front' ? solveFront : solveSide;
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const j = solve(v.start, v.end, t);
          const check = (a: Limb, b: Limb, got: Vec, what: string) => {
            if (a.to && b.to && 'at' in a.to && 'at' in b.to && a.to.at.join() === b.to.at.join()) {
              expect(dist(got, a.to.at), `${d.slug} ${v.label} ${what} at t=${t}`).toBeLessThan(2);
            }
          };
          check(v.start.arm, v.end.arm, j.wrist, 'hand');
          check(v.start.leg, v.end.leg, j.ankle, 'foot');
          if (v.label === 'Side') {
            check(v.start.armFar ?? v.start.arm, v.end.armFar ?? v.end.arm, j.wristFar, 'far hand');
            check(v.start.legFar ?? v.start.leg, v.end.legFar ?? v.end.leg, j.ankleFar, 'far foot');
          }
          for (const p of [j.hip, j.shoulder, j.wrist, j.ankle, j.knee, j.elbow]) {
            expect(Number.isFinite(p[0]) && Number.isFinite(p[1]), d.slug).toBe(true);
          }
        }
      }
    }
  });

  it('keeps limb lengths fixed (no stretching) in the picture plane', () => {
    for (const d of DEMOS) {
      for (const v of d.views.filter((x) => x.label === 'Side')) {
        const fore = (l: Limb) => l.fore ?? 1;
        if (fore(v.start.leg) !== 1 || fore(v.end.leg) !== 1) continue;
        for (const t of [0, 0.5, 1]) {
          const j = solveSide(v.start, v.end, t);
          expect(dist(j.hip, j.knee), d.slug).toBeCloseTo(SEG.thigh, 0);
          expect(dist(j.knee, j.ankle), d.slug).toBeCloseTo(SEG.shank, 0);
        }
      }
    }
  });

  it('has a sensible tempo and set-up notes', () => {
    for (const d of DEMOS) {
      expect(d.tempo.out.seconds).toBeGreaterThan(0.5);
      expect(d.tempo.back.seconds).toBeGreaterThan(0.5);
      expect(d.setup.length).toBeGreaterThanOrEqual(4);
      expect(d.positions.start.length).toBeGreaterThan(5);
    }
  });
});
