// Files for the moving figure, built by scripts/figures/rig.py from public-domain (CC0) MakeHuman data. See docs/FIGURES.md.
import type { Sex } from '../domain/types';
import type { Fit, RigMeta } from './body';
import femaleUrl from './female.bin?url';
import maleUrl from './male.bin?url';
import fit from './fit.json';
import rig from './rig.json';

export interface Body { meta: RigMeta; buffer: ArrayBuffer }
const loads = new Map<Sex, Promise<Body>>();

async function fetchBody(sex: Sex): Promise<Body> {
  const res = await fetch(sex === 'female' ? femaleUrl : maleUrl);
  if (!res.ok || !res.body) throw new Error(`Figure download failed (${res.status})`);
  const buffer = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return { meta: { ...rig[sex], fit: fit[sex] as Record<string, Fit> } as unknown as RigMeta, buffer };
}

/** Downloads a figure once per visit. A failed download can be tried again. */
export function loadBody(sex: Sex): Promise<Body> {
  let p = loads.get(sex);
  if (!p) {
    p = fetchBody(sex);
    loads.set(sex, p);
    p.catch(() => loads.delete(sex));
  }
  return p;
}
