import type { Page } from '@playwright/test';
import { profiliDiPrima } from '../src/sync/dispositivoDiProva';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, idCopia, LIBRI, type LibroFinto } from './libreriaInventata';
import { motoreFinto } from './libroInventato';
import { fotoPagina, LETTE, quotaDi, RIGHE } from './paginaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

// Aggiungere, ritrovare e gestire le citazioni. Pagine, libri e persone sono inventati.

test.use({ viewport: { width: 360, height: 740 }, contextOptions: { reducedMotion: 'reduce' } });

const FARO = 'verdi-il-faro-di-carta-aaaaaa';
const NEVE = 'cadorin-quello-che-resta-bbbbbb';
const DI_FARO = `#/libri/${FARO}`;
const AGGIUNGI = `${DI_FARO}/citazione`;

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const collegamento = (pagina: Page, nome: string) =>
  pagina.getByRole('link', { name: nome, exact: true });
const campo = (pagina: Page) => pagina.getByLabel('Testo della citazione');
const casella = (pagina: Page) => pagina.getByLabel('Pagina (facoltativa)');
const pagina48 = (pagina: Page) => pagina.locator('.pagina-foto');
const righe = (pagina: Page) => pagina.locator('.riga-pagina');
const testi = (pagina: Page) => pagina.locator('.citazione-testo > p');
const vai = (pagina: Page, rotta: string) =>
  pagina.evaluate((r) => {
    window.location.hash = r;
  }, rotta);

/** Ciò che c'è in una tabella dell'archivio, senza le righe cancellate. */
const tabella = (pagina: Page, nome: string) =>
  pagina.evaluate(async (nome) => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((risolvi, rifiuta) => {
        richiesta.onsuccess = () => risolvi(richiesta.result);
        richiesta.onerror = () => rifiuta(richiesta.error);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const tutte = await attendi(db.transaction(nome).objectStore(nome).getAll());
    db.close();
    return tutte.filter((riga) => !riga.cancellato) as {
      id: string;
      dati: Record<string, unknown>;
      valore: unknown;
    }[];
  }, nome);

async function fotografa(pagina: Page, foto: Awaited<ReturnType<typeof fotoPagina>>) {
  const scelta = pagina.waitForEvent('filechooser');
  await pagina
    .getByRole('button', { name: /^(Fotografa la pagina|Scegli la foto|Rifai la foto)/ })
    .click();
  await (await scelta).setFiles(foto);
}

/** Un tocco sulla foto, all'altezza di una riga della pagina. */
async function toccaRiga(pagina: Page, riga: number) {
  const foto = pagina48(pagina);
  const box = await foto.boundingBox();
  if (!box) throw new Error('La foto non c’è.');
  await foto.click({ position: { x: box.width * 0.4, y: box.height * quotaDi(riga) } });
}

const PRIMA =
  'La lanterna girava piano, e a ogni giro la stanza di carta tornava bianca come la prima volta. ' +
  'Ada contò fino a sette, poi smise di contare e ascoltò il vento.';

test.describe('con il motore vero', () => {
  test('dalla foto alla scheda, e poi ancora senza rete', async ({ page, context, sito }) => {
    test.setTimeout(80_000);
    const esterne: string[] = [];
    context.on('request', (r) => {
      const url = r.url();
      if (!url.startsWith(sito.url) && !/^(blob|data):|api\.github\.com/.test(url)) {
        esterne.push(url);
      }
    });
    await apriLibreria(page, sito, LIBRI);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await collegamento(page, 'Aggiungi una citazione').click();
    await fotografa(page, await fotoPagina(page));
    // La foto si vede subito, e si sceglie mentre si legge.
    await expect(pagina48(page)).toBeVisible();
    await expect(page.getByRole('progressbar')).toBeVisible();
    await expect(page.getByText(/^Leggo la pagina/)).toBeVisible({ timeout: 30_000 });
    await toccaRiga(page, 0);
    await expect(page.getByText(/^Ora tocca l’ultima/)).toBeVisible();
    await toccaRiga(page, 2);
    await expect(campo(page)).toHaveValue(PRIMA, { timeout: 30_000 });
    await expect(casella(page)).toHaveValue('48');
    await expect(page.getByText('È quella letta nella foto: controllala.')).toBeVisible();
    await expect(page.locator('.righe-scelte img')).toBeVisible();
    // Nulla si salva prima di averlo visto.
    expect(await tabella(page, 'citazioni')).toEqual([]);
    await pulsante(page, 'Salva la citazione').click();
    await expect(page.getByText('Citazione salvata.')).toBeVisible();
    await expect(testi(page)).toHaveText([PRIMA]);
    // La foto non resta, e dei tempi si tiene solo il tempo.
    expect(await tabella(page, 'bozze')).toEqual([]);
    const tempi = (await tabella(page, 'meta')).find(({ id }) => id === 'tempi-citazioni');
    expect(JSON.stringify(tempi)).not.toMatch(/lanterna|faro|verdi/i);
    expect(tempi?.valore).toMatchObject([{ lettura: expect.any(Number) }]);

    await sito.spegni();
    await page.reload();
    await collegamento(page, 'Aggiungi una citazione').click();
    await fotografa(page, await fotoPagina(page, { gradi: 3 }));
    await expect(righe(page).first()).toBeAttached({ timeout: 40_000 });
    await toccaRiga(page, 13);
    await toccaRiga(page, 13);
    await expect(campo(page)).toHaveValue('gli risponde, con tutte le sue finestre insieme.');
    await pulsante(page, 'Salva la citazione').click();
    await expect(testi(page)).toHaveCount(2);
    expect(esterne).toEqual([]);

    await vai(page, '#/impostazioni');
    const attesa = page.getByText('Lettura di una pagina per una citazione');
    await expect(attesa).toBeAttached();
  });

  test('annullando, il motore si spegne davvero; poi si può riprendere', async ({ page, sito }) => {
    test.setTimeout(60_000);
    await apriLibreria(page, sito, LIBRI, { rotta: AGGIUNGI });
    await fotografa(page, await fotoPagina(page));
    await expect(page.getByText(/^Leggo la pagina/)).toBeVisible({ timeout: 30_000 });
    expect(page.workers().length).toBeGreaterThan(0);
    await toccaRiga(page, 1);
    await pulsante(page, 'Annulla la lettura').click();
    await expect(page.getByText('Lettura annullata. La foto è ancora qui.')).toBeVisible();
    // Chromium concede due secondi a un worker occupato, prima di toglierlo.
    await expect.poll(() => page.workers().length, { timeout: 3000 }).toBe(0);
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await pulsante(page, 'Leggi la foto').click();
    // Il tocco di prima vale ancora.
    await expect(righe(page).nth(1)).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });
  });
});

