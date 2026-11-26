import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves project sites from https://<user>.github.io/<repo>/, so every
// asset URL has to be prefixed with the repository name. The deploy workflow passes
// the real repository name through VITE_BASE; the default keeps local builds honest.
const base = process.env.VITE_BASE ?? '/LockIn/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // The service worker is hand-written (src/sw.ts) so the caching strategy is
      // explicit and reviewable; the plugin only injects the precache manifest.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'LockIn — Daily Habits',
        short_name: 'LockIn',
        description: 'Local-first tracker for daily food routines, workouts and deep work.',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0D1117',
        theme_color: '#0D1117',
        categories: ['health', 'productivity', 'lifestyle'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    target: 'es2020',
    sourcemap: false,
  },
});
