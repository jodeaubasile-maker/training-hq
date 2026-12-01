import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

process.env.TZ = 'Europe/Madrid';

export default defineConfig({
  base: './',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,json}'],
        maximumFileSizeToCacheInBytes: 3_000_000,
        globIgnores: ['ocr/**'],
        navigateFallback: 'index.html',
        // The text-recognition engine (~5 MB) is cached on first use, then works offline.
        runtimeCaching: [{ urlPattern: /\/ocr\//, handler: 'CacheFirst', options: { cacheName: 'ocr-engine', expiration: { maxEntries: 10 } } }],
      },
      manifest: {
        name: 'TRAINING HQ',
        short_name: 'TRAINING HQ',
        description: 'One place. All your training. Your health. Your progress.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0B0C0E',
        theme_color: '#0B0C0E',
        start_url: './#/overview',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    passWithNoTests: true,
  },
});
