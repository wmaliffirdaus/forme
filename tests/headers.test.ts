import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { securityHeaders } from '../security-headers.mjs';
import { renderNetlify, renderVercel } from '../scripts/headers-render.mjs';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('security headers', () => {
  it('deploy files match security-headers.mjs (run npm run gen:headers)', () => {
    expect(read('public/_headers')).toBe(renderNetlify());
    expect(read('vercel.json')).toBe(renderVercel());
  });

  it('vercel.json has only fields Vercel accepts (it rejects unknown ones)', () => {
    const cfg = JSON.parse(read('vercel.json')) as Record<string, unknown>;
    expect(Object.keys(cfg).sort()).toEqual(['headers', 'rewrites']);
  });

  it('CSP allows no inline or eval script, and no framing', () => {
    const csp = securityHeaders()['Content-Security-Policy']!;
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval|\*;|'\*'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it('connects only to Supabase', () => {
    expect(securityHeaders()['Content-Security-Policy']).toContain("connect-src 'self' https://*.supabase.co wss://*.supabase.co;");
    expect(securityHeaders({ supabase: 'https://abc.supabase.co/' })['Content-Security-Policy']).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co;");
  });

  it('production adds HSTS', () => {
    expect(securityHeaders()['Strict-Transport-Security']).toMatch(/max-age=31536000/);
    expect(securityHeaders({ production: false })['Strict-Transport-Security']).toBeUndefined();
  });
});
