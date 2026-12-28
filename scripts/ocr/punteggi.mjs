// Quanti campi di verita.json compaiono nel testo letto: il limite massimo per il piano 2.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
const { perConfronto, somiglianzaParziale } = await server.ssrLoadModule(
  '/src/dominio/normalizza.ts',
);
await server.close();

export const PRINCIPALI = ['copertina', 'frontespizio', 'colophon', 'finito'];
const SOGLIA = 0.9;
const NUMERI = ['annoEdizione', 'annoPrimaEdizione', 'annoStampa', 'ristampa', 'numeroCollana'];

/** Un numero deve comparire esatto e isolato; l'ISBN con tutte le cifre; il resto al 90%. */
function compare(campo, valore, testo, normale) {
  if (NUMERI.includes(campo) || /^\d+$/.test(valore)) {
    return new RegExp(`(?<!\\d)${valore}(?!\\d)`).test(normale);
  }
  if (campo === 'isbn') return testo.replace(/[^\d]/g, '').includes(valore.replace(/\D/g, ''));
  return somiglianzaParziale(perConfronto(valore), normale) >= SOGLIA;
}

const conAccenti = (v) =>
  typeof v === 'string' && /[^\p{ASCII}]/u.test(v) && !/\p{Script=Cyrillic}/u.test(v);
/** Conserva gli accenti e ignora solo maiuscole, spazi e forma degli apostrofi. */
const tipografia = (v) =>
  v
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, ' ');

/** Tutti i campi visibili in una foto, ciascuno letto o no. Un elenco vale se c'è per intero. */
export function valuta(verita, tipo, righe) {
  const testo = righe.map((riga) => riga.testo).join('\n');
  const normale = perConfronto(testo);
  // Una foto extra mostra la stessa pagina di quella principale: `colophon-buia` è un colophon.
  return (verita.visibile[tipo.split('-')[0]] ?? []).map((campo) => ({
    campo,
    letto: [verita[campo]].flat().every((v) => compare(campo, String(v), testo, normale)),
    accenti: [verita[campo]]
      .flat()
      .filter(conAccenti)
      .map((v) => tipografia(testo).includes(tipografia(v))),
    cirillico: /\p{Script=Cyrillic}/u.test(String(verita[campo])),
  }));
}

export async function carica(browser) {
  const radice = join('samples/.ocr', browser);
  const risultati = [];
  for (const prova of await readdir(radice).catch(() => [])) {
    for (const file of await readdir(join(radice, prova))) {
      const [libro, resto] = file.split('__');
      const tipo = resto.replace(/\.\w+\.json$/, '');
      const verita = JSON.parse(await readFile(join('samples', libro, 'verita.json'), 'utf8'));
      const esito = JSON.parse(await readFile(join(radice, prova, file), 'utf8'));
      const campi = valuta(verita, tipo, esito.righe);
      risultati.push({ prova: prova.replaceAll('+', '/'), libro, tipo, ...esito, campi });
    }
  }
  return risultati;
}
