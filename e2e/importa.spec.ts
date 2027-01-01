import type { BrowserContext, Page } from '@playwright/test';
import { creaLettura, creaLibro, creaUtente } from '../src/dominio/crea';
import { scriviJson } from '../src/dominio/formato';
import { type Campi, esportazione } from '../src/dominio/goodreadsFinto';
import { percorsoDi } from '../src/dominio/percorsi';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

// «Importa da Goodreads», con un'esportazione inventata.

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const pulsante = (pagina: Page, name: string | RegExp) =>
  pagina.getByRole('button', { name, exact: typeof name === 'string' });
const casella = (pagina: Page, titolo: string) =>
  pagina.getByRole('checkbox', { name: new RegExp(`^${titolo}`) });
const gruppo = (pagina: Page, name: string) => pagina.getByRole('region', { name });
const scegli = (pagina: Page, testo: string | Buffer, name = 'goodreads_library_export.csv') =>
  pagina
    .getByLabel('File di Goodreads')
    .setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(testo) });

const QUANDO = new Date('2026-12-28T10:00:00Z');
const mio = (titolo: string, campi: object = {}) =>
  creaLibro({ titolo, autori: ['Anna Verdi'], ...campi }, 'anna', QUANDO);
const MIEI = {
  faro: mio('Il faro di carta', { editore: 'Molo', annoEdizione: 1994 }),
  torre: mio('La torre di sale'),
  neve: mio('Neve'),
};
const LETTURE = [
  { libro: MIEI.faro, fine: '2025' },
  { libro: MIEI.neve, fine: '2024' },
].map(({ libro, fine }) =>
  creaLettura({ libroId: libro.id, utente: 'anna', stato: 'letto', fine, voto: 3 }, QUANDO),
);

const VERDI = { Author: 'Anna  Verdi' };
const FILE: Campi[] = [
  {
    Title: 'Vento: Storia di un molo (Onde, #1)',
    Author: 'Ada Moro',
    'My Rating': '4.75',
    'Date Read': '2025/03/02',
    'My Review': 'Bello.<br/><img src=x onerror="document.title=1">Da <b>rileggere</b>.',
    Bookshelves: 'mare',
    'Private Notes': 'non dirlo a nessuno',
  },
  { Title: 'Sabbia', Author: 'Ada Moro', 'Exclusive Shelf': 'currently-reading' },
  { Title: 'Pioggia', Author: 'Ada Moro', 'Exclusive Shelf': 'to-read', Bookshelves: 'to-read' },
  { Title: 'Brina', Author: 'Ada Moro', 'Exclusive Shelf': 'to-read', Bookshelves: 'to-read' },
  { Title: 'Nebbia', Author: 'Ada Moro', 'Exclusive Shelf': 'dnf' },
  { Title: 'Grandine', Author: 'Ada Moro', 'Exclusive Shelf': 'in-prestito' },
  { Title: 'La torre e altre storie', ...VERDI, 'My Rating': '5' },
  { Title: 'Il faro di notte', ...VERDI, 'Date Read': '2025/09/09' },
  { Title: 'Il faro di carta', ...VERDI, 'Year Published': '2015', 'Date Read': '2025/06/10' },
  { Title: 'Neve', ...VERDI, 'My Rating': '5', 'Date Read': '2025/01/05' },
];
const TESTO = `${esportazione(FILE)}77,Riga tronca,Ada\n`;

async function prepara(pagina: Page, contesto: BrowserContext, sito: Sito) {
  const finto = new GitHubFinto();
  finto.scriviAMano({
    'utenti/anna.json': scriviJson('utenti', creaUtente('anna', 'Anna')),
    ...Object.fromEntries(
      Object.values(MIEI).map((l) => [percorsoDi('libri', l), scriviJson('libri', l)]),
    ),
    ...Object.fromEntries(LETTURE.map((l) => [percorsoDi('letture', l), scriviJson('letture', l)])),
  });
  await collegaRete(contesto, finto);
  await entra(pagina, sito, finto.invita({ login: 'anna' }));
  return finto;
}

