import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import pacchetto from './package.json' with { type: 'json' };

const BASE = '/goodlibrary-app/';

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "img-src 'self' blob: data:",
  "connect-src 'self' https://api.github.com",
  "object-src 'none'",
  "base-uri 'none'",
].join('; ');

/** Pages non permette header HTTP: la CSP va in un <meta>, e solo in produzione. */
function csp(): Plugin {
  return {
    name: 'goodlibrary-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

function commitCorrente(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'locale';
  }
}

/**
 * I dati veri li usa solo il sito pubblicato: serve la variabile che imposta `pubblica.yml`, e solo
 * quello. Ogni altra compilazione, anche `npm run build` su un computer, usa il ramo delle prove.
 */
const datiVeri = (command: string, mode: string): boolean =>
  command === 'build' && mode === 'production' && process.env.DATI_VERI === 'sito-pubblicato';

/**
 * `--mode prova` compila in dist-prova/ solo le pagine di prova, che espongono ai test e al banco
 * OCR il codice senza interfaccia. Non finisce mai nel sito pubblicato.
 */
export default defineConfig(({ command, mode }) => ({
  base: BASE,
  resolve: {
    alias: {
      '@techstark/opencv-js': fileURLToPath(new URL('./src/ocr/vuoto.ts', import.meta.url)),
      'onnxruntime-web': fileURLToPath(new URL('./src/ocr/vuoto.ts', import.meta.url)),
    },
  },
  build: {
    // La CSP rifiuta i caratteri dentro il CSS, dove Vite metterebbe quelli più piccoli.
    assetsInlineLimit: (file: string) => (file.endsWith('.woff2') ? false : undefined),
    ...(mode === 'prova'
      ? {
          outDir: 'dist-prova',
          rolldownOptions: { input: ['e2e/banco.html', 'scripts/ocr/banco.html'] },
        }
      : { outDir: 'dist' }),
  },
  define: {
    __VERSIONE__: JSON.stringify(`${pacchetto.version} (${commitCorrente()})`),
    __COMPILATO_IL__: JSON.stringify(new Date().toISOString()),
    __DATI_VERI__: JSON.stringify(datiVeri(command, mode)),
    __PAGINE_DI_PROVA__: JSON.stringify(!datiVeri(command, mode)),
  },
  plugins: [
    react(),
    csp(),
    VitePWA({
      disable: mode === 'prova',
      // La registrazione è in src/ui/aggiornamento.ts: nessuna ricarica automatica.
      registerType: 'prompt',
      injectRegister: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // Il motore OCR è grande: si scarica al primo uso e poi resta, anche senza rete.
        // Josefin Sans serve solo in Scaffale: chi usa la Vetrina non deve scaricarlo.
        globIgnores: ['ocr/**', 'assets/worker-entry-*', 'assets/josefin-*'],
        runtimeCaching: [
          {
            urlPattern: /\/(ocr\/.+|assets\/worker-entry-[^/]+)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'ocr', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /\/assets\/josefin-[^/]+\.woff2$/,
            handler: 'CacheFirst',
            // Lo stesso nome è in src/ui/stile/josefin.ts.
            options: { cacheName: 'caratteri', cacheableResponse: { statuses: [200] } },
          },
        ],
        // Già alla prima visita, così il motore OCR scaricato subito dopo resta conservato.
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
      manifest: {
        id: BASE,
        name: 'GoodLibrary',
        short_name: 'GoodLibrary',
        description: 'Le librerie di un piccolo gruppo di amici.',
        lang: 'it',
        dir: 'ltr',
        display: 'standalone',
        start_url: BASE,
        scope: BASE,
        theme_color: '#e9edf5',
        background_color: '#e9edf5',
        icons: [
          { src: 'icone/icona-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone/icona-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icone/icona-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  // `variabili.css` lo legge il test dei contrasti; gli altri fogli di stile restano vuoti.
  // Con i 5 secondi predefiniti un test pesante fallirebbe solo perché la macchina di GitHub è lenta.
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
    testTimeout: 30_000,
    css: { include: /variabili\.css/ },
  },
}));
