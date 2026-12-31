import { readFile } from 'node:fs/promises';
import type { Browser, Page } from '@playwright/test';
import { profiliDiPrima } from '../src/sync/dispositivoDiProva';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, LIBRI, type LibroFinto } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

// «La tua libreria» in Impostazioni: copia, ripristino, cancellazione di tutto.

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const IMPOSTAZIONI = '#/impostazioni';
const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const sezione = (pagina: Page) => pagina.getByRole('region', { name: 'La tua libreria' });
const vai = (pagina: Page, rotta: string) =>
  pagina.evaluate((r) => {
    window.location.hash = r;
  }, rotta);

async function salvaCopia(pagina: Page) {
  const attesa = pagina.waitForEvent('download');
  await sezione(pagina).getByRole('button', { name: 'Salva una copia (.zip)' }).click();
  const scaricato = await attesa;
  expect(scaricato.suggestedFilename()).toMatch(/^goodlibrary-anna-\d{4}-\d\d-\d\d\.zip$/);
  await expect(sezione(pagina).getByText('Copia salvata.')).toBeVisible();
  return readFile(await scaricato.path());
}

async function ripristina(pagina: Page, copia: Buffer) {
  const attesa = pagina.waitForEvent('filechooser');
  await pulsante(pagina, 'Ripristina da una copia').click();
  const file = { name: 'copia.zip', mimeType: 'application/zip', buffer: copia };
  await (await attesa).setFiles(file);
}

/**
 * Quanto aspettare un invio. Una modifica fatta mentre un aggiornamento sta finendo parte dopo 15
 * secondi (`DOPO_UN_INVIO`), non dopo 3.
 */
const INVIO = 25_000;

async function cancella(pagina: Page, quanti: number) {
  await pulsante(pagina, 'Cancella la mia libreria').click();
  const finestra = pagina.getByRole('dialog', { name: 'Cancellare la tua libreria?' });
  await expect(finestra).toContainText(quanti === 1 ? 'È un libro' : `Sono ${quanti} libri`);
  await expect(finestra).toContainText('restano nella cronologia');
  const conferma = finestra.getByRole('button', { name: /^Cancella (il libro|\d+ libri)$/ });
  await expect(conferma).toBeDisabled();
  await finestra.getByLabel('Per confermare scrivi CANCELLA').fill('CANCELLA');
  await conferma.click();
  await expect(finestra).toBeHidden();
}

test('cancella tutto, annulla, e ripristina da una copia', async ({ page, sito }) => {
  const errori: string[] = [];
  page.on('pageerror', (errore) => errori.push(String(errore)));
  await apriLibreria(page, sito, LIBRI, { rotta: IMPOSTAZIONI });
  const copia = await salvaCopia(page);

  // Dalla finestra si può salvare una copia, e uscire senza cancellare.
  await pulsante(page, 'Cancella la mia libreria').click();
  const finestra = page.getByRole('dialog');
  await expect(finestra).toContainText('con 4 letture');
  const attesa = page.waitForEvent('download');
  await finestra.getByRole('button', { name: 'Salva una copia (.zip)' }).click();
  await attesa;
  await finestra.getByLabel('Per confermare scrivi CANCELLA').fill('cancell');
  await expect(finestra.getByRole('button', { name: 'Cancella 5 libri' })).toBeDisabled();
  await finestra.getByRole('button', { name: 'Non cancellare' }).click();

  await cancella(page, 5);
  await expect(sezione(page)).toContainText('Hai cancellato i tuoi 5 libri.');
  await expect(pulsante(page, 'Cancella la mia libreria')).toHaveCount(0);
  await vai(page, '#/libri');
  await expect(page.getByText('Non c’è ancora nessun libro.')).toBeVisible();

  // L'annullamento resta a disposizione anche dopo aver girato per l'app.
  await vai(page, IMPOSTAZIONI);
  await pulsante(page, 'Annulla la cancellazione').click();
  await expect(pulsante(page, 'Annulla la cancellazione')).toHaveCount(0);
  await vai(page, '#/libri');
  await expect(page.getByRole('link', { name: /Il faro di carta/ }).first()).toBeVisible();

  await vai(page, IMPOSTAZIONI);
  await cancella(page, 5);
  await page.reload();
  // L'app è stata chiusa: resta la copia.
  await expect(sezione(page)).toBeVisible();
  await expect(pulsante(page, 'Annulla la cancellazione')).toHaveCount(0);
  await ripristina(page, copia);
  await expect(sezione(page)).toContainText('Rimessi al loro posto 5 libri e 4 letture.');
  await vai(page, '#/libri/verdi-il-faro-di-carta-aaaaaa');
  await expect(page.getByRole('heading', { name: 'Il faro di carta' })).toBeVisible();
  await expect(page.locator('main img').first()).toBeVisible();
  expect(errori).toEqual([]);
});

