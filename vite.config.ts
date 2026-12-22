/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import { securityHeaders } from './security-headers.mjs';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  // Local preview serves the same security headers as production (minus
  // HSTS), so the end-to-end tests catch any Content-Security-Policy break.
  preview: {
    headers: securityHeaders({ supabase: loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL, production: false })
  },
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } } } },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits for the user's tap (UpdateBanner), so the app
      // never reloads mid-workout.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'FORME',
        short_name: 'FORME',
        description: 'Simple training. Meaningful progress.',
        lang: 'en',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        categories: ['health', 'fitness', 'lifestyle'],
        shortcuts: [
          { name: 'Plan my week', url: '/workout', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
          { name: 'Progress', url: '/progress', icons: [{ src: '/icon-192.png', sizes: '192x192' }] }
        ],
        background_color: '#0B0B0C',
        theme_color: '#0B0B0C',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // App shell only. Supabase requests are never cached by the service
        // worker: offline data comes from IndexedDB, not from stale HTTP.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The 3D code and figures (under 1 MB) download when a 3D figure
        // first opens, then stay on the device for offline use.
        // Take charge on the first visit, so a figure opened then is kept too.
        // Updates still wait for the user's tap.
        clientsClaim: true,
        globIgnores: ['**/{viewer,stage,three}-*.js'],
        runtimeCaching: [{
          urlPattern: /\/assets\/((viewer|stage|three)-[^/]+\.js|[^/]+\.(bin|webp))$/,
          handler: 'CacheFirst',
          options: { cacheName: 'figures', expiration: { maxEntries: 24 }, cacheableResponse: { statuses: [200] } }
        }],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/auth\//]
      }
    })
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts']
  }
}));
