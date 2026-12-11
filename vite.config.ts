import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { offline } from './scripts/offline.ts';

/* Relative addresses, so the same build works on any web address. */
export default defineConfig({
  base: './',
  plugins: [react(), offline('.', 'nsbudget-companion')],
  build: {
    /* older browsers too (11 Dec 2026), like NSBudget */
    target: ['chrome90', 'firefox90', 'safari14', 'edge90'],
    assetsDir: 'assets',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
});
