import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Builds the homepage's app showcase layer into public/v3/ as plain files (it was developed in labs/app-showcase and went
// live on 2026-11-26):
//   /v3/showcase.js + showcase.css   the app showcase ("Show us what needs attention", one scene per scroll gesture on a
//                                    computer, tap to continue on phones), Before & After ("the reveal"), the closing
//                                    phone, smooth scrolling and the touch-device speed-ups
//   /v3/laundry.mp4                  the laundry clip shown in the app's camera
// Source: web/showcase/ (entry main.jsx). `npm run build` builds this after the main homepage bundle (web/vite.config.mjs).
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  publicDir: false,
  base: '/v3/',
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: resolve(import.meta.dirname, '..', 'public', 'v3'),
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: { showcase: resolve(import.meta.dirname, 'showcase/main.jsx') },
      output: { entryFileNames: '[name].js', chunkFileNames: 'chunk-[name].js', assetFileNames: '[name][extname]' },
    },
  },
});
