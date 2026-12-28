import { execSync } from 'node:child_process';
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
 * `--mode prova` compila in dist-prova/ la sola pagina e2e/banco.html, che espone ai test nel
 * browser il codice senza interfaccia. Non finisce mai nel sito pubblicato.
 */
export default defineConfig(({ mode }) => ({
  base: BASE,
  build:
    mode === 'prova'
      ? { outDir: 'dist-prova', rolldownOptions: { input: 'e2e/banco.html' } }
      : { outDir: 'dist' },
  define: {
    __VERSIONE__: JSON.stringify(`${pacchetto.version} (${commitCorrente()})`),
    __COMPILATO_IL__: JSON.stringify(new Date().toISOString()),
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
        globPatterns: ['**/*.{js,css,html,png,svg}'],
        cleanupOutdatedCaches: true,
      },
      manifest: {
        id: BASE,
        name: 'GoodLibrary',
        short_name: 'GoodLibrary',
        description: 'La libreria condivisa di un piccolo gruppo di amici.',
        lang: 'it',
        dir: 'ltr',
        display: 'standalone',
        start_url: BASE,
        scope: BASE,
        theme_color: '#1f4d3f',
        background_color: '#1f4d3f',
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
  test: { include: ['src/**/*.test.{ts,tsx}'] },
}));
