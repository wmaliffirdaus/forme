// The 3D demonstrations: every exercise moves, touches its equipment where it
// should, and stays inside normal joint limits, on both figures.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { CONTACTS, bodyAt } from '../scripts/figures/contacts';
import { EXERCISES } from '../src/data/exercises';
import { demoFor } from '../src/demo/specs';
import { makeRig, solve, unpack, type RigMeta } from '../src/demo3d/body';
import { MISTAKES, shotFor } from '../src/demo3d/content';
import { makeGear } from '../src/demo3d/gear';
import { MOVES, poseOf } from '../src/demo3d/moves';

const read = (f: string) => readFileSync(`src/demo3d/${f}`);
const metas = JSON.parse(read('rig.json').toString()) as Record<string, RigMeta>, fits = JSON.parse(read('fit.json').toString()) as Record<string, RigMeta['fit']>;
const FIGURES = ['male', 'female'].map((sex) => {
  const m = metas[sex]!, b = gunzipSync(read(`${sex}.bin`));
  m.fit = fits[sex]!;
  return { sex, rig: makeRig(m), mesh: unpack(m, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer) };
});
const SLUGS = EXERCISES.map((e) => e.slug);

it('has a movement, equipment rules and mistakes for all 40 exercises', () => {
  expect(SLUGS).toHaveLength(40);
  for (const table of [MOVES, CONTACTS, MISTAKES]) expect(Object.keys(table).sort()).toEqual([...SLUGS].sort());
});

describe.each(FIGURES)('$sex figure', ({ rig, mesh }) => {
  it.each(SLUGS)('%s', (slug) => {
    for (const c of CONTACTS[slug]!) for (const t of c.at) expect(Math.abs(c.gap(bodyAt(rig, mesh, slug, t)) - c.want), `${c.name} at ${t}`).toBeLessThanOrEqual(c.tol ?? 4);
    let first = '';
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const b = bodyAt(rig, mesh, slug, t);
      expect(b.J.miss * 1000, `hands and feet reach at ${t}`).toBeLessThan(5);
      expect(b.low(/./), `above the floor at ${t}`).toBeGreaterThan(-13);
      for (const s of ['L', 'R'] as const) {
        expect(b.J.elbowAngle[s]).toBeLessThan(152);
        expect(b.J.kneeAngle[s]).toBeLessThan(150);
      }
      const now = JSON.stringify(b.J.at);
      expect(now).not.toBe(first);
      first = now;
    }
  });
});

it('no two exercises share the same movement', () => {
  const { rig } = FIGURES[0]!, seen = new Set(SLUGS.map((s) => JSON.stringify([0, 0.5, 1].map((t) => { const { J } = solve(rig, poseOf(s, t, null, rig)); return [J.at, J.grip]; }))));
  expect(seen.size).toBe(40);
});

it.each(SLUGS)('%s: mistakes and set-up steps point at real joints and parts', (slug) => {
  const { rig } = FIGURES[0]!, gear = makeGear(slug), parts = gear.parts(), start = solve(rig, poseOf(slug, 0, null, rig)).J;
  const lines = EXERCISES.find((e) => e.slug === slug)!.mistakes.length;
  for (const m of MISTAKES[slug]!) {
    const differs = [0, 0.5, 1].some((t) => { const a = solve(rig, poseOf(slug, t, null, rig)).J, b = solve(rig, poseOf(slug, t, m.id, rig)).J; return Object.keys(a.at).some((k) => a.at[k]!.distanceTo(b.at[k]!) > 0.03); });
    expect(differs, `${m.id} looks different from the correct form`).toBe(true);
    for (const j of m.mark) expect(start.at[j], j).toBeDefined();
    if (m.line !== undefined) expect(m.line).toBeLessThan(lines);
  }
  for (const step of demoFor(slug)!.setup) {
    const shot = shotFor(slug, step);
    for (const j of shot.mark ?? []) expect(start.at[j], j).toBeDefined();
    if (shot.part) expect(parts, step.title).toContain(shot.part);
  }
  for (const t of [0, 0.5, 1]) gear.update(solve(rig, poseOf(slug, t, null, rig)).J, start);
  gear.group.traverse((o) => expect([o.position.x, o.position.y, o.position.z, o.quaternion.w].every(Number.isFinite), 'no broken positions').toBe(true));
  gear.dispose();
});