test.describe('con un motore finto', () => {
  test.use({ serviceWorkers: 'block' });
  const apri = (page: Page, sito: Sito, libri = LIBRI, rotta = AGGIUNGI) =>
    apriLibreria(page, sito, libri, { rotta });

  test('chiudendo l’app a metà si ritrova il testo, corretto com’era', async ({ page, sito }) => {
    await motoreFinto(page, { righe: LETTE });
    await apri(page, sito);
    await fotografa(page, await fotoPagina(page));
    await expect(righe(page)).toHaveCount(LETTE.length - 1);
    await toccaRiga(page, 12);
    await toccaRiga(page, 13);
    const letto =
      'Non è il mare che fa rumore, pensò Ada. È la casa che gli risponde, con tutte le sue finestre insieme.';
    await expect(campo(page)).toHaveValue(letto);
    // Una riga in meno, senza rifare la scelta.
    await pulsante(page, 'Fine: una riga prima').click();
    await expect(campo(page)).toHaveValue('Non è il mare che fa rumore, pensò Ada. È la casa che');
    await campo(page).fill('Non è il mare che fa rumore.');
    await casella(page).fill('quarantotto');
    await pulsante(page, 'Salva la citazione').click();
    await expect(page.getByRole('alert')).toContainText('La pagina si scrive in cifre');
    await casella(page).fill('49');
    await expect
      .poll(async () => JSON.stringify(await tabella(page, 'bozze')))
      .toContain('"pagina":"49"');

    await page.goto(`${sito.url}#/libri`);
    await page.reload();
    await collegamento(page, 'Riprendi la citazione').click();
    await expect(campo(page)).toHaveValue('Non è il mare che fa rumore.');
    await expect(casella(page)).toHaveValue('49');
    await expect(page.locator('.righe-scelte img')).toBeVisible();

    // Da un altro libro si sceglie che cosa farne.
    await vai(page, `#/libri/${NEVE}/citazione`);
    await expect(page.getByText('Hai lasciato a metà una citazione da')).toBeVisible();
    await collegamento(page, 'Riprendi quella').click();
    await pulsante(page, 'Salva la citazione').click();
    await expect(testi(page)).toHaveText(['Non è il mare che fa rumore.']);
    await expect(page.getByText('Pagina 49')).toBeVisible();
    await expect(collegamento(page, 'Aggiungi una citazione')).toBeVisible();
  });

  test('mentre legge si passa a scrivere a mano, e non si perde nulla', async ({ page, sito }) => {
    await motoreFinto(page, { righe: LETTE, ms: 1500 });
    await apri(page, sito);
    await fotografa(page, await fotoPagina(page));
    await expect(page.getByText(/^Leggo la pagina/)).toBeVisible();
    await toccaRiga(page, 0);
    await pulsante(page, 'Scrivi a mano').click();
    await expect(campo(page)).toBeFocused();
    await campo(page).fill('Scritta da me.');
    await expect.poll(() => page.evaluate(() => window.ocrFinto.letture)).toBe(1);
    await pulsante(page, 'Torna alla foto').click();
    await expect(righe(page).nth(0)).toHaveAttribute('aria-pressed', 'true');
    await toccaRiga(page, 2);
    await expect(campo(page)).toHaveValue(PRIMA);
    await pulsante(page, 'Scrivi a mano').click();
    await expect(campo(page)).toHaveValue('Scritta da me.');
    await pulsante(page, 'Salva la citazione').click();
    await expect(testi(page)).toHaveText(['Scritta da me.']);
  });

  test('una pagina che non si legge lo dice, e non mostra un testo sbagliato', async ({
    page,
    sito,
  }) => {
    await motoreFinto(page, { illeggibile: true });
    await apri(page, sito);
    await fotografa(page, await fotoPagina(page));
    await expect(page.getByRole('heading', { name: 'La pagina non si legge' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Puoi rifare la foto');
    await expect(page.getByText('Xqzw')).toHaveCount(0);
    // Una foto senza righe non arriva nemmeno al motore.
    const letture = await page.evaluate(() => window.ocrFinto.letture);
    await fotografa(page, await fotoPagina(page, { vuota: true }));
    await expect(page.getByRole('alert')).toContainText('Puoi rifare la foto');
    expect(await page.evaluate(() => window.ocrFinto.letture)).toBe(letture);
    await pulsante(page, 'Scrivi a mano').click();
    await campo(page).fill('Funziona lo stesso.');
    await pulsante(page, 'Salva la citazione').click();
    await expect(testi(page)).toHaveText(['Funziona lo stesso.']);
  });

  test('dove la lettura è poco sicura si dice, e il testo resta com’è', async ({ page, sito }) => {
    const incerte = LETTE.map((riga, i) =>
      i === 2 ? { ...riga, testo: riga.testo.replace('bianca', 'b1anca'), confidenza: 0.9 } : riga,
    );
    await motoreFinto(page, { righe: incerte });
    await apri(page, sito);
    await fotografa(page, await fotoPagina(page));
    await expect(righe(page)).toHaveCount(LETTE.length - 1);
    await toccaRiga(page, 0);
    await toccaRiga(page, 2);
    await expect(campo(page)).toHaveValue(PRIMA.replace('bianca', 'b1anca'));
    await expect(page.getByText('Qui la lettura è poco sicura.')).toBeVisible();
    await page.locator('.dubbi button').first().click();
    await expect(campo(page)).toBeFocused();
    const scelto = await campo(page).evaluate((nodo: HTMLTextAreaElement) =>
      nodo.value.slice(nodo.selectionStart, nodo.selectionEnd),
    );
    expect(scelto).toContain('b1anca');
  });

  test('se la foto è poco leggibile si sceglie: rifarla, o continuare lo stesso', async ({
    page,
    sito,
  }) => {
    const male = LETTE.map((riga) => ({ ...riga, confidenza: 0.95 }));
    await motoreFinto(page, { righe: male });
    await apri(page, sito);
    await fotografa(page, await fotoPagina(page));
    await expect(righe(page)).toHaveCount(LETTE.length - 1);
    await righe(page).nth(0).press('Enter');
    await righe(page).nth(2).press('Enter');
    await expect(page.getByRole('alert')).toContainText('La foto è poco leggibile.');
    await expect(page.locator('.righe-scelte img')).toBeVisible();
    await expect(campo(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

    await pulsante(page, 'Continua lo stesso').press('Enter');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('form', { name: 'Testo da controllare' })).toBeFocused();
    await expect(campo(page)).toHaveValue(PRIMA);
    await expect(page.getByText(/^La foto è poco leggibile: possono esserci/)).toBeVisible();
    // Chi ha già corretto ha già scelto: riaprendo non glielo si chiede più.
    await campo(page).fill('La lanterna girava piano.');
    await expect
      .poll(async () => JSON.stringify(await tabella(page, 'bozze')))
      .toContain('La lanterna girava piano.');
    await page.reload();
    await expect(campo(page)).toHaveValue('La lanterna girava piano.');

    // Rifatta bene, non c'è più nulla da scegliere.
    await pulsante(page, 'Scegli altre righe').click();
    await pulsante(page, 'Sì, scegli altre righe').click();
    await righe(page).nth(0).press('Enter');
    await righe(page).nth(2).press('Enter');
    await expect(pulsante(page, 'Continua lo stesso')).toBeVisible();
    await page.evaluate((buone) => Object.assign(window.ocrFinto, { righe: buone }), LETTE);
    await fotografa(page, await fotoPagina(page));
    await expect(righe(page)).toHaveCount(LETTE.length - 1);
    await righe(page).nth(0).press('Enter');
    await righe(page).nth(2).press('Enter');
    await expect(campo(page)).toHaveValue(PRIMA);
    await expect(pulsante(page, 'Continua lo stesso')).toHaveCount(0);
  });

  for (const aspetto of ['vetrina', 'scaffale']) {
    test(`${aspetto}: da tastiera, e nulla esce dallo schermo`, async ({ page, sito }) => {
      const largo = () => page.evaluate(() => document.documentElement.scrollWidth);
      await motoreFinto(page, { righe: LETTE });
      await page.addInitScript((scelto) => localStorage.setItem('aspetto', scelto), aspetto);
      await apri(page, sito, LIBRI, '#/libri');
      expect(await largo()).toBe(360);
      await collegamento(page, 'Aggiungi una citazione').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nuova citazione');
      expect(await largo()).toBe(360);
      await fotografa(page, await fotoPagina(page));
      await expect(righe(page)).toHaveCount(LETTE.length - 1);
      expect(await largo()).toBe(360);
      // Si entra nella pagina una volta sola, poi si va con le frecce.
      await expect(page.locator('.riga-pagina[tabindex="0"]')).toHaveCount(1);
      await righe(page).nth(0).focus();
      await page.keyboard.press('ArrowDown');
      await expect(righe(page).nth(1)).toBeFocused();
      await expect(righe(page).nth(1)).toHaveAccessibleName(/^ta tornava bianca/);
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Space');
      await expect(campo(page)).toHaveValue(PRIMA);
      await expect(page.locator('.passo-citazione')).toBeFocused();
      expect(await largo()).toBe(360);
      await campo(page).press('Tab');
      await expect(casella(page)).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByText('Citazione salvata.')).toBeVisible();
      expect(await largo()).toBe(360);
    });
  }
});

test.describe('la pagina accanto', () => {
  const linee = (pagina: Page) => pagina.getByRole('slider');
  const linea = (pagina: Page, nome: string) => pagina.getByRole('slider', { name: nome });
  /** Un tocco in un punto qualsiasi della foto, da 0 a 1. */
  const tocca = async (pagina: Page, x: number, y: number) => {
    const box = await pagina48(pagina).boundingBox();
    if (!box) throw new Error('La foto non c’è.');
    await pagina48(pagina).click({ position: { x: box.width * x, y: box.height * y } });
  };
  const apri = (page: Page, sito: Sito) => apriLibreria(page, sito, LIBRI, { rotta: AGGIUNGI });

  for (const accanto of ['sinistra', 'destra'] as const) {
    test(`se si vede a ${accanto} non finisce nel testo; toccandola si legge lei`, async ({
      page,
      sito,
    }) => {
      test.setTimeout(80_000);
      await apri(page, sito);
      await fotografa(page, await fotoPagina(page, { accanto }));
      await expect(righe(page)).toHaveCount(RIGHE.length, { timeout: 40_000 });
      // È sicura: le linee non si vedono, ma si possono aprire.
      await expect(linee(page)).toHaveCount(0);
      await pulsante(page, 'Sposta i bordi').click();
      await expect(linee(page)).toHaveCount(6);
      await pulsante(page, 'Nascondi i bordi').click();
      await righe(page).first().press('Enter');
      await righe(page).last().press('Enter');
      const testo = await campo(page).inputValue();
      expect(testo).toMatch(/^La lanterna girava piano/);
      expect(testo).toMatch(/la mise in tasca\.$/);
      expect(testo).not.toMatch(/z[aeiou](cc|tt|ff|in|mb)|zolfo|zibibbo|Zeno|bilancia/i);
      await expect(casella(page)).toHaveValue('48');
      await expect(page.locator('.dubbi')).toHaveCount(0);

      await pulsante(page, 'Scegli altre righe').click();
      await tocca(page, accanto === 'sinistra' ? 0.08 : 0.92, 0.5);
      await expect(page.getByRole('progressbar')).toBeVisible();
      await expect(page.getByText(/^La lanterna girava/)).toHaveCount(0);
      await expect
        .poll(() => righe(page).evaluateAll((r) => r.map((una) => una.ariaLabel).join(' ')), {
          timeout: 40_000,
        })
        .not.toMatch(/^$|lanterna|gradini/);
    });
  }

  test.describe('con un motore finto', () => {
    test.use({ serviceWorkers: 'block' });
    test('se non è sicura mostra due linee: si trascinano, e si rilegge', async ({
      page,
      sito,
    }) => {
      // Ben dentro il ritaglio, ovunque finiscano i bordi.
      const strette = LETTE.slice(0, 6).map((r) => ({ ...r, box: { ...r.box, x: 0.2, w: 0.5 } }));
      await motoreFinto(page, { righe: strette });
      await apri(page, sito);
      await fotografa(page, await fotoPagina(page, { accanto: 'sinistra', quante: 5 }));
      await expect(page.getByText(/^Non sono sicuro di dove finisca la pagina/)).toBeVisible();
      await expect(righe(page)).toHaveCount(5);
      await expect(linee(page)).toHaveCount(6);
      // Le righe si scelgono lo stesso, ma sono tutte da guardare.
      await righe(page).nth(0).press('Enter');
      await righe(page).nth(1).press('Enter');
      await expect(
        page.getByText(/^Qui possono esserci parole della pagina accanto/),
      ).toBeVisible();
      await expect(page.locator('.dubbi button')).toHaveCount(2);
      await pulsante(page, 'Scegli altre righe').click();

      const presa = linea(page, 'Bordo sinistro, tutto');
      const prima = Number(await presa.getAttribute('aria-valuenow'));
      await presa.scrollIntoViewIfNeeded();
      const box = await presa.boundingBox();
      if (!box) throw new Error('La presa non c’è.');
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 20, y, { steps: 4 });
      await page.mouse.up();
      const dopo = Number(await presa.getAttribute('aria-valuenow'));
      expect(dopo).toBeGreaterThan(prima + 3);
      // Anche da tastiera, e lasciando la linea non si sceglie nessuna riga.
      await linea(page, 'Bordo destro, in alto').press('Shift+ArrowLeft');
      await expect(page.locator('.riga-pagina[aria-pressed="true"]')).toHaveCount(0);

      await pulsante(page, 'Rileggi tra queste linee').click();
      await expect(linee(page)).toHaveCount(0);
      await expect(righe(page)).toHaveCount(5);
      await expect(page.getByText(/^Non sono sicuro/)).toHaveCount(0);
      await pulsante(page, 'Sposta i bordi').click();
      const rimasta = Number(await presa.getAttribute('aria-valuenow'));
      expect(Math.abs(rimasta - dopo)).toBeLessThan(4);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    });
  });
});

test.describe('ritrovarle e gestirle', () => {
  test.use({ serviceWorkers: 'block' });
  const [faro, neve, ...altri] = LIBRI as [LibroFinto, LibroFinto, ...LibroFinto[]];
  const CON: LibroFinto[] = [
    {
      ...faro,
      citazioni: [
        { testo: 'In fondo al libro.', pagina: 300 },
        { testo: 'Senza numero.' },
        { testo: 'Prima riga.\nSeconda riga.', pagina: 12 },
      ],
      diBea: { stato: 'letto' },
      citazioniDiBea: [{ testo: 'Una frase di Bea.', pagina: 5 }],
    },
    { ...neve, citazioni: [{ testo: 'La neve cade sulla ringhiera.', pagina: 9 }] },
    ...altri,
  ];

  test('senza citazioni non c’è nulla di vuoto, e nei desideri non si aggiungono', async ({
    page,
    sito,
  }) => {
    const voluto = { ...neve, lettura: { stato: 'da-leggere', desiderato: true } as const };
    await apriLibreria(page, sito, [faro, voluto, ...altri], { rotta: DI_FARO });
    await expect(collegamento(page, 'Aggiungi una citazione')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Le tue citazioni' })).toHaveCount(0);
    await vai(page, '#/diario');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Diario');
    await expect(page.locator('main, body').first()).not.toContainText(/citazion/i);
    await vai(page, `#/libri/${NEVE}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('neve');
    await expect(collegamento(page, 'Aggiungi una citazione')).toHaveCount(0);
    await vai(page, `#/libri/${NEVE}/citazione`);
    await expect(page.getByText('nella tua lista dei desideri')).toBeVisible();
    await expect(pulsante(page, 'Scrivi a mano')).toHaveCount(0);
    // Quello di un altro, o che non c'è: la stessa pagina di sempre.
    await vai(page, '#/libri/non-c-e-zzzzzz/citazione');
    await expect(page.getByText('Aggiungi una citazione')).toHaveCount(0);
  });

  test('nella scheda in ordine di pagina: si corregge, si copia, si elimina e si annulla', async ({
    page,
    sito,
    context,
    browserName,
  }) => {
    if (browserName === 'chromium')
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await apriLibreria(page, sito, CON, { rotta: DI_FARO });
    const ordine = ['Prima riga.\nSeconda riga.', 'In fondo al libro.', 'Senza numero.'];
    await expect(testi(page)).toHaveText(ordine);
    const voce = (i: number) => page.locator('.citazione').nth(i);

    await voce(1).getByRole('button', { name: 'Correggi' }).click();
    await campo(page).fill('  ');
    await pulsante(page, 'Salva').click();
    await expect(page.getByRole('alert')).toHaveText('Manca il testo della citazione.');
    await campo(page).fill('In fondo al mare.');
    await casella(page).fill('');
    await pulsante(page, 'Salva').click();
    await expect(testi(page)).toHaveText([ordine[0] ?? '', 'In fondo al mare.', 'Senza numero.']);
    await expect(voce(1).getByRole('button', { name: 'Correggi' })).toBeFocused();

    await voce(0).getByRole('button', { name: 'Copia' }).click();
    if (browserName === 'chromium') {
      await expect(voce(0)).toContainText('Copiata.');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(ordine[0]);
    }

    await voce(0).getByRole('button', { name: 'Elimina' }).press('Enter');
    await expect(page.getByText('Citazione eliminata.')).toBeVisible();
    await expect(testi(page)).toHaveText(['In fondo al mare.', 'Senza numero.']);
    const annulla = pulsante(page, 'Annulla');
    await expect(annulla).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(testi(page)).toHaveCount(3);
    await expect(voce(0).getByRole('button', { name: 'Correggi' })).toBeFocused();
    await voce(2).getByRole('button', { name: 'Elimina' }).click();
    await expect(page.getByText('Citazione eliminata.')).toBeVisible();
    await page.reload();
    await expect(testi(page)).toHaveText([ordine[0] ?? '', 'In fondo al mare.']);

    // Cancellando il libro si dice che se ne vanno anche loro.
    await pulsante(page, 'Cancella il libro').click();
    await expect(page.getByText('le tue 2 citazioni')).toBeVisible();
  });

  test('tutte insieme dal Diario, con una ricerca nel testo', async ({ page, sito }) => {
    await apriLibreria(page, sito, CON, { rotta: '#/diario' });
    await collegamento(page, 'Le tue citazioni').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Citazioni');
    await expect(testi(page)).toHaveCount(4);
    await expect(page.getByText('Una frase di Bea.')).toHaveCount(0);
    const cerca = page.getByRole('searchbox');
    await cerca.fill('ringhiera');
    await expect(testi(page)).toHaveText(['La neve cade sulla ringhiera.']);
    await expect(page.locator('.citazione h2')).toHaveText('Quello che resta della neve');
    await cerca.fill('ringhera');
    await expect(page.getByText('Non c’è «ringhera». Con un errore di battitura')).toBeVisible();
    await cerca.fill('Anna Verdi');
    await expect(testi(page)).toHaveCount(3);
    await cerca.fill('zanzibar');
    await expect(page.getByText('Nessuna citazione corrisponde')).toBeVisible();
    await cerca.fill('');
    await page.locator('.citazione').nth(0).getByRole('button', { name: 'Elimina' }).click();
    await expect(page.getByText('Citazione eliminata.')).toBeVisible();
    await expect(testi(page)).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  });

  test('un amico le legge nella scheda del libro, e non altrove', async ({ page, sito }) => {
    await apriLibreria(page, sito, CON, { rotta: DI_FARO });
    await collegamento(page, 'Leggi una citazione di Bea').click();
    await expect(page.getByRole('heading', { name: 'Le citazioni di Bea' })).toBeVisible();
    await expect(testi(page)).toHaveText(['Una frase di Bea.']);
    for (const nome of ['Correggi', 'Elimina', 'Copia']) {
      await expect(pulsante(page, nome)).toHaveCount(0);
    }
    await vai(page, '#/amici');
    await expect(page.locator('.diario > li').first()).toBeVisible();
    await expect(page.getByText('Una frase di Bea.')).toHaveCount(0);
    // La stessa pagina, tolta l'amicizia, non dice nulla.
    await apriLibreria(page, sito, CON, {
      rotta: `#/libri/${idCopia(FARO, 'bea')}`,
      amicizie: { anna: { diPrima: false, verso: {} } },
    });
    await expect(page.getByText(/frase di Bea/)).toHaveCount(0);
  });

  test('«Anch’io» copia il libro, non le citazioni', async ({ page, sito }) => {
    const suo: LibroFinto = {
      id: 'moro-la-casa-dddddd',
      titolo: 'La casa di sale',
      creatoDa: 'bea',
      diBea: { stato: 'letto' },
      citazioniDiBea: [{ testo: 'Il sale non dorme.' }],
    };
    await apriLibreria(page, sito, [suo], { rotta: `#/libri/${suo.id}` });
    await expect(testi(page)).toHaveText(['Il sale non dorme.']);
    await page.getByRole('button', { name: /^Anch’io/ }).click();
    await pulsante(page, 'L’ho letto').click();
    await expect(page.getByText('Aggiunto ai tuoi libri: letto.')).toBeVisible();
    expect(await tabella(page, 'citazioni')).toHaveLength(1);
  });

  test('unendo due doppioni si sommano, e annullando tornano al loro posto', async ({
    page,
    sito,
  }) => {
    const doppio: LibroFinto = {
      ...faro,
      id: 'verdi-il-faro-di-carta-bbbbbb',
      citazioni: [{ testo: 'Dal doppione.', pagina: 20 }],
    };
    await apriLibreria(page, sito, [CON[0] ?? faro, doppio], { rotta: '#/impostazioni' });
    await collegamento(page, 'Guarda i doppioni').click();
    await pulsante(page, 'Unisci…').click();
    await expect(page.getByText('Le tue citazioni restano tutte.')).toBeVisible();
    await page.getByRole('radio').first().check();
    await pulsante(page, 'Unisci i due libri').click();
    await expect(page.getByText('ora è un libro solo')).toBeVisible();
    const diChi = async () =>
      (await tabella(page, 'citazioni'))
        .filter(({ dati }) => dati.utente === 'anna')
        .map(({ dati }) => dati.libroId);
    await expect.poll(async () => new Set(await diChi()).size).toBe(1);
    expect(await diChi()).toHaveLength(4);
    await pulsante(page, /^Annulla/).click();
    await expect.poll(async () => new Set(await diChi()).size).toBe(2);
  });

  test('cancellando la libreria se ne vanno, e annullando tornano', async ({ page, sito }) => {
    await apriLibreria(page, sito, CON, { rotta: '#/impostazioni' });
    await pulsante(page, 'Cancella la mia libreria').click();
    const finestra = page.getByRole('dialog');
    await expect(finestra).toContainText('4 citazioni');
    await finestra.getByLabel('Per confermare scrivi CANCELLA').fill('CANCELLA');
    await finestra.getByRole('button', { name: /^Cancella \d+ libri/ }).click();
    const mie = async () =>
      (await tabella(page, 'citazioni')).filter(({ dati }) => dati.utente === 'anna').length;
    await expect.poll(mie).toBe(0);
    await pulsante(page, /^Annulla/).click();
    await expect.poll(mie).toBe(4);
  });
});

test.describe('su più dispositivi', () => {
  test.use({ serviceWorkers: 'block' });

  test('due citazioni da due dispositivi restano entrambe, e una eliminata non torna', async ({
    browser,
    sito,
  }) => {
    test.setTimeout(60_000);
    const finto = new GitHubFinto();
    const id = 'libro-0aaaaa';
    finto.scriviAMano({
      ...profiliDiPrima('anna', 'bruno'),
      [`libri/${id}.json`]: JSON.stringify({
        schema: 1,
        id,
        titolo: 'La lanterna',
        creatoDa: 'anna',
      }),
    });
    const dispositivo = async (login: string) => {
      const contesto = await browser.newContext({ serviceWorkers: 'block' });
      const rete = await collegaRete(contesto, finto);
      const pagina = await contesto.newPage();
      await entra(pagina, sito, finto.invita({ login }));
      return { pagina, rete, contesto };
    };
    const [telefono, computer, bruno] = await Promise.all(
      ['anna', 'anna', 'bruno'].map(dispositivo),
    );
    if (!telefono || !computer || !bruno) throw new Error('dispositivi');
    const scrivi = async ({ pagina }: typeof telefono, testo: string) => {
      await vai(pagina, `#/libri/${id}/citazione`);
      await pulsante(pagina, 'Scrivi a mano').click();
      await campo(pagina).fill(testo);
      await pulsante(pagina, 'Salva la citazione').click();
      await expect(pagina.getByText('Citazione salvata.')).toBeVisible();
    };
    const aggiorna = async ({ pagina }: typeof telefono) => {
      await vai(pagina, '#/impostazioni');
      await pulsante(pagina, 'Aggiorna ora').click();
      await expect(pagina.getByText(/Modifiche da inviare/)).toHaveCount(0);
      await expect(indicatore(pagina)).toHaveText('Aggiornato');
      await vai(pagina, `#/libri/${id}`);
    };
    for (const uno of [telefono, computer]) uno.rete.attiva = false;
    await scrivi(telefono, 'Dal telefono.');
    await scrivi(computer, 'Dal computer.');
    for (const uno of [telefono, computer]) uno.rete.attiva = true;
    await aggiorna(telefono);
    await aggiorna(computer);
    await aggiorna(telefono);
    await aggiorna(bruno);
    for (const { pagina } of [telefono, computer, bruno])
      await expect(testi(pagina)).toHaveCount(2);

    await telefono.pagina
      .locator('.citazione', { hasText: 'Dal computer.' })
      .getByRole('button', { name: 'Elimina' })
      .click();
    await aggiorna(telefono);
    // Il computer, che l'aveva scritta, manda qualcos'altro: quella eliminata non torna.
    await scrivi(computer, 'Ancora dal computer.');
    await aggiorna(computer);
    await aggiorna(bruno);
    for (const { pagina } of [computer, bruno]) {
      await expect(testi(pagina)).toHaveCount(2);
      await expect(pagina.getByText('Dal computer.', { exact: true })).toHaveCount(0);
    }
    expect(Object.keys(finto.file).filter((f) => f.startsWith('citazioni/anna/'))).toHaveLength(2);
    for (const { contesto } of [telefono, computer, bruno]) await contesto.close();
  });
});
