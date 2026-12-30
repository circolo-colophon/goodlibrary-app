import type { Browser, Page } from '@playwright/test';
import { creaLettura, creaLibro, creaUtente } from '../src/dominio/crea';
import { scriviJson } from '../src/dominio/formato';
import { percorsoCopertina, percorsoDi } from '../src/dominio/percorsi';
import type { Amicizie, Libro } from '../src/dominio/schemi';
import { GitHubFinto } from '../src/sync/githubFinto';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

// Chi cancella la propria libreria non deve toccare un solo byte di ciò che è degli altri.

test.use({ serviceWorkers: 'block' });

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });

const PERSONE = ['anna', 'bea', 'carla', 'dario'] as const;
type Persona = (typeof PERSONE)[number];
const TITOLI: Record<Persona, [string, string]> = {
  anna: ['Il faro di carta', 'Mare interno'],
  bea: ['Bosco basso', 'Neve sottile'],
  carla: ['Cenere', 'Sale grosso'],
  dario: ['Nebbia', 'Ponte lungo'],
};
const si = { detto: 'si', volta: 1, chiuse: 0 } as const;
/** Anna e Bea sono amiche, Dario è stato rifiutato; Carla gestisce, e non serve che lo dica. */
const AMICIZIE: Record<Persona, Amicizie> = {
  anna: { diPrima: false, verso: { bea: si, dario: { detto: 'rifiuto', volta: 0, chiuse: 1 } } },
  bea: { diPrima: false, verso: { anna: si, dario: si } },
  carla: { diPrima: false, verso: { bea: si } },
  dario: { diPrima: false, verso: { anna: si, bea: si } },
};

/** Per ognuno un profilo e due libri, con copertina, lettura e recensione. */
function repository() {
  const file: Record<string, string | Uint8Array> = {
    'schema.json': '{\n  "versione": 1\n}\n',
    'circolo.json': JSON.stringify({
      versione: 1,
      servizio: 'circolo-bot',
      impronta: '0'.repeat(16),
      gestisce: 'carla',
    }),
  };
  const libri = {} as Record<Persona, [Libro, Libro]>;
  let n = 0;
  for (const chi of PERSONE) {
    libri[chi] = TITOLI[chi].map((titolo) =>
      creaLibro({ titolo, autori: ['Ada Moro'], copertina: true }, chi),
    ) as [Libro, Libro];
    const profilo = creaUtente(chi, `${chi} dei libri`, [libri[chi][0].id], AMICIZIE[chi]);
    file[percorsoDi('utenti', profilo)] = scriviJson('utenti', profilo);
    for (const libro of libri[chi]) {
      const lettura = creaLettura({
        libroId: libro.id,
        utente: chi,
        stato: 'letto',
        voto: 4,
        recensione: `Che cosa ne pensa ${chi}.`,
      });
      file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
      file[percorsoDi('letture', lettura)] = scriviJson('letture', lettura);
      const jpeg = [0xff, 0xd8, 0xff, 0xda, 0, 2, ++n, 0xff, 0xd9];
      file[percorsoCopertina(libro.id)] = new Uint8Array(jpeg);
    }
  }
  return { file, libri };
}

/** Ogni file del ramo, byte per byte: come testo, due immagini diverse potrebbero sembrare uguali. */
const fotografia = (finto: GitHubFinto): Record<string, string> =>
  Object.fromEntries(
    Object.keys(finto.file).map((percorso) => [
      percorso,
      Buffer.from(finto.byte(percorso) ?? []).toString('hex'),
    ]),
  );

/** Di chi è un file; `null` per quelli comuni. Una copertina è di chi ha il libro. */
function diChi(percorso: string, file: Record<string, string>): string | null {
  const [cartella, nome = ''] = percorso.split('/');
  if (cartella === 'letture') return nome;
  if (cartella === 'utenti') return nome.replace('.json', '');
  if (cartella !== 'libri' && cartella !== 'copertine') return null;
  const id = nome.replace(/\.(json|jpg)$/, '');
  return (JSON.parse(file[`libri/${id}.json`] ?? '{}') as Libro).creatoDa ?? null;
}

async function dispositivo(browser: Browser, finto: GitHubFinto, sito: Sito, login: Persona) {
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  await collegaRete(contesto, finto);
  const pagina = await contesto.newPage();
  await entra(pagina, sito, finto.invita({ login }));
  return pagina;
}

async function aggiorna(pagina: Page, sito: Sito) {
  await pagina.goto(`${sito.url}#/impostazioni`);
  await pulsante(pagina, 'Aggiorna ora').click();
  await expect(pagina.getByText(/Modifiche da inviare/)).toHaveCount(0);
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
}

async function anchIo(pagina: Page, sito: Sito, libro: Libro) {
  await pagina.goto(`${sito.url}#/libri/${libro.id}`);
  await pagina.getByRole('button', { name: /^Anch’io/ }).click();
  await pulsante(pagina, 'L’ho letto').click();
  await expect(pagina.getByText('Aggiunto ai tuoi libri: letto.')).toBeVisible();
  await aggiorna(pagina, sito);
}

