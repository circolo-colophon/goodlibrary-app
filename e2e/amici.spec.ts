import type { Page } from '@playwright/test';
import { creaLettura, creaLibro, creaUtente } from '../src/dominio/crea';
import { scriviJson } from '../src/dominio/formato';
import { percorsoDi } from '../src/dominio/percorsi';
import { profiliDiPrima } from '../src/sync/dispositivoDiProva';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const FARO = 'verdi-il-faro-di-carta-aaaaaa';
const LIBRI: LibroFinto[] = [
  {
    id: FARO,
    titolo: 'Il faro di carta',
    autori: ['Anna Verdi'],
    creatoDa: 'bea',
    foto: ['#b3281e', '#f1e0b0'],
    diBea: {
      stato: 'letto',
      inizio: '2026-02-01',
      fine: '2026-03-10',
      voto: 4.5,
      recensione: 'Resiste al vento.',
    },
  },
  {
    id: 'moro-la-neve-bbbbbb',
    titolo: 'La neve',
    autori: ['Ada Moro'],
    creatoDa: 'anna',
    lettura: { stato: 'letto' },
    diBea: { stato: 'in-lettura', inizio: '2026-04-02' },
    di: {
      carlo: { stato: 'abbandonato', fine: '2025', recensione: 'Muore Ivo.', spoiler: true },
    },
  },
  { id: 'nowak-il-treno-cccccc', titolo: 'Il treno', creatoDa: 'anna' },
];
const AMICI = { bea: 'Bea', carlo: 'Carlo', dino: 'Dino' };

const attivita = (pagina: Page) => pagina.locator('.diario > li');
const pulsante = (pagina: Page, nome: string) =>
  pagina.getByRole('button', { name: nome, exact: true });

/** Le letture di chi usa l'app, come sono nell'archivio. */
const mie = (pagina: Page) =>
  pagina.evaluate(async () => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((fatto) => {
        richiesta.onsuccess = () => fatto(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const righe = await attendi(db.transaction('letture').objectStore('letture').getAll());
    db.close();
    return righe
      .filter((r) => !r.cancellato && r.dati.utente === 'anna')
      .map((r) => `${r.dati.libroId} ${r.dati.stato}`);
  });

test('chi è solo trova come invitare qualcuno', async ({ context, page, sito }) => {
  const finto = new GitHubFinto();
  await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'anna' }));
  await page.goto(`${sito.url}#/amici`);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Per ora ci sei solo tu']);
  await page.getByRole('link', { name: 'Invita una persona' }).click();
  await expect(page.getByRole('heading', { name: 'Prepara la chiave' })).toBeVisible();
});

test('senza account, o prima di scaricare la libreria, non sembra rotta', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [], { rotta: '#/amici', amici: {} });
  await expect(page.getByRole('heading', { name: 'Ancora nessun amico' })).toBeVisible();
  await expect(page.getByText('comparirà dopo il primo aggiornamento')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Invita una persona' })).toBeVisible();
});

test('senza account si spiega come cominciare', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici', collegato: false });
  await expect(page.getByRole('link', { name: 'usa il tuo invito' })).toBeVisible();
  await expect(attivita(page)).toHaveCount(0);
});

test('un amico che non ha ancora fatto nulla', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI.slice(2), { rotta: '#/amici' });
  await expect(page.locator('.amici li')).toHaveText(['BeaAncora nessun libro']);
  await expect(page.getByText('Ancora nulla: qui compare quando')).toBeVisible();
  await page.locator('.amici a').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('I libri di Bea');
  await expect(page.getByText('Ancora nessun libro')).toBeVisible();
});

test('gli amici e le loro ultime attività, con gli spoiler nascosti', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici', amici: AMICI });
  await expect(page.locator('.amici li')).toHaveText([
    'Bea2 libri, 1 in comune con te',
    'Carlo1 libro, 1 in comune con te',
    'DinoAncora nessun libro',
  ]);
  const voci = attivita(page);
  await expect(voci).toHaveCount(4);
  await expect(voci.nth(0)).toContainText(/Bea ha iniziatoLa neve.*2 aprile 2026/);
  await expect(voci.nth(0)).toContainText('Ce l’hai già');
  await expect(voci.nth(1)).toContainText(/Bea ha finito e recensitoIl faro di carta/);
  await expect(voci.nth(1)).toContainText(/4,5 su 5Resiste al vento\./);
  await expect(voci.nth(2)).toContainText('Bea ha iniziatoIl faro di carta');
  await expect(voci.nth(3)).toContainText('Carlo ha lasciato e recensitoLa neve');
  await expect(voci.nth(3)).toContainText('contiene spoiler');
  await expect(page.getByText('Muore Ivo')).toHaveCount(0);
});

