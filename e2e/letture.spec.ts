import type { Page } from '@playwright/test';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, LIBRI, type LibroFinto } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const FARO = 'verdi-il-faro-di-carta-aaaaaa';
const con = (campi: Partial<LibroFinto>): LibroFinto[] =>
  LIBRI.map((libro) => (libro.id === FARO ? { ...libro, ...campi } : libro));

const pulsante = (pagina: Page, name: string | RegExp) =>
  pagina.getByRole('button', { name, exact: typeof name === 'string' });
const mia = (pagina: Page) => pagina.getByRole('region', { name: 'La tua lettura' });
const campoRecensione = (pagina: Page) => pagina.getByLabel('La tua recensione');
const spoiler = (pagina: Page) => pagina.getByRole('checkbox', { name: /^Contiene spoiler/ });

/** I libri che Anna possiede, come stanno nell'archivio. */
const copieSalvate = (pagina: Page) =>
  pagina.evaluate(async () => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((f) => {
        richiesta.onsuccess = () => f(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const voce = await attendi(db.transaction('utenti').objectStore('utenti').get('anna'));
    db.close();
    return voce.dati.copie as string[];
  });

test('la recensione si salva da sola, rispetta gli a capo e non è mai HTML', async ({
  page,
  sito,
}) => {
  const errori: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errori.push(m.text()));
  page.on('dialog', (d) => {
    errori.push(d.message());
    void d.dismiss();
  });
  const letto = { stato: 'letto', fine: '2026-01-02' } as const;
  await apriLibreria(page, sito, con({ lettura: letto }), { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Scrivi una recensione').click();
  await expect(campoRecensione(page)).toBeFocused();
  const testo =
    'Bello.\n\n<script>alert(1)</script> <b>davvero</b>\n<img src=x onerror="alert(2)"> & fine';
  await campoRecensione(page).fill(testo);
  await expect(page.getByText('Salvata.')).toBeVisible();

  // Senza toccare «Fatto»: il testo c'è già.
  await page.reload();
  const recensione = page.locator('.recensione');
  await expect(recensione).toBeVisible();
  expect(await recensione.evaluate((n) => n.textContent)).toBe(testo);
  expect(await recensione.locator('*').count()).toBe(0);
  const righe = await recensione.evaluate((n) => {
    const zona = document.createRange();
    zona.selectNodeContents(n);
    return new Set([...zona.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(righe).toBeGreaterThanOrEqual(3);

  // Chi scrive e cambia subito pagina non perde le ultime parole.
  await pulsante(page, 'Modifica la recensione').press('Enter');
  await campoRecensione(page).fill('Ripensandoci, bellissimo.');
  await page.evaluate(() => {
    location.hash = '#/diario';
  });
  await expect(page.getByRole('heading', { name: 'Diario', level: 1 })).toBeVisible();
  await page.goBack();
  await expect(recensione).toHaveText('Ripensandoci, bellissimo.');
  await pulsante(page, 'Modifica la recensione').press('Enter');
  await pulsante(page, 'Fatto').press('Enter');
  await expect(pulsante(page, 'Modifica la recensione')).toBeFocused();
  // La rete qui manca apposta.
  const attesi = /^Service worker non registrato|^Failed to load resource/;
  expect(errori.filter((e) => !attesi.test(e))).toEqual([]);
});

test('la recensione di un amico con spoiler resta coperta finché non si tocca', async ({
  page,
  sito,
}) => {
  const diBea = {
    stato: 'letto',
    voto: 4,
    recensione: 'Il guardiano era morto da anni.',
    spoiler: true,
    etichette: ['mare'],
  } as const;
  const libri = con({ diBea: { ...diBea, etichette: ['mare'] } });
  await apriLibreria(page, sito, libri, { rotta: `#/libri/${FARO}` });
  const bea = page.getByRole('region', { name: 'Bea', exact: true });
  await expect(bea).toContainText('Letto, voto 4 su 5');
  await expect(bea.getByRole('listitem')).toHaveText('mare');
  await expect(page.getByText('guardiano')).toHaveCount(0);
  await expect(bea.getByRole('button', { name: /^Modifica/ })).toHaveCount(0);
  await bea.getByRole('button', { name: /^Contiene spoiler/ }).press('Enter');
  await expect(bea.getByText('Il guardiano era morto da anni.')).toBeFocused();
});

test('riletture: dalla più recente, ognuna con date, etichette e recensione sue', async ({
  page,
  sito,
}) => {
  const prima = { stato: 'letto', fine: '2019', voto: 3, etichette: ['da rileggere'] } as const;
  const libri = con({ lettura: { ...prima, etichette: ['da rileggere'] } });
  await apriLibreria(page, sito, libri, { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Aggiungi una rilettura').click();
  await expect(page.getByLabel('A che punto sei')).toHaveValue('in-lettura');
  const oggi = await page.evaluate(() => new Date().getFullYear().toString());
  const inizio = page.getByRole('group', { name: 'Iniziato' });
  await expect(inizio.getByLabel('Anno')).toHaveValue(oggi);
  // Un'etichetta già usata si completa.
  await page.getByRole('textbox', { name: /^Etichette/ }).fill('in vacanza, da ri');
  await pulsante(page, 'da rileggere').click();
  await expect(page.getByRole('textbox', { name: /^Etichette/ })).toHaveValue(
    'in vacanza, da rileggere',
  );
  await pulsante(page, 'Salva la lettura').click();
  await expect(mia(page).getByRole('heading', { level: 3 })).toHaveText([
    'Seconda lettura',
    'Prima lettura',
  ]);
  await expect(mia(page).locator('.riga-lettura').first()).toContainText('In lettura');
  await expect(mia(page).locator('.riga-lettura').first().getByRole('listitem')).toHaveText([
    'in vacanza',
    'da rileggere',
  ]);

  // Una lettura ancora più vecchia, ricordata dopo, va al suo posto.
  await pulsante(page, 'Aggiungi una rilettura').click();
  await page.getByLabel('A che punto sei').selectOption('Letto');
  for (const [nome, anno] of [
    ['Iniziato', ''],
    ['Finito', '2008'],
  ] as const) {
    const data = page.getByRole('group', { name: nome });
    await data.getByLabel('Giorno').fill('');
    await data.getByLabel('Mese').selectOption('');
    await data.getByLabel('Anno').fill(anno);
  }
  await pulsante(page, 'Salva la lettura').click();
  await expect(mia(page).locator('.riga-lettura > p')).toHaveText([
    /^In lettura/,
    'Letto, finito: 2019, voto 3 su 5',
    'Letto, finito: 2008',
  ]);
  // In libreria conta quella in corso, e il libro resta tra i letti.
  await page.goto(`${sito.url}#/libri`);
  await expect(page.getByText('Il faro di carta').first()).toBeVisible();
  await expect(pulsante(page, /^In lettura/)).toBeVisible();
});

test('"Ne ho una copia" si segna e si toglie, e si vede chi altro ce l’ha', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  const copie = page.getByRole('region', { name: 'Chi ce l’ha' });
  const casella = copie.getByRole('checkbox', { name: 'Ne ho una copia' });
  await expect(copie).toContainText('Nessun amico ha segnato');
  await casella.click();
  await expect(casella).toBeChecked();
  await expect.poll(() => copieSalvate(page)).toEqual([FARO]);
  await page.reload();
  await expect(casella).toBeChecked();
  await casella.click();
  await expect(casella).not.toBeChecked();
  await expect.poll(() => copieSalvate(page)).toEqual([]);
});

test('aggiungo, inizio, finisco, voto e recensisco: arriva tutto su un secondo dispositivo', async ({
  page,
  context,
  browser,
  sito,
}) => {
  test.setTimeout(60_000);
  const finto = new GitHubFinto();
  await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'anna' }));
  await page.goto(`${sito.url}#/aggiungi`);
  await pulsante(page, 'Scrivi i dati a mano').click();
  await page.getByLabel(/^Titolo( obbligatorio)?$/).fill('La neve tace');
  await pulsante(page, 'Salva in libreria').click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
  await expect.poll(() => Object.keys(finto.file).join(), { timeout: 15_000 }).toContain('neve');
  const id = /libri\/(.*)\.json/.exec(Object.keys(finto.file).join('\n'))?.[1] ?? '';

  await page.goto(`${sito.url}#/libri/${id}`);
  await pulsante(page, 'Segna a che punto sei').click();
  await page.getByLabel('A che punto sei').selectOption('In lettura');
  await pulsante(page, 'Salva la lettura').click();
  await expect(mia(page)).toContainText('In lettura, iniziato');
  await pulsante(page, 'Modifica la lettura').click();
  await page.getByLabel('A che punto sei').selectOption('Letto');
  await page.getByRole('radio', { name: '4,5 su 5' }).check();
  await page.getByRole('textbox', { name: /^Etichette/ }).fill('inverno');
  await pulsante(page, 'Salva la lettura').click();
  await page.getByRole('checkbox', { name: 'Ne ho una copia' }).check();
  await expect(indicatore(page)).toHaveText('Aggiornato', { timeout: 15_000 });

  // Si scrive a pezzi, con pause più lunghe di quelle che di solito fanno partire l'invio.
  const commit = finto.cronologia.length;
  await pulsante(page, 'Scrivi una recensione').click();
  for (const pezzo of ['Freddo', ' e silenzio.', '\nIl finale sorprende.']) {
    await campoRecensione(page).pressSequentially(pezzo);
    await expect(page.getByText('Salvata.')).toBeVisible();
    await page.waitForTimeout(3_500);
  }
  await spoiler(page).check();
  expect(finto.cronologia).toHaveLength(commit);
  await pulsante(page, 'Fatto').click();
  await expect(indicatore(page)).toHaveText('Aggiornato', { timeout: 15_000 });
  expect(finto.cronologia).toHaveLength(commit + 1);
  expect(finto.cronologia[0]).toBe('aggiorna una lettura di "La neve tace"');

  const apri = async (login: string) => {
    const altro = await browser.newContext({ serviceWorkers: 'block', locale: 'it-IT' });
    await collegaRete(altro, finto);
    const pagina = await altro.newPage();
    await entra(pagina, sito, finto.invita({ login }));
    await pagina.goto(`${sito.url}#/libri/${id}`);
    return pagina;
  };
  const [secondo, diBea] = await Promise.all([apri('anna'), apri('bea')]);
  await expect(mia(secondo).locator('.riga-lettura > p').first()).toHaveText(
    /^Letto, iniziato: .+, finito: .+, voto 4,5 su 5$/,
  );
  await expect(mia(secondo).getByRole('listitem')).toHaveText('inverno');
  expect(await secondo.locator('.recensione').evaluate((n) => n.textContent)).toBe(
    'Freddo e silenzio.\nIl finale sorprende.',
  );
  await expect(secondo.getByRole('checkbox', { name: 'Ne ho una copia' })).toBeChecked();

  await expect(diBea.getByText('Ne ha una copia anna.')).toBeVisible();
  await expect(diBea.getByText('Freddo')).toHaveCount(0);
  await diBea.getByRole('button', { name: /^Contiene spoiler/ }).click();
  await expect(diBea.getByText('Freddo e silenzio.')).toBeVisible();
  await Promise.all([secondo.context().close(), diBea.context().close()]);
});