test('dall’anteprima alla libreria con un invio solo, e ritorno', async ({
  page,
  context,
  sito,
}) => {
  const finto = await prepara(page, context, sito);
  const [prima, commit] = [{ ...finto.file }, finto.cronologia.length];
  await page.getByRole('link', { name: 'Importa da Goodreads' }).click();
  // Nessun filtro sul tipo: su Android e iPhone un .csv potrebbe restare grigio.
  const [finestra] = await Promise.all([
    page.waitForEvent('filechooser'),
    pulsante(page, 'Scegli il file .csv').click(),
  ]);
  expect(await finestra.element().getAttribute('accept')).toBeNull();
  await finestra.setFiles({
    name: 'export.csv',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(TESTO),
  });
  await expect(
    page.getByText('10 libri nel file: 6 da aggiungere, 2 da guardare, 2 che hai già.'),
  ).toBeVisible();

  // Che cosa cambia nel passaggio. Il testo delle note private non compare da nessuna parte.
  await expect(page.getByText('1 voto scende a quella sotto: 4,75 diventa 4,5.')).toBeVisible();
  await expect(page.getByText('1 libro ha una nota che su Goodreads vedi solo tu')).toBeVisible();
  await expect(page.getByText('e la salto: la 12 («Riga tronca»).')).toBeVisible();
  expect(await page.content()).not.toContain('non dirlo a nessuno');

  // Da aggiungere: divisi per dove vanno; uno scaffale sconosciuto si chiede una volta.
  const nuovi = gruppo(page, 'Da aggiungere (6)');
  for (const nome of ['Letti: 1 libro', 'In lettura: 1 libro', 'Abbandonati: 1 libro']) {
    await expect(nuovi.getByText(nome, { exact: true })).toBeVisible();
  }
  await expect(nuovi.getByText('Senza un posto: 1 libro')).toBeVisible();
  await expect(casella(page, 'Vento: Storia di un molo')).toBeChecked();
  await expect(nuovi.getByText('4,5 su 5 · finito: 2 marzo 2025 · recensione')).toBeVisible();
  await expect(page.getByText('Restano fuori: 2 da guardare e 1 senza un posto.')).toBeVisible();
  await expect(pulsante(page, 'Aggiungi 5 libri')).toBeEnabled();
  await page.getByLabel('Scaffale «in-prestito»: 1 libro').selectOption('Da leggere');
  await expect(nuovi.getByText('Da leggere: 1 libro')).toBeVisible();
  await casella(page, 'Brina').uncheck();
  await expect(nuovi.getByText('Lista dei desideri: 1 di 2 libri')).toBeVisible();
  await expect(pulsante(page, 'Aggiungi 5 libri')).toBeEnabled();

  // Da guardare: nulla è già scelto.
  const torre = page.getByRole('group', { name: 'La torre e altre storie' });
  const notte = page.getByRole('group', { name: 'Il faro di notte' });
  for (const uno of [torre, notte]) {
    for (const radio of await uno.getByRole('radio').all()) await expect(radio).not.toBeChecked();
  }
  await expect(torre.getByRole('listitem')).toContainText('La torre di sale');
  await torre.getByRole('radio', { name: 'È lo stesso' }).check();
  await notte.getByRole('radio', { name: 'Aggiungilo' }).check();
  await expect(page.getByText(/^Restano fuori/)).toHaveCount(0);

  // Ce li hai già: chiusi, e un'altra edizione si può aggiungere.
  const presenti = gruppo(page, 'Ce li hai già (2)');
  await expect(presenti.getByRole('listitem')).toHaveCount(0);
  await presenti.getByText('Mostra i 2 libri').click();
  await expect(presenti.getByText('La tua: Molo, 1994')).toBeVisible();
  await expect(casella(page, 'Il faro di carta')).not.toBeChecked();

  // Le date: spente all'inizio, e gli anni diversi si mostrano soltanto.
  const date = gruppo(page, 'Date');
  await expect(date.getByText('2025 → 10 giugno 2025')).toBeVisible();
  await expect(date.getByText('Qui: 2024. Su Goodreads: 5 gennaio 2025.')).toBeVisible();
  await expect(casella(page, 'Completa le date')).not.toBeChecked();
  await casella(page, 'Completa le date').check();

  expect(finto.file, 'finché non confermo non parte nulla').toEqual(prima);
  await pulsante(page, 'Aggiungi 6 libri e completa 1 data').click();
  const riuscita = page.getByText(
    'Importazione riuscita: 6 libri da Goodreads e 1 data più precisa.',
  );
  await expect(riuscita).toBeVisible();
  await expect.poll(() => finto.cronologia.length - commit, { timeout: 15_000 }).toBe(1);
  await expect(indicatore(page)).toHaveText('Aggiornato');

  const nate = Object.entries(finto.file)
    .filter(([nome]) => !(nome in prima))
    .map(([, testo]) => JSON.parse(testo ?? 'null'));
  const libri = nate.filter((uno) => uno.titolo);
  const letturaDi = (titolo: string) => {
    const id = libri.find((libro) => libro.titolo === titolo)?.id;
    return nate.find((uno) => uno.libroId === id);
  };
  expect(libri.map(({ titolo, daCompletare }) => [titolo, daCompletare]).sort()).toEqual([
    ['Grandine', true],
    ['Il faro di notte', true],
    ['Nebbia', true],
    ['Pioggia', false],
    ['Sabbia', true],
    ['Vento', true],
  ]);
  expect(libri.find(({ titolo }) => titolo === 'Vento')).toMatchObject({
    sottotitolo: 'Storia di un molo',
    altro: 'Serie: Onde, #1',
  });
  expect(letturaDi('Vento')).toMatchObject({
    stato: 'letto',
    fine: '2025-03-02',
    voto: 4.5,
    recensione: 'Bello.\nDa rileggere.',
    etichette: ['mare'],
  });
  expect(letturaDi('Pioggia')).toMatchObject({ desiderato: true, etichette: [] });
  // Di ciò che c'era cambia solo una data.
  const cambiati = Object.keys(prima).filter((nome) => finto.file[nome] !== prima[nome]);
  const [diFaro] = LETTURE;
  if (!diFaro) throw new Error('lettura');
  expect(cambiati).toEqual([percorsoDi('letture', diFaro)]);
  expect(JSON.parse(finto.file[cambiati[0] ?? ''] ?? '')).toMatchObject({
    fine: '2025-06-10',
    voto: 3,
  });

  // Lo stesso file, la seconda volta, non ha più nulla da dare.
  await scegli(page, TESTO);
  await expect(page.getByText(/ 1 da aggiungere, 1 da guardare, 8 che hai già/)).toBeVisible();
  await expect(casella(page, 'Brina')).toBeVisible();

  // Si annulla anche da Impostazioni. Ciò che ho toccato nel frattempo resta.
  await page.goto(`${sito.url}#/libri/${libri.find(({ titolo }) => titolo === 'Sabbia')?.id}`);
  await page.getByRole('button', { name: 'Modifica i dati' }).click();
  await page.getByLabel('Editore').fill('Edizioni del Molo');
  await page.getByRole('button', { name: 'Salva le modifiche' }).click();
  await expect(page.getByText('Edizioni del Molo').first()).toBeVisible();
  await page.evaluate(() => {
    location.hash = '#/impostazioni';
  });
  await pulsante(page, 'Annulla l’importazione').click();
  await expect(
    page.getByText('Annullato: 5 libri tolti e 1 data tornata com’era prima. Resta 1 libro'),
  ).toBeVisible();
  await expect(pulsante(page, 'Annulla l’importazione')).toHaveCount(0);
  await expect
    .poll(() => Object.keys(finto.file).length, { timeout: 15_000 })
    .toBe(Object.keys(prima).length + 2);
  for (const nome of Object.keys(prima)) expect(finto.file[nome], nome).toBe(prima[nome]);
});

