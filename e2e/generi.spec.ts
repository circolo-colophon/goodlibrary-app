import type { Page } from '@playwright/test';
import type { TipoFoto } from '../src/estrazione/tipi';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { foto, motoreFinto } from './libroInventato';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

// Il genere con un tocco: dopo aver salvato un libro, dopo averlo completato, e nella sua scheda.

test.use({
  serviceWorkers: 'block',
  viewport: { width: 360, height: 640 },
  contextOptions: { reducedMotion: 'reduce' },
});

/** Lo stesso libro della copertina che il motore finto sa leggere. */
const NEVE: LibroFinto = {
  id: 'cadorin-quello-che-resta-bbbbbb',
  titolo: 'Quello che resta della neve',
  autori: ['Nives Cadorin'],
};
const ALTRI: LibroFinto[] = [
  { id: 'cadorin-sale-cccccc', titolo: 'Sale', autori: ['Nives Cadorin'], generi: ['Teatro'] },
  { id: 'moro-duna-dddddd', titolo: 'Duna', autori: ['Ada Moro'], generi: ['Viaggi', 'Gotico'] },
  { id: 'moro-alga-eeeeee', titolo: 'Alga', autori: ['Ada Moro'], generi: ['Viaggi'] },
  // Quelli degli amici non contano.
  { id: 'cadorin-olmo-ffffff', titolo: 'Olmo', autori: ['Nives Cadorin'], creatoDa: 'bea' },
];
const DI_BEA = { ...ALTRI[3], generi: ['Fiabe'] } as LibroFinto;
const LIBRERIA = [...ALTRI.slice(0, 3), DI_BEA];

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const generi = (pagina: Page) => pagina.getByRole('group', { name: /^Gener[ei]$/ });
const genere = (pagina: Page, nome: string) =>
  generi(pagina).getByRole('button', { name: nome, exact: true });
const salvato = (pagina: Page) => pagina.getByRole('heading', { name: /è in libreria$/ });
const vai = (pagina: Page, rotta: string) =>
  pagina.evaluate((rotta) => {
    window.location.hash = rotta;
  }, rotta);

const nomi = (pagina: Page) => generi(pagina).locator('.generi-riga button').allTextContents();

