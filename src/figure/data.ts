// Figure files: built by scripts/figures from public-domain (CC0) MakeHuman data. See docs/FIGURES.md.
import type { Sex } from '../domain/types';
import femaleUrl from './female.bin?url';
import maleUrl from './male.bin?url';
import metaJson from './meta.json';

export interface FigureMeta {
  verts: number; bodyVerts: number; bodyIndex: number; clothIndex: number; scale: number; shapes: string[];
  shoulder: number[]; frontZ: number; hip: number; knee: number;
}
export interface FigureData { meta: FigureMeta; buffer: ArrayBuffer }

const loads = new Map<Sex, Promise<FigureData>>();

async function fetchFigure(sex: Sex): Promise<FigureData> {
  const res = await fetch(sex === 'female' ? femaleUrl : maleUrl);
  if (!res.ok || !res.body) throw new Error(`Figure download failed (${res.status})`);
  const buffer = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return { meta: metaJson[sex], buffer };
}

/** Downloads a figure once per visit. A failed download can be tried again. */
export function loadFigure(sex: Sex): Promise<FigureData> {
  let p = loads.get(sex);
  if (!p) {
    p = fetchFigure(sex);
    loads.set(sex, p);
    p.catch(() => loads.delete(sex));
  }
  return p;
}
