// Builds a design proposal in design/<name>/ (not part of the app).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  root: `design/${process.env.DESIGN ?? 'nutrition'}`,
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: process.env.DESIGN_OUT || '../../dist-design', emptyOutDir: true }
});
