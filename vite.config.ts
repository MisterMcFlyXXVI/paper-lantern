import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Shown in Settings → About so it's easy to tell which version a device is running.
const BUILD = `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · ${(process.env.VERCEL_GIT_COMMIT_SHA ?? 'local').slice(0, 7)}`;

export default defineConfig({
  define: { __APP_BUILD__: JSON.stringify(BUILD) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/favicon-64.png'],
      manifest: {
        name: 'Paper Lantern',
        short_name: 'PaperLantern',
        description: 'A cozy offline reader, scanner and TV caster for illustrated children’s books.',
        theme_color: '#F3EBDA',
        background_color: '#F3EBDA',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        categories: ['books', 'education', 'kids'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell, fonts, theme paintings (themes/*.webp), pdf.js worker (.mjs), wasm
        // decoders and standard fonts are precached, so every room works offline.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,webp,ico,woff,woff2,wasm,pfb,ttf}'],
        globIgnores: ['pdfjs/cmaps/**', 'pdfjs/wasm/quickjs*'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // CJK CMaps are large and rarely needed: cache on first use.
            urlPattern: ({ url }) => url.pathname.startsWith('/pdfjs/cmaps/'),
            handler: 'CacheFirst',
            options: { cacheName: 'pdfjs-cmaps', expiration: { maxEntries: 200 } },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
  },
});