test('un file sbagliato si rifiuta con una frase chiara, e poi se ne sceglie uno giusto', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [], { rotta: '#/importa' });
  const casi: [string | Buffer, string][] = [
    ['ciao', 'non è il file di Goodreads'],
    [Buffer.from([0x50, 0x4b, 3, 4, 0, 255, 254, 0]), 'non è il file di Goodreads'],
    ['', 'non è il file di Goodreads'],
    [esportazione([]), 'non c’è nessun libro'],
    [Buffer.alloc(10_000_001, 'a'), 'troppo grande'],
  ];
  for (const [testo, motivo] of casi) {
    await scegli(page, testo);
    await expect(page.getByRole('alert')).toContainText(motivo);
    await expect(page.getByRole('alert')).toContainText('Non è cambiato nulla.');
    await expect(page.getByRole('checkbox')).toHaveCount(0);
  }
  await scegli(page, esportazione([{ Title: 'Vento' }]));
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(pulsante(page, 'Aggiungi 1 libro')).toBeEnabled();
});

test('due importazioni di fila si annullano una alla volta, dall’ultima', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [], { rotta: '#/importa' });
  const prima = { Title: 'Vento', Author: 'Ada Moro' };
  await scegli(page, esportazione([prima]));
  await pulsante(page, 'Aggiungi 1 libro').click();
  await expect(page.getByText('Importazione riuscita: 1 libro da Goodreads.')).toBeVisible();
  await scegli(page, esportazione([prima, { Title: 'Neve' }, { Title: 'Brina' }]));
  await pulsante(page, 'Aggiungi 2 libri').click();
  await expect(page.getByText('Importazione riuscita: 2 libri da Goodreads.')).toBeVisible();
  await pulsante(page, 'Annulla l’importazione').click();
  await expect(page.getByText('Annullato: 2 libri tolti.')).toBeVisible();
  await expect(page.getByText('Importazione di prima: 1 libro da Goodreads.')).toBeVisible();
  await pulsante(page, 'Annulla l’importazione').click();
  await expect(page.getByText('Annullato: 1 libro tolto.')).toBeVisible();
  await expect(pulsante(page, 'Annulla l’importazione')).toHaveCount(0);
});