test('«Anch’io» dalle attività, con annulla e da tastiera', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici', amici: AMICI });
  const voce = attivita(page).nth(1);
  const anchIo = voce.getByRole('button', { name: 'Anch’io: Il faro di carta' });
  await anchIo.press('Enter');
  await voce.getByRole('button', { name: 'Ce l’ho, da leggere' }).press('Enter');
  await expect(voce).toContainText('Aggiunto ai tuoi libri: da leggere.');
  await expect(voce.locator('.anch-io')).toBeFocused();
  // Nelle altre attività sullo stesso libro il pulsante non serve più.
  await expect(attivita(page).nth(2)).toContainText('Ce l’hai già');
  await expect.poll(() => mie(page)).toHaveLength(2);
  expect(await mie(page)).toContainEqual(expect.stringMatching(/^verdi-il-faro.* da-leggere$/));
  expect((await mie(page)).join()).not.toContain(FARO);
  await voce.getByRole('button', { name: 'Annulla' }).click();
  await expect(anchIo).toBeVisible();
  await expect.poll(() => mie(page)).toEqual(['moro-la-neve-bbbbbb letto']);
});

test('«Anch’io» dalla scheda del libro di un amico', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  await page.getByRole('button', { name: /^Anch’io/ }).click();
  await pulsante(page, 'Lo sto leggendo').click();
  await expect(page.getByText('Aggiunto ai tuoi libri: in lettura.')).toBeVisible();
  await page.getByRole('link', { name: 'Apri la tua scheda' }).click();
  await expect(page.locator('.mia-lettura')).toContainText(/In lettura, iniziato: /);
  await expect(page.locator('.pagina-libro .faccia img')).toBeVisible();
  // La recensione di Bea resta sua: nella mia scheda si legge sotto il suo nome.
  await expect(page.locator('.mia-lettura')).not.toContainText('Resiste al vento.');
  const bea = page.getByRole('region', { name: 'Bea', exact: true });
  await expect(bea).toContainText('Resiste al vento.');
  await bea.getByRole('link', { name: 'Bea' }).click();
  await expect(page).toHaveURL(new RegExp(`${FARO}$`));
  await page.getByRole('link', { name: 'Ce l’hai già' }).click();
  await expect(page.getByRole('heading', { name: 'La tua lettura' })).toBeVisible();
});

test('la scheda del libro di un amico si guarda soltanto', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  await expect(page.getByText('Dalla libreria di Bea')).toBeVisible();
  await expect(page.getByRole('region', { name: 'La lettura di Bea' })).toContainText(
    'voto 4,5 su 5',
  );
  await expect(page.getByRole('main').getByRole('button')).toHaveText(['Anch’io']);
  await expect(page.getByRole('main').getByRole('checkbox')).toHaveCount(0);
});

test('nella barra è accesa Amici sul libro di un amico, Libreria sul mio', async ({
  page,
  sito,
}) => {
  const MIO = 'moro-mio-dddddd';
  const libri = [...LIBRI, { id: MIO, titolo: 'Mio', autori: ['Ada Moro'], lettura: {} }];
  const accesa = page.getByRole('navigation', { name: 'Pagine' }).locator('[aria-current]');
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    // Aperta direttamente, poi passando da un libro all'altro e tornando indietro.
    await apriLibreria(page, sito, libri, { rotta: `#/libri/${FARO}` });
    await expect(accesa).toHaveText(['Amici']);
    await page.goto(`${sito.url}#/libri/${MIO}`);
    await expect(accesa).toHaveText(['Libreria']);
    await page.goBack();
    await expect(accesa).toHaveText(['Amici']);
    await page.goto(`${sito.url}#/diario`);
    await expect(accesa).toHaveText(['Diario']);
    await page.goto(`${sito.url}#/libri/libro-che-non-esiste-ffffff`);
    await expect(accesa).toHaveText(['Libreria']);
  }
});

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`la pagina di un amico, in ${aspetto}`, async ({ page, sito }) => {
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await apriLibreria(page, sito, LIBRI, { rotta: '#/amici', amici: AMICI });
    await page.locator('.amici a').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('I libri di Bea');
    await expect(page).toHaveTitle('Bea - GoodLibrary');
    await expect(page.getByText('2 libri, 1 in comune con te.')).toBeVisible();
    // Gli stati sono i suoi, e non si possono cambiare da qui.
    await expect(pulsante(page, 'L’ho finito')).toHaveCount(0);
    const voci = page.getByRole('navigation', { name: 'Pagine' }).locator('[aria-current]');
    await expect(voci).toHaveText('Amici');
    await pulsante(page, 'Letti').click();
    if (aspetto === 'vetrina') {
      await expect(page.locator('.griglia li')).toHaveCount(1);
      await page.locator('.griglia a').click();
    } else {
      await expect(page.locator('.dorso')).toHaveCount(1);
      await page.getByRole('link', { name: 'Apri la scheda' }).click();
    }
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Il faro di carta');
    await page.goBack();
    await expect(pulsante(page, 'Letti')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Torna agli amici' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Amici');
  });
}

