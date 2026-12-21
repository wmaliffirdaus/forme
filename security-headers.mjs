// One definition of FORME's HTTP security headers, used by:
// - scripts/gen-headers.mjs → public/_headers (Netlify, Cloudflare Pages) and vercel.json
// - vite preview (so the end-to-end tests run under the same policy)

/**
 * @param {{ supabase?: string, production?: boolean }} opts
 *   supabase: origin the app talks to (default: any *.supabase.co project)
 *   production: adds HSTS and upgrade-insecure-requests (HTTPS hosts only)
 */
export function securityHeaders({ supabase, production = true } = {}) {
  const api = supabase ? [new URL(supabase).origin, new URL(supabase).origin.replace(/^http/, 'ws')] : ['https://*.supabase.co', 'wss://*.supabase.co'];
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self' ${api.join(' ')}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(production ? ['upgrade-insecure-requests'] : [])
  ].join('; ');
  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    ...(production ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {})
  };
}
