// Bundles fit.ts with the project's own Vite, then runs it: npm run fit:figures
import { rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { build } from 'vite';

const outDir = 'node_modules/.cache/fit';
await build({ configFile: false, logLevel: 'error', publicDir: false, build: { ssr: 'scripts/figures/fit.ts', outDir, emptyOutDir: true } });
const { status } = spawnSync(process.execPath, [`${outDir}/fit.js`], { stdio: 'inherit' });
rmSync(outDir, { recursive: true });
process.exit(status ?? 1);
