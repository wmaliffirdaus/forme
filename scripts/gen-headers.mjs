// Writes the deploy header files from security-headers.mjs.
// Run: npm run gen:headers   (a unit test fails if they are out of date)
import { writeFileSync } from 'node:fs';
import { renderNetlify, renderVercel } from './headers-render.mjs';

writeFileSync(new URL('../public/_headers', import.meta.url), renderNetlify());
writeFileSync(new URL('../vercel.json', import.meta.url), renderVercel());
console.log('Wrote public/_headers and vercel.json');
