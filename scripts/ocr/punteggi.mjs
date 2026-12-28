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

/** Un numero deve comparire esatto e isolato; l'ISBN con tutte le cifre; il resto al 90%. */
function compare(campo, valore, testo, normale) {
  if (/^\d+$/.test(valore)) {
    return new RegExp(`(?<!\\d)${valore}(?!\\d)`).test(normale);
  }
  // In lettere vale solo la forma esatta: `tricesima` somiglia a `tredicesima` ma è un altro numero.
  if (campo === 'ristampa') return normale.includes(perConfronto(valore));
  if (campo === 'isbn') return testo.replace(/[^\d]/g, '').includes(valore.replace(/\D/g, ''));
  return somiglianzaParziale(perConfronto(valore), normale) >= SOGLIA;
}

/**
 * I modi in cui un campo può essere stampato. La ristampa è il numero di tiratura, ma alcuni
 * editori lo scrivono in lettere e lo chiamano edizione: vale anche il testo di `edizione`.
 */
function scritture(verita, campo) {
  const forme = [[verita[campo]].flat()];
  if (campo === 'ristampa' && verita.edizione) forme.push([verita.edizione]);
  return forme;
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
  // `altro` è testo libero scritto da noi: non è un campo da leggere.
  const campi = (verita.visibile[tipo.split('-')[0]] ?? []).filter((campo) => campo !== 'altro');
  return campi.map((campo) => ({
    campo,
    letto: scritture(verita, campo).some((forma) =>
      forma.every((v) => compare(campo, String(v), testo, normale)),
    ),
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