test('cancellando la propria libreria, i file di tutti gli altri restano identici', async ({
  browser,
  sito,
}) => {
  test.setTimeout(90_000);
  const finto = new GitHubFinto();
  const { file, libri } = repository();
  finto.scriviAMano(file);

  const anna = await dispositivo(browser, finto, sito, 'anna');
  const bea = await dispositivo(browser, finto, sito, 'bea');
  const carla = await dispositivo(browser, finto, sito, 'carla');
  const dario = await dispositivo(browser, finto, sito, 'dario');
  // Copie nei due versi: quelle di Bea e Carla da Anna restano, quella di Anna da Bea sparisce.
  await anchIo(bea, sito, libri.anna[0]);
  await anchIo(carla, sito, libri.anna[1]);
  await aggiorna(anna, sito);
  await anchIo(anna, sito, libri.bea[0]);
  for (const pagina of [bea, carla, dario, anna]) await aggiorna(pagina, sito);

  const testi = { ...finto.file };
  const prima = fotografia(finto);
  const percorsi = Object.keys(prima);
  const suoi = percorsi.filter((percorso) => diChi(percorso, testi) === 'anna');
  const altrui = percorsi.filter((percorso) => !suoi.includes(percorso));
  // Il confronto vale solo se c'è davvero tutto: 3 libri di Anna, 2 di ognuno e 2 copie.
  const conta = (quali: string[], cartella: string) =>
    quali.filter((percorso) => percorso.startsWith(`${cartella}/`)).length;
  const CARTELLE = ['libri', 'copertine', 'letture', 'utenti'];
  expect(CARTELLE.map((cartella) => conta(suoi, cartella))).toEqual([3, 3, 3, 1]);
  expect(CARTELLE.map((cartella) => conta(altrui, cartella))).toEqual([8, 8, 8, 3]);
  const copie = altrui.filter((percorso) => {
    const origine = percorso.startsWith('libri/') && JSON.parse(testi[percorso] ?? '').copiaDi;
    return libri.anna.some(({ id }) => id === origine);
  });
  expect(copie).toHaveLength(2);
  for (const copia of copie) {
    const immagine = copia.replace('libri/', 'copertine/').replace('.json', '.jpg');
    expect(prima[immagine]).toBeTruthy();
  }

  const [commit, scritture] = [finto.cronologia.length, finto.scritture.length];
  await anna.getByRole('button', { name: 'Cancella la mia libreria' }).click();
  const finestra = anna.getByRole('dialog');
  await finestra.getByLabel('Per confermare scrivi CANCELLA').fill('CANCELLA');
  await finestra.getByRole('button', { name: 'Cancella 3 libri' }).click();
  await expect(finestra).toBeHidden();
  // Aprendo la finestra parte un aggiornamento: se è ancora in corso, l'invio aspetta 15 secondi.
  await expect.poll(() => finto.cronologia.length, { timeout: 40_000 }).toBe(commit + 1);
  await expect(indicatore(anna)).toHaveText('Aggiornato');

  // Nel commit ci sono tutti i file di Anna, e nessun altro.
  const nelCommit = finto.scritture.slice(0, finto.scritture.length - scritture);
  expect(nelCommit.map(({ percorso }) => percorso).sort()).toEqual([...suoi].sort());
  expect(new Set(nelCommit.map(({ autore }) => autore))).toEqual(new Set(['anna']));

  const controlla = () => {
    const dopo = fotografia(finto);
    // Dei suoi resta solo il profilo; quelli degli altri ci sono tutti, con gli stessi byte.
    expect(Object.keys(dopo).sort()).toEqual([...altrui, 'utenti/anna.json'].sort());
    for (const percorso of altrui) expect(dopo[percorso], percorso).toBe(prima[percorso]);
  };
  controlla();
  const profilo = (testo = '') => JSON.parse(testo) as Record<string, unknown>;
  const { svuotata, ...resto } = profilo(finto.file['utenti/anna.json']);
  const { svuotata: _, ...comera } = profilo(testi['utenti/anna.json']);
  expect(svuotata).toHaveLength(1);
  // Nome e amicizie di Anna sono quelli di prima.
  expect(resto).toEqual({ ...comera, copie: [] });

  // Nemmeno i dispositivi degli altri, ricevendo la cancellazione, scrivono qualcosa.
  for (const pagina of [bea, carla, dario, anna]) await aggiorna(pagina, sito);
  expect(finto.cronologia.length).toBe(commit + 1);
  controlla();

  // Anna vede ancora i libri di Bea, e Bea ha ancora la sua copia.
  await anna.goto(`${sito.url}#/libri/${libri.bea[0].id}`);
  await expect(anna.getByRole('heading', { name: libri.bea[0].titolo })).toBeVisible();
  const [diBea = ''] = copie.filter((percorso) => diChi(percorso, testi) === 'bea');
  await bea.goto(`${sito.url}#/${diBea.replace('.json', '')}`);
  await expect(bea.getByRole('heading', { name: libri.anna[0].titolo })).toBeVisible();
});
