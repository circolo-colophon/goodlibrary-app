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

/** Somiglianza tra due testi interi, da 0 a 1: conta anche ciò che manca o avanza ai lati. */
function somiglianza(a, b) {
  let prima = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const ora = [i];
    for (let j = 1; j <= b.length; j++) {
      ora[j] = Math.min(
        prima[j] + 1,
        ora[j - 1] + 1,
        prima[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prima = ora;
  }
  return 1 - prima[b.length] / Math.max(a.length, b.length, 1);
}

/** Le righe lette, più quelle ottenute unendo da sinistra a destra i pezzi della stessa riga. */
function conPezziUniti(righe) {
  const testi = righe.map((r) => r.testo);
  const ordinate = righe.toSorted((a, b) => a.box.x - b.box.x);
  const prolunga = (testo, ultima, dopo) => {
    for (let i = dopo; i < ordinate.length; i++) {
      const altra = ordinate[i];
      const comune =
        Math.min(ultima.box.y + ultima.box.h, altra.box.y + altra.box.h) -
        Math.max(ultima.box.y, altra.box.y);
      const accanto = altra.box.x >= ultima.box.x + ultima.box.w * 0.8;
      if (!accanto || comune < 0.4 * Math.min(ultima.box.h, altra.box.h)) continue;
      const unita = `${testo} ${altra.testo}`;
      if (unita.length > 140) continue;
      testi.push(unita);
      prolunga(unita, altra, i + 1);
    }
  };
  ordinate.forEach((r, i) => {
    prolunga(r.testo, r, i + 1);
  });
  return testi;
}

const numeri = (testo) => (testo.match(/\d+/g) ?? []).join(' ');

/**
 * Le righe di `righeChiave`, trascritte dalla foto, cercate una per una tra quelle lette. `esatta`
 * ignora solo maiuscole, accenti e punteggiatura; `usabile` ammette il 10% di errori nelle lettere
 * ma nessuno nelle cifre.
 */
export function valutaRighe(verita, tipo, righe) {
  if (tipo !== 'colophon') return [];
  const lette = conPezziUniti(righe);
  return Object.entries(verita.righeChiave ?? {}).flatMap(([genere, attese]) =>
    attese.map((attesa) => {
      let migliore = { quanto: 0, testo: '' };
      for (const testo of lette) {
        const quanto = somiglianza(perConfronto(attesa), perConfronto(testo));
        if (quanto > migliore.quanto) migliore = { quanto, testo };
      }
      const cifre = numeri(attesa) === numeri(migliore.testo);
      return {
        genere,
        attesa,
        letta: migliore.quanto >= 0.4 ? migliore.testo : '',
        quanto: migliore.quanto,
        esatta: migliore.quanto === 1,
        usabile: migliore.quanto >= SOGLIA && cifre,
      };
    }),
  );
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
      const chiave = valutaRighe(verita, tipo, esito.righe);
      risultati.push({ prova: prova.replaceAll('+', '/'), libro, tipo, ...esito, campi, chiave });
    }
  }
  return risultati;
}
