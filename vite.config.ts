import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { offline } from './scripts/offline.ts';

/* Relative addresses, so the same build works on any web address. */
export default defineConfig({
  base: './',
  plugins: [react(), offline('.', 'nsbudget-companion')],
  build: {
    target: 'es2022',
    assetsDir: 'assets',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
});