test('chi non è ancora entrato viene mandato prima lì', async ({ page, sito }) => {
  await apriLibreria(page, sito, [], { rotta: '#/importa', collegato: false });
  await expect(page.getByText('Per importare i tuoi libri, prima entra')).toBeVisible();
  await expect(pulsante(page, 'Scegli il file .csv')).toHaveCount(0);
});

const GIA: LibroFinto[] = [
  { ...MIEI.torre, lettura: { stato: 'letto' } },
  { ...MIEI.faro, lettura: { stato: 'letto', fine: '2025' } },
  { ...MIEI.neve, lettura: { stato: 'letto', fine: '2024' } },
];

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`${aspetto}: a 360 px, solo con la tastiera`, async ({ page, sito }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await apriLibreria(page, sito, GIA, { rotta: '#/importa' });
    const lungo = `Precipitevolissimevolmente${'issimevolmente'.repeat(6)}`;
    await scegli(page, esportazione([...FILE, { Title: lungo, Author: 'Ada Moro' }]));
    await page.getByText('Mostra i 2 libri').press('Enter');
    await expect(casella(page, 'Il faro di carta')).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      'niente esce di lato',
    ).toBeLessThanOrEqual(360);

    // I titoli fanno da indice per chi ascolta la pagina.
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      'Dove li metto?',
      'Da aggiungere (7)',
      'Da guardare (2)',
      'Date',
      'Ce li hai già (2)',
    ]);
    await expect(page.getByRole('status').filter({ hasText: 'nel file' })).toHaveCount(1);
    const bassi = await page.evaluate(() =>
      [...document.querySelectorAll('main :is(button, select, summary, .opzione)')]
        .filter((n) => n.checkVisibility() && n.getBoundingClientRect().height < 43.9)
        .map((n) => n.textContent),
    );
    expect(bassi).toEqual([]);

    await casella(page, 'Brina').press('Space');
    await expect(casella(page, 'Brina')).not.toBeChecked();
    await page.getByRole('combobox').selectOption('Letto');
    const torre = page.getByRole('group', { name: 'La torre e altre storie' });
    await torre.getByRole('radio', { name: 'È lo stesso' }).press('Space');
    await torre.getByRole('radio', { name: 'È lo stesso' }).press('ArrowDown');
    await expect(torre.getByRole('radio', { name: 'Aggiungilo' })).toBeChecked();
    // Chi arriva in fondo con il tasto Tab non deve trovare il pulsante coperto, né coprire.
    await torre.getByRole('radio', { name: 'Aggiungilo' }).focus();
    // Non 1: scorrendo, a WebKit può restare fuori una frazione di pixel.
    await expect(torre.getByRole('radio', { name: 'Aggiungilo' })).toBeInViewport({ ratio: 0.99 });
    await pulsante(page, 'Aggiungi 7 libri').press('Enter');

    // Il fuoco va all'esito: da lì il primo passo è la Libreria, poi «Annulla».
    const esito = page.getByRole('status').filter({ hasText: 'Importazione riuscita' });
    await expect(esito).toBeFocused();
    await expect(esito).toContainText('7 libri da Goodreads');
    await pulsante(page, 'Annulla l’importazione').press('Enter');
    const annullato = page.getByRole('status').filter({ hasText: 'Annullato: 7 libri tolti.' });
    await expect(annullato).toBeFocused();
  });
}