test('«Chi ce l’ha?» da tastiera: un libro solo, con chi ce l’ha e in che edizione', async ({
  page,
  sito,
}) => {
  const faro = { titolo: 'Il faro di carta', autori: ['Anna Verdi'] };
  await apriLibreria(
    page,
    sito,
    [
      { ...faro, id: 'faro-aaaaaa', creatoDa: 'bea', editore: 'Molo', annoEdizione: 1994 },
      { ...faro, id: 'faro-bbbbbb', creatoDa: 'carlo', editore: 'Altri', annoEdizione: 2020 },
      { ...faro, id: 'faro-cccccc' },
      { id: 'sale-dddddd', titolo: 'L’età del sale', creatoDa: 'carlo', foto: ['#1d5c63'] },
    ],
    { rotta: '#/amici', amici: { bea: 'Bea', carlo: 'Carlo' } },
  );
  const cerca = page.getByRole('region', { name: 'Chi ce l’ha?' });
  const campo = cerca.getByRole('searchbox');
  await campo.focus();
  await page.keyboard.type('verdi faro');
  await expect(cerca.getByRole('status')).toHaveText('1 libro.');
  await expect(cerca.getByRole('list', { name: 'Chi ce l’ha' }).getByRole('listitem')).toHaveCount(
    2,
  );
  await expect(cerca).toContainText(/Un’altra edizione: (Altri, 2020|Molo, 1994)/);
  await campo.fill('leta slae');
  await expect(cerca.getByRole('status')).toContainText('Nessuno dei tuoi amici');
  await campo.fill('l’eta del sale');
  const chi = cerca.getByRole('link', { name: 'Carlo: L’età del sale' });
  await chi.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('L’età del sale');
  // Tornando indietro la ricerca è ancora lì.
  await page.goBack();
  await expect(chi).toBeVisible();
  await expect(campo).toHaveValue('l’eta del sale');
});

test('la ricerca nella libreria di un amico trova le sue etichette, non le recensioni', async ({
  page,
  sito,
}) => {
  await apriLibreria(
    page,
    sito,
    [
      {
        id: 'mare-aaaaaa',
        titolo: 'Mare',
        creatoDa: 'bea',
        generi: ['Saggio'],
        daCompletare: true,
        diBea: { etichette: ['Vacanze'], recensione: 'Noioso', voto: 2 },
      },
      { id: 'neve-bbbbbb', titolo: 'Neve', creatoDa: 'bea' },
    ],
    { rotta: '#/amici/bea' },
  );
  const tessere = page.locator('.tessera');
  await expect(tessere).toHaveCount(2);
  await page.getByRole('button', { name: 'Cerca nella libreria' }).click();
  await page.getByRole('searchbox').fill('vacanze');
  await expect(tessere).toHaveCount(1);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('searchbox').fill('noioso');
  await expect(tessere).toHaveCount(0);
  await page.getByRole('searchbox').fill('');
  await page.getByRole('button', { name: 'Filtri' }).click();
  // Che sia da completare riguarda solo Bea.
  await expect(page.getByRole('dialog').getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('dialog').getByLabel('Genere').selectOption('Saggio');
  await page.getByRole('button', { name: 'Mostra i libri' }).click();
  await expect(tessere).toHaveCount(1);
});

test('la pagina di chi non c’è', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici/zoe' });
  await expect(page.getByText('Questa persona non c’è')).toBeVisible();
});

