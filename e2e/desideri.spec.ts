import type { Page } from '@playwright/test';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { foto, motoreFinto } from './libroInventato';
import { expect, test } from './sito';

// La lista dei desideri: i libri che si vorrebbero ma non si hanno ancora.

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const VOLUTO = { stato: 'da-leggere', desiderato: true } as const;
/** Lo stesso libro della copertina che il motore finto sa leggere. */
const NEVE: LibroFinto = {
  id: 'cadorin-quello-che-resta-bbbbbb',
  titolo: 'Quello che resta della neve',
  autori: ['Nives Cadorin'],
  creatoDa: 'anna',
  lettura: VOLUTO,
};
const FARO: LibroFinto = {
  id: 'verdi-il-faro-di-carta-aaaaaa',
  titolo: 'Il faro di carta',
  autori: ['Anna Verdi'],
  creatoDa: 'bea',
  diBea: { stato: 'letto' },
};
const SALE: LibroFinto = {
  id: 'moro-il-sale-dddddd',
  titolo: 'Il sale',
  autori: ['Ada Moro'],
  creatoDa: 'anna',
  lettura: { stato: 'da-leggere' },
};

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const vai = async (pagina: Page, rotta: string) => {
  await pagina.evaluate((r) => {
    window.location.hash = r;
  }, rotta);
};
const righe = (pagina: Page, tabella: string) =>
  pagina.evaluate(async (tabella) => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((fatto) => {
        richiesta.onsuccess = () => fatto(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const tutte = await attendi(db.transaction(tabella).objectStore(tabella).getAll());
    db.close();
    return tutte
      .filter((r) => !r.cancellato && [r.dati.creatoDa, r.dati.utente].includes('anna'))
      .map((r) => r.dati as Record<string, unknown>);
  }, tabella);

test('ha il suo filtro, il suo ripiano e si cambia dalla scheda', async ({ page, sito }) => {
  await page.setViewportSize({ width: 1200, height: 1400 });
  await apriLibreria(page, sito, [NEVE, SALE]);
  await pulsante(page, /^Lista dei desideri/).click();
  await expect(page.locator('.tessera')).toHaveCount(1);
  await expect(page.locator('.tessera')).toContainText('Quello che resta');
  await pulsante(page, /^Da leggere/).click();
  await expect(page.locator('.tessera')).toContainText('Il sale');
  await pulsante(page, 'Passa a Scaffale').click();
  await pulsante(page, /^Tutti/).click();
  await expect(page.getByRole('heading', { name: /^Lista dei desideri/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Da leggere/ })).toBeVisible();

  await vai(page, `#/libri/${NEVE.id}`);
  const mia = page.locator('.mia-lettura');
  await expect(mia).toContainText('Lista dei desideri');
  await pulsante(page, 'Modifica la lettura').click();
  await expect(page.getByLabel('A che punto sei')).toHaveValue('desiderato');
  await page.getByLabel('A che punto sei').selectOption('Da leggere');
  await pulsante(page, 'Salva la lettura').click();
  await expect(mia.locator('.riga-lettura > p').first()).toHaveText('Da leggere');
  expect((await righe(page, 'letture')).every((l) => !('desiderato' in l))).toBe(true);
});

test('«Anch’io» lo mette tra i desideri, e non risulta che ce l’ho', async ({ page, sito }) => {
  await apriLibreria(page, sito, [FARO, SALE], { rotta: `#/libri/${FARO.id}` });
  await pulsante(page, 'Anch’io: Il faro di carta').click();
  await pulsante(page, 'Lo vorrei').click();
  await expect(page.getByText('Aggiunto alla tua lista dei desideri.')).toBeVisible();
  await vai(page, '#/amici');
  await expect(page.locator('.amici li')).toHaveText(['Bea1 libro, 0 in comune con te']);
  await vai(page, `#/libri/${FARO.id}`);
  await expect(page.getByRole('link', { name: 'È nella tua lista dei desideri' })).toBeVisible();
  await page.getByRole('link', { name: 'È nella tua lista dei desideri' }).click();
  // Nella mia scheda si vede chi potrebbe prestarmelo.
  await expect(page.getByRole('heading', { name: 'Chi ce l’ha', exact: true })).toBeVisible();
});

test('un amico che lo desidera soltanto non risulta tra chi ce l’ha', async ({ page, sito }) => {
  const suo = { ...SALE, lettura: { stato: 'letto' as const }, diBea: VOLUTO };
  await apriLibreria(page, sito, [suo, FARO], { rotta: '#/amici' });
  await expect(page.locator('.amici li')).toHaveText([
    'Bea1 libro, 0 in comune con te, 1 nella lista dei desideri',
  ]);
  const cerca = page.getByRole('region', { name: 'Chi ce l’ha?' });
  await cerca.getByRole('searchbox').fill('sale');
  await expect(cerca.getByRole('status')).toContainText('Nessun');
  await expect(cerca.locator('.trovato')).toHaveCount(0);
  await cerca.getByRole('searchbox').fill('faro');
  await expect(cerca.locator('.trovato')).toHaveCount(1);
  await vai(page, `#/libri/${SALE.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Il sale');
  await expect(page.getByRole('heading', { name: /ce l’ha$/ })).toHaveCount(0);
});

test('fotografando un libro che desideravo, l’app propone di spostarlo', async ({ page, sito }) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [NEVE], { rotta: '#/aggiungi' });
  const immagine = await foto(page, 'copertina');
  const scelta = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /la prossima: Copertina/ }).click();
  await (await scelta).setFiles(immagine);
  const riquadro = page.getByRole('region', { name: 'È nella tua lista dei desideri' });
  await expect(riquadro).toBeVisible();
  await expect(page.getByText('Sembra che tu ce l’abbia già')).toHaveCount(0);
  await pulsante(page, 'Sì, ora ce l’ho').click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
  await expect(page.getByText('È tra i libri da completare')).toBeVisible();
  expect(await righe(page, 'libri')).toMatchObject([
    { id: NEVE.id, copertina: true, daCompletare: true },
  ]);
  const letture = await righe(page, 'letture');
  expect(letture).toMatchObject([{ libroId: NEVE.id, stato: 'da-leggere' }]);
  expect(letture[0]).not.toHaveProperty('desiderato');
  await pulsante(page, 'In lettura').click();
  await expect
    .poll(() => righe(page, 'letture'))
    .toMatchObject([{ libroId: NEVE.id, stato: 'in-lettura' }]);
});
