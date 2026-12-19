/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Loco',
        short_name: 'Loco',
        description: 'A single-player railroad adventure.',
        theme_color: '#2b1d14',
        background_color: '#2b1d14',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webp,glb,woff2,mp3}'],
        // The diesel set and the ambience load on demand (lazy in the sample manifest), so it is
        // not precached; once fetched it is kept for offline play.
        globIgnores: ['**/audio/diesel-*.mp3', '**/audio/amb-*.mp3', '**/art/og-image.jpg'],
        runtimeCaching: [
          {
            urlPattern: /\/audio\/(diesel|amb)-[\w-]+\.mp3$/,
            handler: 'CacheFirst',
            options: { cacheName: 'loco-diesel-audio', expiration: { maxEntries: 60 } },
          },
        ],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  build: { chunkSizeWarningLimit: 1500 },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'] },
});
