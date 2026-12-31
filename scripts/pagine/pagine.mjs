// Cerca in SBN il numero di pagine dei libri che non ce l'hanno, e prepara il file da caricare
// nell'app: Impostazioni → «Carica i numeri di pagina».
//
//   npm run pagine                 parte dall'ultima copia; prima, se serve: npm run copia
//   npm run pagine -- --riprova    richiede anche gli ISBN che SBN non conosceva
//
// Legge la copia e basta: nella repository dei dati non scrive mai. Tutto ciò che produce sta in
// samples/pagine/, esclusa da git, perché contiene titoli. Sullo schermo stampa solo numeri.
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { provaCopia } from '../copia/copia.mjs';
import { isbn10, isbn13, proponi } from './regole.mjs';
import { Sbn } from './sbn.mjs';

const USCITA = fileURLToPath(new URL('../../samples/pagine/', import.meta.url));
/** Già trovati, per ISBN: non si richiedono più. */
const TROVATI = 'sbn.json';
/** Letti da me sul libro vero, per id. Valgono più di SBN. */
const VERIFICATI = 'verificati.json';
export const DA_CARICARE = 'da-caricare.json';
const SENZA_NUMERO = 'senza-numero.md';
/** Come `GIORNI_VALIDO` in `src/dominio/numeriPagina.ts`: oltre, l'app non accetta il file. */
const GIORNI_VALIDO = 30;

export class ErrorePagine extends Error {}

const leggiJson = async (percorso, seManca) =>
  existsSync(percorso) ? JSON.parse(await readFile(percorso, 'utf8')) : seManca;

/** Prima accanto e poi al suo posto: interrotto a metà non lascia un file rotto. */
async function scrivi(percorso, testo) {
  await writeFile(`${percorso}.nuovo`, testo, { mode: 0o600 });
  await rename(`${percorso}.nuovo`, percorso);
}
const scriviJson = (percorso, dati) => scrivi(percorso, `${JSON.stringify(dati, null, 1)}\n`);

/** Libri e nome di chi gestisce il circolo, dall'ultima copia. La cartella aperta si cancella subito. */
async function leggiCopia(cartella, adesso) {
  const copia = await provaCopia({ cartella, adesso });
  if (!copia) throw new ErrorePagine('Non c’è ancora nessuna copia: npm run copia');
  if (copia.sospetta)
    throw new ErrorePagine('L’ultima copia è da controllare: npm run copia:prova');
  if (copia.giorni > GIORNI_VALIDO) {
    throw new ErrorePagine(`L’ultima copia è di ${copia.giorni} giorni fa: prima npm run copia`);
  }
  const aperta = await mkdtemp(join(tmpdir(), 'goodlibrary-pagine-'));
  const git = (...argomenti) => {
    const { status } = spawnSync('git', argomenti, { stdio: 'ignore' });
    if (status !== 0) throw new ErrorePagine('Nella copia non trovo i libri o il circolo.');
  };
  try {
    git('clone', '--quiet', '--no-checkout', copia.percorso, aperta);
    git('-C', aperta, 'checkout', '--quiet', 'origin/main', '--', 'libri', 'circolo.json');
    const { gestisce } = await leggiJson(join(aperta, 'circolo.json'), {});
    if (!gestisce) throw new ErrorePagine('Nella copia non c’è scritto chi gestisce il circolo.');
    const libri = [];
    for (const nome of (await readdir(join(aperta, 'libri'))).sort()) {
      if (nome.endsWith('.json')) libri.push(await leggiJson(join(aperta, 'libri', nome)));
    }
    return { copia, io: gestisce, libri };
  } finally {
    await rm(aperta, { recursive: true, force: true });
  }
}

/** Cerca gli ISBN che mancano, uno alla volta. Ogni risposta si conserva subito. */
async function cerca(isbn, trovati, { sbn, conserva, racconta, adesso }) {
  let falliti = 0;
  for (const [i, uno] of isbn.entries()) {
    try {
      const schede = await sbn.cerca(uno);
      const dieci = schede.length ? null : isbn10(uno);
      trovati[uno] = {
        cercatoIl: adesso.toISOString(),
        schede: dieci ? await sbn.cerca(dieci) : schede,
      };
      await conserva();
      falliti = 0;
    } catch (errore) {
      racconta(`  un ISBN saltato: ${errore.message}`);
      if (++falliti === 3) {
        racconta('  Tre errori di fila: mi fermo qui.');
        break;
      }
    }
    if ((i + 1) % 10 === 0) racconta(`  ${i + 1} di ${isbn.length}`);
  }
  sbn.chiudi();
}

