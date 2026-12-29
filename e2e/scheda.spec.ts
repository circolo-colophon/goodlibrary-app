import type { Page } from '@playwright/test';
import { apriLibreria, idCopia, LIBRI, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const FARO = 'verdi-il-faro-di-carta-aaaaaa';
const MARE = 'senza-autore-eeeeee';
const CONDIVISI: LibroFinto[] = LIBRI.map((libro) =>
  libro.id === FARO ? { ...libro, diBea: { stato: 'letto', voto: 5 } } : libro,
);

const pulsante = (pagina: Page, name: string | RegExp) => pagina.getByRole('button', { name });
const lettura = (pagina: Page) => pagina.getByRole('region', { name: 'La tua lettura' });
const data = (pagina: Page, nome: string) => pagina.getByRole('group', { name: nome });

/** Le righe vive di una tabella, come stanno nell'archivio. */
const righe = (pagina: Page, tabella: 'libri' | 'letture' | 'copertine') =>
  pagina.evaluate(async (nome) => {
    const db = await new Promise<IDBDatabase>((fatto) => {
      const apertura = indexedDB.open('goodlibrary');
      apertura.onsuccess = () => fatto(apertura.result);
    });
    const tutte = await new Promise<{ cancellato: boolean; id: string; dati: unknown }[]>((f) => {
      const letta = db.transaction(nome).objectStore(nome).getAll();
      letta.onsuccess = () => f(letta.result);
    });
    db.close();
    return tutte
      .filter((r) => !r.cancellato)
      .map((r) => ({ id: r.id, ...(nome === 'copertine' ? {} : (r.dati as object)) }));
  }, tabella) as Promise<Record<string, unknown>[]>;
const libro = async (pagina: Page, id: string) =>
  (await righe(pagina, 'libri')).find((r) => r.id === id);
const mia = async (pagina: Page, id: string) =>
  (await righe(pagina, 'letture')).find((r) => r.libroId === id && r.utente === 'anna');

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`${aspetto}: dalla libreria alla scheda, si correggono i dati del libro`, async ({
    page,
    sito,
  }) => {
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await apriLibreria(page, sito, CONDIVISI);
    await page.getByRole('link', { name: 'Apri la scheda' }).first().click();
    await expect(page.getByText(/^Modificato|^Aggiunto/)).toHaveText(/^Aggiunto il 1º gennaio/);

    await pulsante(page, 'Modifica i dati').click();
    await expect(page.getByRole('heading', { name: 'Modifica i dati' })).toBeFocused();
    const campo = (nome: RegExp) => page.getByLabel(nome);
    await expect(campo(/^Titolo obbligatorio/)).toHaveValue('Il faro di carta');
    await campo(/^Titolo obbligatorio/).fill('');
    await campo(/^Anno di questa edizione/).fill('94');
    await pulsante(page, 'Salva le modifiche').click();
    await expect(campo(/^Titolo obbligatorio/)).toBeFocused();
    await expect(page.getByText('Scrivi un anno di quattro cifre')).toBeVisible();
    expect(await libro(page, FARO)).toMatchObject({ titolo: 'Il faro di carta' });

    await campo(/^Titolo obbligatorio/).fill('Il faro di cartone');
    await campo(/^Autori/).fill('Anna Verdi, Łucja Nowak');
    await campo(/^Anno di questa edizione/).fill('1995');
    await campo(/^Editore/).fill('');
    await pulsante(page, 'Salva le modifiche').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Il faro di cartone');
    await expect(page.getByRole('heading', { name: 'Dati del libro' })).toBeFocused();
    await expect(page.getByText(/^Modificato il \d/)).toBeVisible();
    expect(await libro(page, FARO)).toMatchObject({
      titolo: 'Il faro di cartone',
      autori: ['Anna Verdi', 'Łucja Nowak'],
      annoEdizione: 1995,
      editore: null,
      pagine: 320,
      copertina: true,
      modificatoDa: 'anna',
    });
  });
}

test('salvare senza cambiare nulla non segna una modifica', async ({ page, sito }) => {
  const mare = {
    ...LIBRI[4],
    id: MARE,
    titolo: 'Mare',
    modificatoIl: '2026-02-03T10:00:00Z',
  };
  await apriLibreria(page, sito, [mare], { rotta: `#/libri/${MARE}` });
  await expect(page.getByText('Modificato il 3 febbraio 2026')).toBeVisible();
  const prima = await libro(page, MARE);
  await pulsante(page, 'Modifica i dati').click();
  await pulsante(page, 'Salva le modifiche').click();
  await expect(page.getByText('Modificato il 3 febbraio 2026')).toBeVisible();
  expect(await libro(page, MARE)).toEqual(prima);
});

