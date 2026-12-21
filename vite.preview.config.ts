// Builds the standalone design preview in preview/ (not part of the app).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  root: 'preview',
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: process.env.PREVIEW_OUT || '../dist-preview', emptyOutDir: true }
});
