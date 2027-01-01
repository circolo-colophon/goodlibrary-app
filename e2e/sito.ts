import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { test as base } from '@playwright/test';

const BASE = '/goodlibrary-app/';
const TIPI: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};

export interface Sito {
  url: string;
  /** Stacca la rete per davvero: il server smette di rispondere. */
  spegni(): Promise<void>;
  /** Da qui in poi il service worker risulta diverso, come dopo una pubblicazione. */
  pubblicaNuovaVersione(): void;
  /**
   * Da qui in poi l'app usa questo ramo, come se fosse stata compilata così. Nei file di `dist/`
   * resta quello delle prove: nessuna compilazione fatta qui può usare i dati veri.
   */
  usaRamo(ramo: string): void;
  /**
   * Da qui in poi si aprono con gli effetti di stagione, come sul sito vero. Di solito no: i test
   * cambierebbero esito secondo il giorno in cui girano. Va chiamata prima di aprire una pagina.
   */
  conEffetti(): void;
}

/** Dove il ramo dei dati compare nei file compilati. */
export const RAMO_COMPILATO = /ramoDati:(["'`])([^"'`]*)\1/g;

/** In fondo a `aspetto.js`, che ogni pagina carica per primo: vale anche per i contesti aperti dai test. */
const SENZA_EFFETTI = `\nlocalStorage.getItem('effetti-stagione') ?? localStorage.setItem('effetti-stagione', 'no');`;

/** Serve una cartella compilata come GitHub Pages: 404 per i file mancanti, nessuna riscrittura degli URL. */
async function avvia(cartella: string): Promise<Sito> {
  let suffisso = '';
  let ramo: string | null = null;
  let effetti = false;
  const server = createServer(async (richiesta, risposta) => {
    const percorso = new URL(richiesta.url ?? '/', 'http://localhost').pathname;
    const relativo = percorso === BASE ? 'index.html' : normalize(percorso).slice(BASE.length);
    try {
      if (!percorso.startsWith(BASE)) throw new Error('fuori dal sito');
      let file: Buffer | string = await readFile(join(cartella, relativo));
      if (ramo && relativo.endsWith('.js')) {
        file = file.toString().replace(RAMO_COMPILATO, `ramoDati:"${ramo}"`);
      }
      if (!effetti && relativo === 'aspetto.js') file = file.toString() + SENZA_EFFETTI;
      // no-store: se una pagina si apre offline è merito del service worker, non della cache HTTP.
      risposta.writeHead(200, {
        'content-type': TIPI[extname(relativo)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      risposta.end(relativo === 'sw.js' ? file.toString() + suffisso : file);
    } catch {
      risposta.writeHead(404).end();
    }
  });
  await new Promise<void>((pronto) => server.listen(0, '127.0.0.1', pronto));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${BASE}`,
    spegni: () =>
      new Promise((fatto) => {
        server.close(() => fatto());
        server.closeAllConnections();
      }),
    pubblicaNuovaVersione: () => {
      suffisso = `\n// versione successiva ${Date.now()}`;
    },
    usaRamo: (nuovo) => {
      ramo = nuovo;
    },
    conEffetti: () => {
      effetti = true;
    },
  };
}

export const test = base.extend<{ sito: Sito; banco: Sito }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright richiede la destrutturazione.
  sito: async ({}, usa) => {
    const sito = await avvia('dist');
    await usa(sito);
    await sito.spegni();
  },
  /** La pagina di prova di e2e/banco.ts, con la stessa CSP del sito. */
  // biome-ignore lint/correctness/noEmptyPattern: Playwright richiede la destrutturazione.
  banco: async ({}, usa) => {
    const sito = await avvia('dist-prova');
    await usa({ ...sito, url: `${sito.url}e2e/banco.html` });
    await sito.spegni();
  },
});

export { expect } from '@playwright/test';
