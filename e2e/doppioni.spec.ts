import type { Page } from '@playwright/test';
import { apriLibreria, idCopia, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

// Doppioni ed edizioni nella propria libreria. L'unione tocca IndexedDB: va provata qui.

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const FARO: LibroFinto = {
  id: 'verdi-il-faro-di-carta-aaaaaa',
  titolo: 'Il faro di carta',
  autori: ['Anna Verdi'],
  editore: 'Edizioni del Molo',
  collana: 'Le lanterne',
  annoEdizione: 1994,
  creatoIl: '2025-01-01T10:00:00Z',
  foto: ['#b3281e', '#f1e0b0'],
  lettura: { stato: 'letto', voto: 4, fine: '2025-03-01' },
};
const DOPPIO: LibroFinto = {
  id: 'verdi-il-faro-di-carta-bbbbbb',
  titolo: 'IL FARO DI CARTA',
  autori: ['Verdi, Anna Maria'],
  pagine: 320,
  daCompletare: true,
  creatoIl: '2025-06-01T10:00:00Z',
  foto: ['#1d5c63', '#e6b422'],
  lettura: { stato: 'in-lettura', inizio: '2026-01-02', recensione: 'Lo rileggo volentieri.' },
};
const NUOVA: LibroFinto = {
  ...FARO,
  id: 'verdi-il-faro-di-carta-cccccc',
  editore: 'Carta Bianca',
  collana: null,
  annoEdizione: 2020,
  creatoIl: '2025-07-01T10:00:00Z',
  lettura: { stato: 'da-leggere' },
};

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const vai = (pagina: Page, rotta: string) =>
  pagina.evaluate((r) => {
    window.location.hash = r;
  }, rotta);
const righe = (pagina: Page, tabella: string) =>
  pagina.evaluate(async (tabella) => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((risolvi, rifiuta) => {
        richiesta.onsuccess = () => risolvi(richiesta.result);
        richiesta.onerror = () => rifiuta(richiesta.error);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const tutte = await attendi(db.transaction(tabella).objectStore(tabella).getAll());
    db.close();
    return tutte as { id: string; cancellato: boolean; dati: Record<string, unknown> }[];
  }, tabella);
const vivi = async (pagina: Page) =>
  (await righe(pagina, 'libri')).filter((r) => !r.cancellato).map((r) => r.dati);

test('due doppioni si uniscono scegliendo solo ciò che è diverso, e si può annullare', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [FARO, DOPPIO], { rotta: '#/impostazioni' });
  const sezione = page.getByRole('region', { name: 'Possibili doppioni' });
  await expect(sezione).toContainText('Un libro sembra esserci due volte');
  await sezione.getByRole('link', { name: 'Guarda i doppioni' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Possibili doppioni');
  await pulsante(page, 'Unisci…').click();

  // Titolo e autore cambiano solo nella forma o nel nome: il titolo non è una domanda.
  await expect(page.getByRole('group', { name: 'Titolo' })).toHaveCount(0);
  await expect(page.getByText('pagine «320»')).toBeVisible();
  await expect(page.getByText(/^Le tue 2 letture restano tutte/)).toBeVisible();
  await pulsante(page, 'Unisci i due libri').click();
  await expect(page.getByText('Prima di unire scegli quali valori tenere.')).toBeVisible();
  await page.getByRole('radio', { name: 'La seconda' }).check();
  await page.getByRole('group', { name: 'Autori' }).getByRole('button').first().click();
  await pulsante(page, 'Unisci i due libri').click();

  await expect(page.getByText('ora è un libro solo')).toBeVisible();
  await expect(page.getByText('Non ci sono altri doppioni.')).toBeVisible();
  expect(await vivi(page)).toMatchObject([
    {
      id: FARO.id,
      titolo: 'Il faro di carta',
      autori: ['Anna Verdi'],
      editore: 'Edizioni del Molo',
      pagine: 320,
      uniti: [DOPPIO.id],
      daCompletare: false,
    },
  ]);
  const letture = (await righe(page, 'letture')).map((r) => r.dati.libroId);
  expect(letture).toEqual([FARO.id, FARO.id]);
  await page.getByRole('link', { name: 'Il faro di carta' }).click();
  await expect(page.getByText('Lo rileggo volentieri.')).toBeVisible();

  // Anche passando da un'altra pagina.
  await vai(page, '#/impostazioni');
  await page.getByRole('link', { name: 'Guarda le unioni' }).click();
  await pulsante(page, 'Annulla l’unione di «Il faro di carta»').click();
  await expect(page.getByRole('region', { name: 'Il faro di carta' })).toBeVisible();
  const tornati = await vivi(page);
  expect(tornati).toMatchObject([
    { id: FARO.id, pagine: null, uniti: [], autori: ['Anna Verdi'] },
    { id: DOPPIO.id, titolo: 'IL FARO DI CARTA', daCompletare: true },
  ]);
  expect((await righe(page, 'letture')).map((r) => r.dati.libroId).sort()).toEqual(
    [FARO.id, DOPPIO.id].sort(),
  );
});

test('«Non sono doppioni» si ricorda, e si può ritirare', async ({ page, sito }) => {
  await apriLibreria(page, sito, [FARO, DOPPIO], { rotta: '#/doppioni' });
  await pulsante(page, 'Non sono doppioni').click();
  await expect(page.getByText('non te lo chiedo più')).toBeVisible();
  await pulsante(page, 'Annulla').click();
  await expect(pulsante(page, 'Unisci…')).toBeVisible();
  await pulsante(page, 'Non sono doppioni').click();
  await expect(page.getByText('Non ci sono altri doppioni.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Non ci sono doppioni.')).toBeVisible();
  await vai(page, '#/impostazioni');
  await expect(page.getByRole('heading', { name: 'Informazioni' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Possibili doppioni' })).toHaveCount(0);
});

test('un’altra edizione non è un doppione, e la scheda la mostra', async ({ page, sito }) => {
  await apriLibreria(page, sito, [FARO, NUOVA], { rotta: `#/libri/${FARO.id}` });
  const altre = page.getByRole('region', { name: 'Altre edizioni' });
  await expect(altre.getByRole('listitem')).toHaveText(['Il faro di carta, Carta Bianca, 2020']);
  await expect(altre).not.toContainText('doppioni');
  await vai(page, '#/doppioni');
  await expect(page.getByText('Non ci sono doppioni.')).toBeVisible();
});

test('degli amici si dice se hanno la stessa edizione; un’altra si può avere lo stesso', async ({
  page,
  sito,
}) => {
  const diBea = { ...FARO, creatoDa: 'bea', lettura: {}, diBea: { voto: 5 } };
  delete (diBea as Partial<LibroFinto>).lettura;
  const uguale: LibroFinto = { ...diBea, id: idCopia(FARO.id, 'bea') };
  const altra: LibroFinto = { ...diBea, id: 'verdi-il-faro-di-carta-dddddd', editore: 'Altri' };
  await apriLibreria(page, sito, [FARO, uguale, altra], { rotta: `#/libri/${FARO.id}` });
  const chi = page.getByRole('region', { name: 'Chi altro ce l’ha' });
  await expect(chi).toContainText('La stessa edizione');
  await expect(chi).toContainText('Un’altra edizione: Altri, Le lanterne, 1994');
  // I libri di Bea non sono doppioni miei.
  await vai(page, '#/amici');
  await expect(page.locator('.amici li')).toHaveText([
    'Bea2 libri, 2 in comune con te (1 in un’altra edizione)',
  ]);

  await vai(page, `#/libri/${altra.id}`);
  await expect(page.getByRole('link', { name: 'Hai un’altra edizione' })).toBeVisible();
  await pulsante(page, 'Anch’io: Il faro di carta').click();
  await pulsante(page, 'Voglio leggerlo').click();
  await expect(page.getByText(/^Aggiunto ai tuoi libri/)).toBeVisible();
  await vai(page, `#/libri/${uguale.id}`);
  await expect(page.getByRole('link', { name: 'Ce l’hai già' })).toBeVisible();
  await expect(pulsante(page, 'Anch’io: Il faro di carta')).toHaveCount(0);
});