/** I generi dei miei libri, per titolo. */
const scritti = (pagina: Page) =>
  pagina.evaluate(async () => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((fatto) => {
        richiesta.onsuccess = () => fatto(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const tutti = await attendi(db.transaction('libri').objectStore('libri').getAll());
    db.close();
    return Object.fromEntries(
      tutti
        .map((r) => r.dati as { titolo: string; generi?: string[]; creatoDa: string })
        .filter((d) => d.creatoDa !== 'bea')
        .map((d) => [d.titolo, d.generi ?? []]),
    );
  });

async function scatta(pagina: Page, nome: RegExp, tipo: TipoFoto = 'copertina') {
  const immagine = await foto(pagina, tipo);
  const scelta = pagina.waitForEvent('filechooser');
  await pulsante(pagina, nome).click();
  await (await scelta).setFiles(immagine);
}

async function aMano(pagina: Page, titolo: string, autori?: string) {
  await pulsante(pagina, 'Scrivi i dati a mano').click();
  await pagina.getByRole('textbox', { name: 'Titolo' }).fill(titolo);
  if (autori) await pagina.getByRole('textbox', { name: 'Autori' }).fill(autori);
  await pulsante(pagina, 'Salva in libreria').click();
  await expect(salvato(pagina)).toBeVisible();
}

async function inFretta(pagina: Page, titolo: string) {
  const veloce = pulsante(pagina, 'Salva e completa dopo');
  const altroLibro = pulsante(pagina, 'No, è un altro libro');
  await expect(veloce).toBeVisible();
  if (await altroLibro.isVisible()) await altroLibro.click();
  await veloce.click();
  await pagina.getByRole('textbox', { name: 'Titolo' }).fill(titolo);
  await pulsante(pagina, 'Salva in libreria').click();
  await expect(salvato(pagina)).toContainText(titolo);
}

test('due libri in fretta: ognuno ha i suoi generi', async ({ page, sito }) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await scatta(page, /la prossima: Copertina$/);
  await inFretta(page, 'Alba');
  await genere(page, 'Fantasy').click();
  await genere(page, 'Horror').click();
  // Subito il libro dopo, senza aspettare nulla.
  await scatta(page, /^Aggiungi un altro/);
  await inFretta(page, 'Brina');
  await expect(generi(page).locator('[aria-pressed="true"]')).toHaveCount(0);
  await genere(page, 'Poesia').click();
  await scatta(page, /^Aggiungi un altro/);
  await expect(salvato(page)).toHaveCount(0);
  await expect
    .poll(() => scritti(page))
    .toEqual({ Alba: ['Fantasy', 'Horror'], Brina: ['Poesia'] });
});

test('prima lo stesso autore, poi i più usati; scegliendo nulla si sposta', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRERIA, { rotta: '#/aggiungi' });
  await aMano(page, 'Neve', 'Nives Cadorin');
  const prima = await nomi(page);
  expect(prima.slice(0, 5)).toEqual(['Teatro', 'Viaggi', 'Gotico', 'Romanzo', 'Racconti']);
  expect(prima.at(-1)).toBe('+ Nuovo genere');
  expect(prima).not.toContain('Fiabe');
  await expect(generi(page).locator('[aria-pressed="true"]')).toHaveCount(0);

  const posti = () =>
    page.evaluate(() => {
      const riga = document.querySelector('.generi-riga');
      const sinistra = [...(riga?.querySelectorAll('button') ?? [])].map(
        (b) => b.getBoundingClientRect().left + (riga?.scrollLeft ?? 0),
      );
      const sotto = document.querySelector('.un-altro button')?.getBoundingClientRect().top ?? 0;
      return [...sinistra, sotto + window.scrollY].map(Math.round);
    });
  const fermi = await posti();
  for (const nome of ['Viaggi', 'Racconti', 'Ragazzi']) {
    await genere(page, nome).click();
    await expect(genere(page, nome)).toHaveAttribute('aria-pressed', 'true');
    expect(await posti(), nome).toEqual(fermi);
  }
  // Tre bastano: gli altri aspettano che se ne tolga uno.
  await expect(genere(page, 'Teatro')).toBeDisabled();
  await expect(genere(page, '+ Nuovo genere')).toBeDisabled();
  await genere(page, 'Viaggi').click();
  await genere(page, 'Teatro').click();
  expect(await nomi(page)).toEqual(prima);
  expect(await posti()).toEqual(fermi);
  await expect
    .poll(async () => (await scritti(page)).Neve)
    .toEqual(['Racconti', 'Ragazzi', 'Teatro']);
});