test('nome e «Anch’io» arrivano all’amico, su GitHub', async ({ browser, context, page, sito }) => {
  const finto = new GitHubFinto();
  finto.scriviAMano(profiliDiPrima('anna', 'bruno'));
  await collegaRete(context, finto);
  const altro = await browser.newContext({ serviceWorkers: 'block' });
  await collegaRete(altro, finto);
  const bruno = await altro.newPage();
  await entra(bruno, sito, finto.invita({ login: 'bruno' }));
  await bruno.goto(`${sito.url}#/prova-sync`);
  await bruno.locator('summary').getByText('Aggiungi un libro').click();
  await bruno.locator('details[open] form').getByLabel('Titolo').fill('Il faro di carta');
  await bruno.locator('details[open] form').getByRole('button', { name: 'Salva' }).click();
  await bruno.goto(`${sito.url}#/amici`);
  await bruno.getByRole('link', { name: 'La tua pagina' }).click();
  await pulsante(bruno, 'Nome').click();
  const nome = bruno.getByLabel('Il tuo nome');
  await expect(nome).toHaveValue('bruno');
  await expect(pulsante(bruno, 'Salva il nome')).toBeDisabled();
  await nome.fill('  Bruno il Vecchio ');
  await pulsante(bruno, 'Salva il nome').click();
  await expect(bruno.getByText('per gli altri sei Bruno il Vecchio')).toBeVisible();
  await pulsante(bruno, 'Chiudi').click();
  await expect(bruno.getByRole('heading', { level: 1 })).toHaveText('I libri di Bruno il Vecchio');
  await bruno.goto(`${sito.url}#/impostazioni`);
  await pulsante(bruno, 'Aggiorna ora').click();
  await expect(bruno.getByText(/Modifiche da inviare/)).toHaveCount(0);
  await expect(indicatore(bruno)).toHaveText('Aggiornato');

  await entra(page, sito, finto.invita({ login: 'anna' }));
  await page.goto(`${sito.url}#/amici`);
  await expect(page.locator('.amici li')).toHaveText([
    'Bruno il Vecchio1 libro, 0 in comune con te',
  ]);
  await page.locator('.amici a').click();
  await page.locator('.griglia a').click();
  await page.getByRole('button', { name: /^Anch’io/ }).click();
  await pulsante(page, 'L’ho letto').click();
  await expect(page.getByText('Aggiunto ai tuoi libri: letto.')).toBeVisible();
  await page.goto(`${sito.url}#/impostazioni`);
  await pulsante(page, 'Aggiorna ora').click();
  await expect(page.getByText(/Modifiche da inviare/)).toHaveCount(0);
  await expect(indicatore(page)).toHaveText('Aggiornato');

  await pulsante(bruno, 'Aggiorna ora').click();
  await bruno.goto(`${sito.url}#/amici`);
  await expect(bruno.locator('.amici li')).toHaveText(['anna1 libro, 1 in comune con te']);
  await expect(attivita(bruno)).toContainText('anna ha finitoIl faro di carta');
  await altro.close();
});

test('tre persone: ognuna ha la sua libreria e vede quelle delle altre', async ({
  browser,
  sito,
}) => {
  test.setTimeout(60_000);
  const persone = { anna: 'Anna', bea: 'Bea', carlo: 'Carlo' };
  const TITOLI = {
    anna: ['Alba', 'Mare'],
    bea: ['Bosco', 'Mare', 'Neve'],
    carlo: ['Cenere'],
  };
  const finto = new GitHubFinto();
  const file: Record<string, string> = {};
  for (const [login, nome] of Object.entries(persone)) {
    const utente = creaUtente(login, nome);
    file[percorsoDi('utenti', utente)] = scriviJson('utenti', utente);
    for (const titolo of TITOLI[login as keyof typeof persone]) {
      const libro = creaLibro({ titolo, autori: ['Ada Moro'] }, login);
      const lettura = creaLettura({
        libroId: libro.id,
        utente: login,
        stato: 'letto',
        fine: '2026-05',
      });
      file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
      file[percorsoDi('letture', lettura)] = scriviJson('letture', lettura);
    }
  }
  finto.scriviAMano(file);

  const guarda = async (login: keyof typeof persone) => {
    const contesto = await browser.newContext({
      serviceWorkers: 'block',
      locale: 'it-IT',
      viewport: { width: 390, height: 3000 },
    });
    await collegaRete(contesto, finto);
    const pagina = await contesto.newPage();
    // Le Statistiche si aprono sull'anno in corso: dev'essere quello delle letture.
    await pagina.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
    await entra(pagina, sito, finto.invita({ login }));
    const titoli = async (rotta: string, dove: string, attesi: string[]) => {
      await pagina.goto(`${sito.url}${rotta}`);
      await expect(pagina.locator(dove)).toHaveCount(attesi.length);
      expect((await pagina.locator(dove).allTextContents()).sort()).toEqual(attesi);
    };
    await titoli('#/libri', '.griglia li strong', TITOLI[login]);
    await titoli('#/diario', '.diario li strong', TITOLI[login]);
    await pagina.goto(`${sito.url}#/statistiche`);
    await expect(pagina.locator('.numeri > div').first()).toContainText(
      String(TITOLI[login].length),
    );
    for (const altro of ['anna', 'bea', 'carlo'] as const) {
      if (altro === login) continue;
      await titoli(`#/amici/${altro}`, '.griglia li strong', TITOLI[altro]);
    }
    await contesto.close();
  };
  await Promise.all([guarda('anna'), guarda('bea'), guarda('carlo')]);
});
