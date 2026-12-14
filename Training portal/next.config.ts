import type { NextConfig } from 'next'
import { BASE_PATH } from './src/lib/base-path'

// This folder sits inside the website folder, which has a package-lock.json of its own, so Next is told which
// folder is the project (otherwise it picks the website folder and warns about two lockfiles).
const projectRoot = typeof __dirname !== 'undefined' ? __dirname : process.cwd()

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Camera and microphone are needed for in-browser recordings on our own pages only.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
]

const nextConfig: NextConfig = {
  // Served at /careers on the Cleanse website (see src/lib/base-path.ts).
  basePath: BASE_PATH,
  // The website's live mode builds into its own folder, so `npm run dev`, `npm run build` and the tests never touch
  // the copy the live site is running.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Live mode's builds skip the type check (type files left in .next from an older build would fail them);
  // `npm run build`, `npm run typecheck` and the tests still check every type.
  typescript: { ignoreBuildErrors: process.env.NEXT_SKIP_TYPECHECK === '1' },
  poweredByHeader: false,
  // Server-only packages that load native binaries, WASM or optional cloud SDKs.
  serverExternalPackages: [
    '@electric-sql/pglite',
    'pg',
    'ffmpeg-static',
    'nodemailer',
    '@aws-sdk/client-s3',
    '@aws-sdk/s3-request-presigner',
    '@google-cloud/storage',
  ],
  outputFileTracingRoot: projectRoot,
  turbopack: {
    root: projectRoot,
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
      },
    },
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
