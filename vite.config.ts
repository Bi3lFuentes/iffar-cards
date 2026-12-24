import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// `vite build --mode demo` gera a versão sem service worker, só para experimentar no navegador.
export default defineConfig(({ mode }) => ({
  base: './', // funciona em qualquer endereço do GitHub Pages
  define: { __DEMO__: JSON.stringify(mode === 'demo') },
  build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist', target: 'es2022' },
  plugins: [
    VitePWA({
      disable: mode === 'demo',
      registerType: 'prompt', // não recarrega no meio de uma questão
      workbox: { globPatterns: ['**/*.{js,css,html,json,png,woff2,webmanifest}'], maximumFileSizeToCacheInBytes: 5_000_000 },
      manifest: {
        id: './',
        name: 'IFFar Cards',
        short_name: 'IFFar Cards',
        description: 'Flashcards e questões para o concurso do IFFar, offline.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['testes/**/*.test.ts'] },
}) as never);
