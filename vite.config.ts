import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// На GitHub Pages сайт живёт в подпапке /имя-репозитория/, адрес задаёт workflow через VITE_BASE.
const base = process.env.VITE_BASE ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png'],
      manifest: {
        name: 'Медиатрекер',
        short_name: 'Медиатрекер',
        description: 'Трекер фильмов, сериалов, аниме, дорам, манги и книг',
        lang: 'ru',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#0d1014',
        theme_color: '#0d1014',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/\/shiki\//, /\/books\//, /\/hbo\//, /\/api\//],
        globPatterns: ['**/*.{js,css,html,png,svg,jpg}'],
        runtimeCaching: [
          {
            // шрифты Google
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'fonts', expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            // постеры из TMDB, Jikan и Open Library: показываем из кэша, обновляем в фоне
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'posters',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    // то же самое, что public/_redirects на Netlify, но для npm run dev
    proxy: { '/shiki': { target: 'https://shikimori.one', changeOrigin: true, rewrite: (p) => p.replace(/^\/shiki/, '') } },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
