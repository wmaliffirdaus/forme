// Finds the small offsets that make both figures meet their equipment, and
// writes src/demo3d/fit.json. Run: npm run fit:figures
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { makeRig, unpack, type Fit, type RigMeta } from '../../src/demo3d/body';
import { MOVES } from '../../src/demo3d/moves';
import { CONTACTS, bodyAt } from './contacts';

const dir = process.argv[2] ?? 'src/demo3d/', only = process.argv[3]?.split(',');
const metas = JSON.parse(readFileSync(dir + 'rig.json', 'utf8')) as Record<string, RigMeta>;
let old: Record<string, Record<string, Fit>> = {};
try { old = JSON.parse(readFileSync(dir + 'fit.json', 'utf8')) as typeof old; } catch { /* first run */ }
const out: typeof old = {};
let bad = 0;
for (const sex of ['male', 'female']) {
  const m = metas[sex]!, b = gunzipSync(readFileSync(`${dir}${sex}.bin`)), mesh = unpack(m, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
  m.fit = { ...old[sex] };
  const rig = makeRig(m);
  for (const slug of Object.keys(MOVES)) {
    if (only && !only.includes(slug)) continue;
    const rules = CONTACTS[slug]!, now: Fit = (m.fit[slug] = {});
    for (const r of rules) if (r.fit && r.at.length > 1) now[r.fit.key] = r.at.map(() => 0);
    const tuned = rules.filter((r) => r.fit);
    for (let round = 0; round < (tuned.length > 1 ? 6 : 1); round++) for (const r of tuned) r.at.forEach((t, i) => {
      const { key, from, to } = r.fit!, set = (v: number) => { if (r.at.length > 1) (now[key] as number[])[i] = v; else now[key] = v; };
      const gap = (v: number) => { set(v); return r.gap(bodyAt(rig, mesh, slug, t)); };
      let a = from, c = to;
      const rising = gap(c) > gap(a);
      for (let k = 0; k < 13; k++) { const h = (a + c) / 2; if (gap(h) > r.want === rising) c = h; else a = h; }
      set(+((a + c) / 2).toFixed(4));
    });
    for (const r of rules) for (const t of r.at) { const g = r.gap(bodyAt(rig, mesh, slug, t)); if (Math.abs(g - r.want) > (r.tol ?? 4)) { bad++; console.log(`${sex} ${slug} t=${t}: ${r.name} ${g.toFixed(1)}, want ${r.want}`); } }
    let miss = 0, floor = 0;
    for (let t = 0; t <= 1; t += 0.125) { const s = bodyAt(rig, mesh, slug, t); miss = Math.max(miss, s.J.miss * 1000); floor = Math.min(floor, s.low(/./)); }
    if (miss > 4) { bad++; console.log(`${sex} ${slug}: a hand or foot is ${miss.toFixed(0)} mm out of reach`); }
    if (floor < -12) { bad++; console.log(`${sex} ${slug}: ${floor.toFixed(0)} mm below the floor`); }
  }
  out[sex] = m.fit;
}
writeFileSync(dir + 'fit.json', JSON.stringify(out) + '\n');
console.log(bad ? `${bad} to look at` : 'every contact is within tolerance');
if (bad) process.exitCode = 1;