export async function preparaFile({
  cartella,
  uscita = USCITA,
  sbn = new Sbn(),
  riprova = false,
  adesso = new Date(),
  racconta = (riga) => console.log(riga),
} = {}) {
  const { copia, io, libri } = await leggiCopia(cartella, adesso);
  await mkdir(uscita, { recursive: true });
  const [trovati, verificati] = [
    await leggiJson(join(uscita, TROVATI), {}),
    await leggiJson(join(uscita, VERIFICATI), {}),
  ];

  const miei = libri.filter(({ creatoDa }) => creatoDa === io);
  const vuoti = miei.filter(({ pagine }) => !pagine);
  const voci = vuoti.map((libro) => ({ libro, isbn: isbn13(libro.isbn) }));
  const daCercare = voci.flatMap(({ libro, isbn }) => {
    const noto = isbn && trovati[isbn];
    const basta = noto && (noto.schede.length || !riprova);
    return !isbn || basta || verificati[libro.id] ? [] : [isbn];
  });
  const nuovi = [...new Set(daCercare)];
  racconta(`Copia di ${copia.giorni === 0 ? 'oggi' : `${copia.giorni} giorni fa`}.`);
  racconta(`I tuoi libri: ${miei.length}, di cui ${vuoti.length} senza numero di pagine.`);
  racconta(`Da cercare in SBN: ${nuovi.length}. Gli altri li so già.`);
  const conserva = () => scriviJson(join(uscita, TROVATI), trovati);
  await cerca(nuovi, trovati, { sbn, conserva, racconta, adesso });

  const pronti = [];
  const senza = [];
  let nonCercati = 0;
  for (const { libro, isbn } of voci) {
    const { id, titolo, modificatoIl = null } = libro;
    const letto = verificati[id] ?? null;
    if (!isbn && !letto) {
      const motivo = libro.isbn ? 'L’ISBN ha una cifra sbagliata.' : 'Non ha l’ISBN.';
      senza.push({ titolo, motivo });
    } else if (!letto && !trovati[isbn]) nonCercati++;
    else {
      const stampa = libro.annoStampa ?? libro.annoEdizione ?? null;
      const proposta = proponi({ titolo, stampa }, trovati[isbn]?.schede ?? [], letto);
      if (proposta.pagine) pronti.push({ id, titolo, modificatoIl, ...proposta });
      else senza.push({ titolo, motivo: proposta.nota });
    }
  }
  const file = join(uscita, DA_CARICARE);
  await scriviJson(file, {
    formato: 'goodlibrary-numeri-di-pagina',
    versione: 1,
    di: io,
    copiaDel: copia.quando.toISOString(),
    libri: pronti,
  });
  const righe = senza.map(({ titolo, motivo }) => `- ${titolo}: ${motivo}\n`).join('');
  await scrivi(join(uscita, SENZA_NUMERO), `# Da guardare sul libro\n\n${righe || 'Nessuno.\n'}`);
  const sicuri = pronti.filter(({ sicuro }) => sicuro).length;
  return { file, sicuri, dubbi: pronti.length - sicuri, senza: senza.length, nonCercati };
}

async function daTerminale(argomenti) {
  const riprova = argomenti.includes('--riprova');
  if (argomenti.length > (riprova ? 1 : 0)) {
    throw new ErrorePagine('Comando sconosciuto: si può usare solo --riprova.');
  }
  const esito = await preparaFile({ riprova });
  console.log(`File pronto: ${esito.file}`);
  console.log(`  sicuri                 ${esito.sicuri}`);
  console.log(`  dubbi                  ${esito.dubbi}`);
  console.log(`  da guardare sul libro  ${esito.senza}  (elenco in ${SENZA_NUMERO})`);
  if (esito.nonCercati) {
    console.log(`  non ancora cercati     ${esito.nonCercati}: rilancia il comando per continuare`);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  daTerminale(process.argv.slice(2)).catch((errore) => {
    console.error(errore instanceof Error ? errore.message : errore);
    process.exitCode = 1;
  });
}
