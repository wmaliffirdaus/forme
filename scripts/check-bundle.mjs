// Fails the build if anything secret-looking reached the shipped files.
// Runs automatically after `vite build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist';
const problems = [];
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

for (const file of walk(dir)) {
  if (file.endsWith('.map')) problems.push(`${file}: source maps must not be published`);
  if (!/\.(js|html|json|webmanifest|css|txt)$/.test(file) && !file.endsWith('_headers')) continue;
  const text = readFileSync(file, 'utf8');
  if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(text)) problems.push(`${file}: contains a Supabase secret key (sb_secret_…)`);
  for (const jwt of text.match(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*/g) ?? []) {
    try {
      const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());
      if (payload.role === 'service_role') problems.push(`${file}: contains a service_role JWT`);
    } catch { /* not a JWT */ }
  }
}

if (problems.length) {
  console.error('Bundle check FAILED:\n' + problems.map((p) => `  - ${p}`).join('\n'));
  process.exit(1);
}
console.log(`Bundle check passed: no secret keys or source maps in ${dir}/`);
