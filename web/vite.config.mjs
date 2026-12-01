import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Builds the site's design and motion layer into public/v2/ as plain files:
//   /v2/home.js + home.css          the homepage (public/index.html)
//   /v2/platform.js + platform.css  identity and motion for booking, my booking, cleaner, admin, privacy and terms
// Run `npm run build` after editing anything in web/src. The built files are kept in public/v2,
// so `npm start` serves the site without a build step.
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: resolve(import.meta.dirname, '..', 'public', 'v2'),
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: { home: resolve(import.meta.dirname, 'src/home.jsx'), platform: resolve(import.meta.dirname, 'src/platform.js') },
      output: { entryFileNames: '[name].js', chunkFileNames: 'chunk-[name].js', assetFileNames: '[name][extname]' },
    },
  },
});
