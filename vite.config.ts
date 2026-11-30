import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Apex — Foco, Maratona, Agenda e Relatório',
        short_name: 'Apex',
        description:
          'Aplicativo minimalista de foco (Pomodoro e Blitz), maratona sem limite, agenda semanal e relatório de atividade com sincronização na nuvem.',
        theme_color: '#050509',
        background_color: '#050509',
        display: 'standalone',
        orientation: 'any',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2,woff}'],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