const PAROLE = ['faro', 'mare', 'vento', 'neve', 'carta', 'sale', 'torre', 'molo', 'lume', 'bosco'];
const NOMI = ['Anna', 'Ada', 'Nives', 'Bice', 'Lia', 'Carlo', 'Ugo', 'Ivo', 'Tea', 'Elio', 'Pia'];
const COGNOMI = ['Verdi', 'Moro', 'Cadorin', 'Nardi', 'Pardi', 'Zorzi', 'Bassi', 'Conti', 'Ferri'];
const sillabe = (i: number) =>
  [i % 17, (i * 7 + 3) % 19, (i * 13 + 5) % 23]
    .map((n) => 'bcdfglmnprstvz'[n % 14] + 'aeiou'.charAt(n % 5))
    .join('');
const titoloFinto = (i: number) => `Il ${PAROLE[i % 10]} di ${sillabe(i)}${sillabe(i * 31 + 7)}`;
const autoreFinto = (i: number) => `${NOMI[i % 11]} ${COGNOMI[(i * 5) % 9]} ${sillabe(i * 3)}`;

test('duemila libri su un telefono lento', async ({ page, sito, browserName }) => {
  test.slow();
  const libri: LibroFinto[] = Array.from({ length: 1000 }, (_, i) => ({
    ...creaLibro({ titolo: titoloFinto(i), autori: [autoreFinto(i)] }, 'anna', QUANDO),
    lettura: { stato: 'letto' as const },
  }));
  await apriLibreria(page, sito, libri, { rotta: '#/importa' });
  await expect(pulsante(page, 'Scegli il file .csv')).toBeVisible();
  const file = esportazione(
    Array.from({ length: 2000 }, (_, i) => ({
      Title: titoloFinto(i),
      Author: autoreFinto(i),
      'My Review': 'Una recensione inventata. '.repeat(20),
      'Exclusive Shelf': i % 3 ? 'read' : 'to-read',
    })),
  );
  if (browserName === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  }
  // Il blocco più lungo tra un fotogramma e l'altro: quanto può aspettare un tocco.
  await page.evaluate(() => {
    const conto = window as unknown as { peggiore: number };
    conto.peggiore = 0;
    let prima = performance.now();
    const giro = () => {
      const ora = performance.now();
      conto.peggiore = Math.max(conto.peggiore, ora - prima);
      prima = ora;
      setTimeout(giro);
    };
    giro();
  });
  const misura = async (nome: string, lavoro: () => Promise<void>) => {
    const inizio = Date.now();
    await lavoro();
    const blocco = await page.evaluate(() => {
      const conto = window as unknown as { peggiore: number };
      const peggiore = conto.peggiore;
      conto.peggiore = 0;
      return peggiore;
    });
    test.info().annotations.push({
      type: nome,
      description: `${Date.now() - inizio} ms, blocco ${Math.round(blocco)}`,
    });
    return blocco;
  };
  // Di solito 0,2 secondi: molto di più vorrebbe dire che il confronto è tornato tutto d'un pezzo.
  const blocco = await misura('anteprima', async () => {
    await scegli(page, file);
    await expect(page.getByText(/^2000 libri nel file: 1000 da aggiungere/)).toBeVisible({
      timeout: 60_000,
    });
  });
  expect(blocco).toBeLessThan(1500);
  await misura('apre un gruppo', async () => {
    await page.getByText(/^Letti: \d+ libri/).click();
    await expect(page.getByRole('checkbox').first()).toBeVisible();
  });
  await misura('toglie un libro', async () => {
    await page.getByRole('checkbox').first().uncheck();
    await expect(pulsante(page, 'Aggiungi 999 libri')).toBeEnabled();
  });
  await misura('aggiunge', async () => {
    await pulsante(page, 'Aggiungi 999 libri').click();
    await expect(page.getByText('Importazione riuscita: 999 libri')).toBeVisible({
      timeout: 60_000,
    });
  });
  await misura('annulla', async () => {
    await pulsante(page, 'Annulla l’importazione').click();
    await expect(page.getByText('Annullato: 999 libri tolti.')).toBeVisible({ timeout: 60_000 });
  });
});
