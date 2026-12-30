// Ferma la pubblicazione se i file compilati non usano il ramo dei dati veri, e solo quello.
// Uso: node scripts/controllaRamo.mjs <cartella> <ramo>
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const [cartella, atteso] = process.argv.slice(2);
if (!cartella || !atteso) {
  console.error('Uso: node scripts/controllaRamo.mjs <cartella> <ramo>');
  process.exit(2);
}

const file = (await readdir(cartella, { recursive: true })).filter((nome) => /\.m?js$/.test(nome));
const testi = await Promise.all(file.map((nome) => readFile(join(cartella, nome), 'utf8')));
// Prima si contano tutti, comunque siano scritti: uno che non si sa leggere vale come sbagliato.
const quanti = testi.flatMap((testo) => testo.match(/\bramoDati["'`]?\s*:/g) ?? []).length;
const rami = testi.flatMap((testo) =>
  [...testo.matchAll(/\bramoDati["'`]?\s*:\s*(["'`])([^"'`]*)\1/g)].map((trovato) => trovato[2]),
);

if (!quanti || rami.length !== quanti || rami.some((ramo) => ramo !== atteso)) {
  const trovati = [...new Set(rami)].map((ramo) => `«${ramo}»`).join(', ') || 'nessuno leggibile';
  console.error(`Non si pubblica: il ramo dei dati deve essere «${atteso}», trovato: ${trovati}.`);
  process.exit(1);
}
console.log(`Il ramo dei dati è «${atteso}».`);