test('ripristinando, su ciò che è diverso si sceglie', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: IMPOSTAZIONI });
  const copia = await salvaCopia(page);
  await ripristina(page, copia);
  await expect(sezione(page)).toContainText('Non mancava nulla.');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Intanto la libreria cambia: un editore, un voto, una copertina, e un libro manca.
  const [faro, neve, parola, , mare] = LIBRI as [
    LibroFinto,
    LibroFinto,
    LibroFinto,
    LibroFinto,
    LibroFinto,
  ];
  const cambiati: LibroFinto[] = [
    { ...faro, editore: 'Carta Nuova' },
    { ...neve, foto: ['#1d5c63'] },
    { ...parola, lettura: { ...parola.lettura, voto: 5 } },
    mare,
  ];
  await page.evaluate(async () => {
    await new Promise((fatto) => {
      const apertura = indexedDB.open('goodlibrary');
      apertura.onsuccess = () => {
        const db = apertura.result;
        const tabelle = ['libri', 'letture', 'copertine'];
        const t = db.transaction(tabelle, 'readwrite');
        for (const nome of tabelle) t.objectStore(nome).clear();
        t.oncomplete = () => {
          db.close();
          fatto(null);
        };
      };
    });
  });
  await apriLibreria(page, sito, cambiati, { rotta: IMPOSTAZIONI });
  await ripristina(page, copia);
  const finestra = page.getByRole('dialog', { name: 'Che cosa tieni?' });
  await expect(finestra).toContainText('Questi 3 invece ci sono già');
  const voce = (nome: string) => finestra.getByRole('group', { name: nome });
  await expect(voce('«Il faro di carta»')).toContainText('Editore: Carta Nuova');
  await expect(voce('«Il faro di carta»')).toContainText('Editore: Edizioni del Molo');
  await expect(voce('«Quello che resta della neve»').getByRole('img')).toHaveCount(2);
  for (const nome of ['«Il faro di carta»', '«Quello che resta della neve»']) {
    await expect(voce(nome).getByRole('radio', { name: /Com’è ora/ })).toBeChecked();
    await voce(nome)
      .getByRole('radio', { name: /Dalla copia/ })
      .check();
  }
  await expect(voce('La tua lettura di «Precipitevolissimevolmente»')).toContainText('Voto: 3');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await finestra.getByRole('button', { name: 'Conferma' }).click();
  await expect(finestra).toHaveCount(0);
  await expect(sezione(page)).toContainText('2 voci prese dalla copia');
  await expect(sezione(page)).toContainText('Una voce diversa è rimasta com’è ora');
  await vai(page, '#/libri/verdi-il-faro-di-carta-aaaaaa');
  await expect(page.getByText('Edizioni del Molo')).toBeVisible();

  await vai(page, IMPOSTAZIONI);
  await ripristina(page, Buffer.from('non sono uno zip'));
  await expect(page.getByRole('alert')).toContainText('non è una copia di GoodLibrary');
});

async function dispositivo(browser: Browser, finto: GitHubFinto, sito: Sito) {
  const contesto = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 390, height: 844 },
  });
  const rete = await collegaRete(contesto, finto);
  const pagina = await contesto.newPage();
  await entra(pagina, sito, finto.invita({ login: 'anna' }));
  return { pagina, rete };
}
const aggiorna = async (pagina: Page) => {
  await vai(pagina, IMPOSTAZIONI);
  await pulsante(pagina, 'Aggiorna ora').click();
};

test('un dispositivo rimasto offline chiede, e non fa tornare i libri di nascosto', async ({
  browser,
  sito,
}) => {
  test.setTimeout(90_000);
  const finto = new GitHubFinto();
  finto.scriviAMano({
    ...profiliDiPrima('anna'),
    ...Object.fromEntries(
      ['Il faro di carta', 'Mare interno'].map((titolo, i) => {
        const id = `libro-${i}aaaaa`;
        const libro = { schema: 1, id, titolo, creatoDa: 'anna' };
        return [`libri/${id}.json`, JSON.stringify(libro)];
      }),
    ),
  });
  const libri = () => Object.keys(finto.file).filter((percorso) => percorso.startsWith('libri/'));
  const { pagina: telefono } = await dispositivo(browser, finto, sito);
  const { pagina: computer, rete } = await dispositivo(browser, finto, sito);

  // Offline, sul computer si segna una lettura.
  rete.attiva = false;
  await vai(computer, '#/libri/libro-0aaaaa');
  await pulsante(computer, 'Segna a che punto sei').click();
  await pulsante(computer, 'Salva la lettura').click();
  await expect(pulsante(computer, 'Salva la lettura')).toHaveCount(0);
  await vai(computer, IMPOSTAZIONI);
  await expect(indicatore(computer)).toContainText('da inviare');

  const commit = finto.cronologia.length;
  await cancella(telefono, 2);
  await expect(indicatore(telefono)).toHaveText('Aggiornato', { timeout: INVIO });
  await expect.poll(libri, { timeout: INVIO }).toEqual([]);
  expect(finto.cronologia.length).toBe(commit + 1);

  rete.attiva = true;
  await aggiorna(computer);
  await expect(indicatore(computer)).toHaveText('1 scelta da fare');
  expect(libri()).toEqual([]);
  await indicatore(computer).click();
  await expect(computer.getByText('modifiche non ancora inviate a questo libro')).toBeVisible();
  await pulsante(computer, 'Tieni «Il faro di carta»').click();
  await expect(computer.getByText('Non c’è nulla da decidere.')).toBeVisible();
  await expect.poll(libri, { timeout: INVIO }).toEqual(['libri/libro-0aaaaa.json']);

  // L'annullamento dal telefono riporta anche l'altro, senza doppioni.
  await vai(telefono, IMPOSTAZIONI);
  await pulsante(telefono, 'Annulla la cancellazione').click();
  await expect.poll(() => libri().length, { timeout: INVIO }).toBe(2);
  await expect(indicatore(telefono)).toHaveText('Aggiornato', { timeout: INVIO });
});