test('un libro già inserito si segna come letto, con date anche parziali e voto', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, CONDIVISI, { rotta: `#/libri/${MARE}` });
  await expect(lettura(page)).toContainText('Non hai ancora segnato questo libro.');
  await pulsante(page, 'Segna a che punto sei').click();
  await expect(data(page, 'Iniziato')).toHaveCount(0);
  await page.getByLabel('A che punto sei').selectOption('Letto');
  // Letto chissà quando: nessuna data proposta.
  await expect(data(page, 'Finito').getByLabel('Anno')).toHaveValue('');
  await data(page, 'Iniziato').getByLabel('Anno').fill('2025');
  await data(page, 'Iniziato').getByLabel('Mese').selectOption('marzo');
  await data(page, 'Finito').getByLabel('Anno').fill('2024');
  await page.getByRole('radio', { name: '4,5 su 5' }).check();
  await pulsante(page, 'Salva la lettura').click();
  await expect(page.getByText('La fine viene prima dell’inizio.')).toBeVisible();
  expect(await mia(page, MARE)).toBeUndefined();
  await data(page, 'Finito').getByLabel('Anno').fill('2025');
  await pulsante(page, 'Salva la lettura').click();
  await expect(lettura(page)).toContainText(
    'Letto, iniziato: marzo 2025, finito: 2025, voto 4,5 su 5',
  );
  expect(await mia(page, MARE)).toMatchObject({
    stato: 'letto',
    inizio: '2025-03',
    fine: '2025',
    voto: 4.5,
  });
});

test('finire o riportare indietro una lettura; recensione ed etichette restano', async ({
  page,
  sito,
}) => {
  const libri = [
    {
      ...CONDIVISI[0],
      id: FARO,
      titolo: 'Il faro di carta',
      lettura: {
        stato: 'in-lettura',
        inizio: '2026-01-02',
        recensione: 'Bello.',
        etichette: ['x'],
      },
    } satisfies LibroFinto,
  ];
  await apriLibreria(page, sito, libri, { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Modifica la lettura').click();
  await page.getByLabel('A che punto sei').selectOption('Letto');
  const oggi = await page.evaluate(() => new Date().toLocaleDateString('sv'));
  await expect(data(page, 'Finito').getByLabel('Anno')).toHaveValue(oggi.slice(0, 4));
  await pulsante(page, 'Salva la lettura').click();
  await expect(lettura(page)).toContainText('iniziato: 2 gennaio 2026');
  const resto = { recensione: 'Bello.', etichette: ['x'] };
  expect(await mia(page, FARO)).toMatchObject({ stato: 'letto', fine: oggi, ...resto });

  await pulsante(page, 'Modifica la lettura').click();
  await page.getByLabel('A che punto sei').selectOption('Da leggere');
  await pulsante(page, 'Salva la lettura').click();
  await expect(lettura(page).getByRole('paragraph').first()).toHaveText('Da leggere');
  const vuote = { stato: 'da-leggere', inizio: null, fine: null };
  expect(await mia(page, FARO)).toMatchObject({ ...vuote, ...resto });
});

test('un mio libro si cancella con conferma, e si può annullare', async ({ page, sito }) => {
  const id = 'cadorin-quello-che-resta-bbbbbb';
  await apriLibreria(page, sito, CONDIVISI, { rotta: `#/libri/${id}` });
  const prima = [(await libro(page, id)) ?? {}, (await mia(page, id)) ?? {}];
  await pulsante(page, 'Cancella il libro').click();
  await expect(page.getByText(/dalla tua libreria\? Sparisce anche/)).toBeVisible();
  await pulsante(page, 'Annulla').click();
  expect(await libro(page, id)).toBeDefined();
  await pulsante(page, 'Cancella il libro').click();
  await pulsante(page, 'Sì, cancella').click();
  await expect(page.getByRole('heading', { name: 'Libro cancellato' })).toBeVisible();
  expect([await libro(page, id), await mia(page, id)]).toEqual([undefined, undefined]);
  expect((await righe(page, 'copertine')).map((r) => r.id)).not.toContain(id);

  // Si può annullare anche tornando dalla libreria.
  await page.getByRole('link', { name: 'Torna alla libreria' }).click();
  await expect(page.locator('.tessera')).toHaveCount(4);
  await page.goBack();
  await pulsante(page, 'Annulla la cancellazione').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quello che resta della neve');
  expect([await libro(page, id), await mia(page, id)]).toMatchObject(prima);
  expect((await righe(page, 'copertine')).map((r) => r.id)).toContain(id);
});

test('cancellare il mio non tocca quello di un’amica, e viceversa si può rifare', async ({
  page,
  sito,
}) => {
  const suo = idCopia(FARO, 'bea');
  await apriLibreria(page, sito, CONDIVISI, { rotta: `#/libri/${FARO}` });
  await expect(page.getByRole('region', { name: 'Chi altro ce l’ha' })).toContainText('Bea');
  const diBea = async () => [
    await libro(page, suo),
    (await righe(page, 'letture')).filter((r) => r.utente === 'bea'),
  ];
  const prima = await diBea();
  await pulsante(page, 'Cancella il libro').click();
  await pulsante(page, 'Sì, cancella').click();
  await expect(page.getByRole('heading', { name: 'Libro cancellato' })).toBeVisible();
  expect(await libro(page, FARO)).toBeUndefined();
  expect(await diBea()).toEqual(prima);
  expect((await righe(page, 'copertine')).map((r) => r.id)).toContain(suo);
  await page.goto(`${sito.url}#/libri/${suo}`);
  await expect(pulsante(page, /^Anch’io/)).toBeVisible();
});