for (const aspetto of ['vetrina', 'scaffale']) {
  for (const [larghezza, altezza] of [
    [360, 640],
    [390, 659],
    [1280, 800],
  ] as const) {
    test(`«Aggiungi un altro» si vede senza scorrere: ${aspetto}, ${larghezza} px`, async ({
      page,
      sito,
    }) => {
      await page.setViewportSize({ width: larghezza, height: altezza });
      await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
      await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
      await aMano(page, 'Neve');
      const visibile = () =>
        pulsante(page, /^Aggiungi un altro/).evaluate((bottone) => {
          const { left, width, top, bottom } = bottone.getBoundingClientRect();
          const su = (y: number) => document.elementFromPoint(left + width / 2, y) === bottone;
          return window.scrollY === 0 && su(top + 1) && su(bottom - 1);
        });
      expect(await visibile()).toBe(true);
      for (const posto of ['Letto', 'Lista dei desideri']) {
        await pulsante(page, posto).click();
        await expect(generi(page)).toBeVisible();
        expect(await visibile(), posto).toBe(true);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(larghezza);
      for (const uno of await generi(page).getByRole('button').all()) {
        expect((await uno.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
    });
  }
}

test('un genere mio: si scrive, si sceglie e vale per gli altri libri finché serve', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await aMano(page, 'Alba');
  const finestra = page.getByRole('dialog', { name: 'Nuovo genere' });
  const casella = finestra.getByRole('textbox', { name: 'Come si chiama?' });
  const scrivi = async (testo: string) => {
    await genere(page, '+ Nuovo genere').click();
    await expect(casella).toBeFocused();
    await casella.fill(testo);
    await casella.press('Enter');
  };
  await scrivi('noir nordico');
  await expect(finestra).toHaveCount(0);
  await expect(genere(page, 'Noir nordico')).toHaveAttribute('aria-pressed', 'true');
  await expect(genere(page, 'Noir nordico')).toBeFocused();
  await expect(genere(page, 'Noir nordico')).toBeInViewport({ ratio: 1 });
  expect((await nomi(page)).slice(-2)).toEqual(['Noir nordico', '+ Nuovo genere']);

  // Lo stesso, scritto in un altro modo: è quello.
  await scrivi('ROMANZO');
  await expect(finestra).toHaveCount(0);
  await expect(genere(page, 'Romanzo')).toHaveAttribute('aria-pressed', 'true');
  // Uno che gli somiglia si propone, e basta Invio.
  await scrivi('gialli');
  await expect(finestra.getByRole('status')).toHaveText('C’è già «Giallo e thriller».');
  await expect(finestra.getByRole('button', { name: 'Aggiungi «Gialli»' })).toBeVisible();
  await expect(finestra.getByRole('button', { name: 'Usa «Giallo e thriller»' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect
    .poll(() => scritti(page))
    .toEqual({ Alba: ['Noir nordico', 'Romanzo', 'Giallo e thriller'] });

  // Tolto dall'unico libro che lo usa, si può ancora rimettere; poi non c'è più.
  await pulsante(page, 'Dalla galleria o a mano').click();
  await aMano(page, 'Brina');
  expect(await nomi(page)).toContain('Noir nordico');
  await vai(page, '#/libri');
  await page.getByRole('link', { name: /Alba/ }).first().click();
  await pulsante(page, 'Modifica i dati').click();
  await genere(page, 'Noir nordico').click();
  await expect(genere(page, 'Noir nordico')).toHaveAttribute('aria-pressed', 'false');
  await pulsante(page, 'Salva le modifiche').click();
  await pulsante(page, 'Modifica i dati').click();
  await expect(genere(page, 'Romanzo')).toBeVisible();
  expect(await nomi(page)).not.toContain('Noir nordico');
});

test('nella scheda gli stessi pulsanti; Invio nella finestra non salva il modulo', async ({
  page,
  sito,
}) => {
  const mio = { ...NEVE, generi: ['romanzo'], pagine: 90 };
  await apriLibreria(page, sito, [mio, ...LIBRERIA], { rotta: `#/libri/${NEVE.id}` });
  await pulsante(page, 'Modifica i dati').click();
  await expect(page.getByText('separati da virgole').first()).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Generi/ })).toHaveCount(0);
  await expect(genere(page, 'Romanzo')).toHaveAttribute('aria-pressed', 'true');
  expect((await nomi(page)).slice(0, 2)).toEqual(['Romanzo', 'Teatro']);
  await genere(page, 'Teatro').click();
  await genere(page, '+ Nuovo genere').click();
  const finestra = page.getByRole('dialog', { name: 'Nuovo genere' });
  await finestra.getByRole('textbox').fill('arte, musica');
  await finestra.getByRole('textbox').press('Enter');
  await expect(finestra.getByRole('alert')).toHaveText('Un genere alla volta, senza virgole.');
  await finestra.getByRole('textbox').fill('arte');
  await finestra.getByRole('textbox').press('Enter');
  // Finché non si salva, nulla è scritto.
  expect((await scritti(page))[NEVE.titolo]).toEqual(['romanzo']);
  await pulsante(page, 'Salva le modifiche').click();
  await expect(page.getByText('romanzo, Teatro, Arte')).toBeVisible();
  expect((await scritti(page))[NEVE.titolo]).toEqual(['romanzo', 'Teatro', 'Arte']);
});

test('completato con le foto, la scheda chiede il genere anche se le pagine ci sono', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  const mio = { ...NEVE, creatoDa: 'anna', daCompletare: true, pagine: 90, generi: ['Storia'] };
  await apriLibreria(page, sito, [mio, ...LIBRERIA], { rotta: `#/libri/${NEVE.id}/completa` });
  await scatta(page, /la prossima: Frontespizio$/, 'frontespizio');
  await expect(page.getByRole('region', { name: 'Frontespizio', exact: true })).toContainText(
    'Letta in',
  );
  await pulsante(page, 'Continua').click();
  await pulsante(page, 'Salva in libreria').click();
  await expect(genere(page, 'Storia')).toHaveAttribute('aria-pressed', 'true');
  expect((await nomi(page)).slice(0, 2)).toEqual(['Storia', 'Teatro']);
  await genere(page, 'Teatro').click();
  await expect.poll(async () => (await scritti(page))[NEVE.titolo]).toEqual(['Storia', 'Teatro']);
});

test('dal libro di un amico il genere arriva già scelto', async ({ page, sito }) => {
  await motoreFinto(page);
  const suo = { ...NEVE, creatoDa: 'bea', editore: 'Ponte alle Grazie', generi: ['Fiabe'] };
  await apriLibreria(page, sito, [suo], { rotta: '#/aggiungi' });
  await scatta(page, /la prossima: Copertina$/);
  await pulsante(page, 'Sì, è questa').click();
  await pulsante(page, 'Salva in libreria').click();
  await expect(genere(page, 'Fiabe')).toHaveAttribute('aria-pressed', 'true');
  expect((await nomi(page))[0]).toBe('Fiabe');
  expect(await scritti(page)).toEqual({ [NEVE.titolo]: ['Fiabe'] });
});

test('con lo screen reader e la tastiera: gruppo, stato e limite si sentono', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await aMano(page, 'Neve');
  await expect(generi(page)).toHaveAccessibleDescription('facoltativo');
  await expect(generi(page)).toMatchAriaSnapshot(`
    - group "Genere":
      - text: Genere facoltativo
      - status
      - button "Romanzo"
      - button "Racconti"
  `);
  await genere(page, 'Romanzo').focus();
  await page.keyboard.press('Space');
  await expect(generi(page).getByRole('button', { name: 'Romanzo', pressed: true })).toBeFocused();
  await expect(generi(page)).toHaveAccessibleDescription('1 di 3');
  await expect(generi(page).getByRole('status')).toBeEmpty();
  await genere(page, 'Racconti').press('Enter');
  await genere(page, 'Ragazzi').press('Enter');
  await expect(generi(page).getByRole('status')).toHaveText(
    'Hai scelto tre generi. Per metterne un altro, prima togline uno.',
  );
  // Un pulsante lontano, raggiunto con la tastiera, si porta in vista da solo.
  await expect(genere(page, 'Ragazzi')).toBeFocused();
  await expect(genere(page, 'Ragazzi')).toBeInViewport({ ratio: 1 });
  await genere(page, 'Ragazzi').press('Enter');
  await genere(page, '+ Nuovo genere').press('Enter');
  await expect(page.getByRole('textbox', { name: 'Come si chiama?' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(genere(page, '+ Nuovo genere')).toBeFocused();
});

test('tre generi scelti con calma sono un invio solo', async ({ page, context, sito }) => {
  test.setTimeout(60_000);
  const finto = new GitHubFinto();
  await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'anna' }));
  await vai(page, '#/aggiungi');
  await aMano(page, 'Neve');
  const inviati = () =>
    finto.scritture
      .filter(({ percorso }) => percorso.startsWith('libri/'))
      .map(({ testo }) => (JSON.parse(testo) as { generi: string[] }).generi)
      .reverse();
  await expect.poll(inviati, { timeout: 10_000 }).toEqual([[]]);
  for (const nome of ['Romanzo', 'Fantasy', 'Horror']) {
    await genere(page, nome).click();
    // Più dei 3 secondi dopo cui parte un invio.
    await page.waitForTimeout(4_000);
  }
  expect(inviati()).toEqual([[]]);
  await page.getByRole('link', { name: 'Vai alla libreria' }).click();
  const attesi = [[], ['Romanzo', 'Fantasy', 'Horror']];
  await expect.poll(inviati, { timeout: 25_000 }).toEqual(attesi);
  await expect(indicatore(page)).toHaveText('Aggiornato', { timeout: 10_000 });
  expect(inviati()).toEqual(attesi);
});
