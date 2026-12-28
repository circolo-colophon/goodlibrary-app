import { readFile } from 'node:fs/promises';
import type { BrowserContext, Page } from '@playwright/test';
import { GitHubFinto } from '../src/sync/githubFinto';
import { expect, type Sito, test } from './sito';

// In WebKit le richieste di una pagina con un service worker attivo sfuggono a `route` e andrebbero
// al vero GitHub. Qui il service worker non serve, tranne nell'ultimo test, solo per Chromium.
test.use({ serviceWorkers: 'block' });

/** Collega un "dispositivo" al GitHub simulato. La CSP e le regole del browser restano quelle vere. */
async function collegaRete(contesto: BrowserContext, finto: GitHubFinto) {
  const rete = { attiva: true, richieste: [] as { pagina: Page; metodo: string; url: string }[] };
  await contesto.route('https://api.github.com/**', async (rotta) => {
    const richiesta = rotta.request();
    if (!rete.attiva) return rotta.abort('internetdisconnected');
    rete.richieste.push({
      pagina: richiesta.frame().page(),
      metodo: richiesta.method(),
      url: richiesta.url(),
    });
    const { authorization = '' } = await richiesta.allHeaders();
    const corpo = richiesta.postData();
    const risposta = await finto.fetch(
      new Request(richiesta.url(), {
        method: richiesta.method(),
        headers: { authorization },
        ...(corpo ? { body: corpo } : {}),
      }),
    );
    await rotta.fulfill({
      status: risposta.status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: await risposta.text(),
    });
  });
  return rete;
}

async function entra(pagina: Page, sito: Sito, token: string) {
  await pagina.goto(`${sito.url}#/impostazioni`);
  await pagina.getByLabel('Token', { exact: true }).fill(token);
  await pagina.getByRole('button', { name: 'Collega', exact: true }).click();
  await expect(pagina.getByText('Collegato come')).toBeVisible();
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
}

const indicatore = (pagina: Page) => pagina.locator('.indicatore');
const scheda = (pagina: Page, titolo: string) =>
  pagina.getByRole('region', { name: titolo, exact: true });

async function aggiungi(pagina: Page, titolo: string, foto?: Buffer) {
  await pagina.getByText('Aggiungi un libro').click();
  const modulo = pagina.locator('details[open] form');
  await modulo.getByLabel('Titolo').fill(titolo);
  if (foto) {
    const file = { name: 'foto.png', mimeType: 'image/png', buffer: foto };
    await modulo.getByLabel('Copertina').setInputFiles(file);
  }
  await modulo.getByRole('button', { name: 'Salva' }).click();
  await expect(scheda(pagina, titolo)).toBeVisible();
}

/** Come quando si riapre l'app dopo averla lasciata in secondo piano. */
const tornaInPrimoPiano = (pagina: Page) =>
  pagina.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

const apriProva = (pagina: Page) => pagina.goto(pagina.url().replace(/#.*/, '#/prova-sync'));

test('un token sbagliato dice perché, uno giusto collega e non lascia tracce', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  const rete = await collegaRete(context, finto);
  const console: string[] = [];
  page.on('console', (m) => console.push(m.text()));
  page.on('pageerror', (e) => console.push(String(e)));
  await page.goto(sito.url);
  await expect(indicatore(page)).toHaveText('Non collegato');
  await indicatore(page).click();

  const campo = page.getByLabel('Token', { exact: true });
  const collega = page.getByRole('button', { name: 'Collega', exact: true });
  const errore = page.getByRole('alert');
  await campo.fill('ghp_vecchiotipo');
  await collega.click();
  await expect(errore).toContainText('github_pat_');
  expect(rete.richieste).toEqual([]);

  await campo.fill(`github_pat_${'z'.repeat(40)}`);
  await collega.click();
  await expect(errore).toContainText('sbagliato, scaduto o revocato');

  await campo.fill(finto.invita({ login: 'fuori', accesso: 'nessuno' }));
  await collega.click();
  await expect(errore).toContainText('attesa di approvazione');

  const token = finto.invita({ login: 'Anna' });
  finto.privata = false;
  await campo.fill(token);
  await collega.click();
  await expect(errore).toContainText('è pubblica');
  finto.privata = true;
  await collega.click();
  await expect(page.getByText('Collegato come anna')).toBeVisible();
  await expect(indicatore(page)).toHaveText('Aggiornato');

  const salvato = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((fatto) => {
        const apertura = indexedDB.open('goodlibrary');
        apertura.onsuccess = () => fatto(apertura.result);
      });
      const righe = await new Promise<unknown[]>((fatto) => {
        const lettura = db.transaction('meta').objectStore('meta').getAll();
        lettura.onsuccess = () => fatto(lettura.result);
      });
      db.close();
      return JSON.stringify(righe);
    });
  expect(await salvato()).toContain(token);
  const altrove = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  const tracce = [page.url(), await page.content(), altrove, ...console, ...finto.traffico];
  for (const testo of tracce) expect(testo).not.toContain(token);

  await page.getByRole('button', { name: 'Scollega', exact: true }).click();
  await page.getByRole('button', { name: 'Sì, scollega' }).click();
  await expect(indicatore(page)).toHaveText('Non collegato');
  expect(await salvato()).not.toContain(token);
});

test('un libro con copertina passa da un dispositivo all’altro, e viceversa', async ({
  browser,
  context,
  page: telefono,
  sito,
}) => {
  const finto = new GitHubFinto();
  const errori: string[] = [];
  const altro = await browser.newContext({ serviceWorkers: 'block' });
  const computer = await altro.newPage();
  for (const pagina of [telefono, computer]) {
    pagina.on('console', (m) => {
      const altro = !/service worker/i.test(m.text());
      if (m.type() === 'error' && altro) errori.push(m.text());
    });
    pagina.on('pageerror', (e) => errori.push(e.message));
  }
  await collegaRete(context, finto);
  const rete = await collegaRete(altro, finto);
  await entra(telefono, sito, finto.invita({ login: 'anna' }));
  await entra(computer, sito, finto.invita({ login: 'bruno' }));

  await apriProva(telefono);
  const foto = await readFile('public/icone/icona-192.png');
  await aggiungi(telefono, 'Il faro di carta', foto);
  // Parte da solo pochi secondi dopo la modifica.
  await expect(indicatore(telefono)).toHaveText('1 modifica da inviare');
  await expect(indicatore(telefono)).toHaveText('Aggiornato', { timeout: 10_000 });
  expect(finto.cronologia[0]).toBe('aggiunge "Il faro di carta"');

  // Senza aprire la pagina dei libri la copertina non si scarica.
  rete.richieste.length = 0;
  await tornaInPrimoPiano(computer);
  await expect.poll(() => rete.richieste.filter((r) => r.url.includes('/blobs/')).length).toBe(1);
  await expect(indicatore(computer)).toHaveText('Aggiornato');
  await apriProva(computer);
  await expect(scheda(computer, 'Il faro di carta').getByRole('img')).toBeVisible();
  expect(rete.richieste.filter((r) => r.url.includes('/blobs/'))).toHaveLength(2);

  await aggiungi(computer, 'Mare interno');
  await expect.poll(() => finto.cronologia[0], { timeout: 10_000 }).toBe('aggiunge "Mare interno"');
  await tornaInPrimoPiano(telefono);
  await expect(scheda(telefono, 'Mare interno')).toBeVisible();
  expect(errori).toEqual([]);
  await altro.close();
});

test('una modifica fatta senza rete parte da sola quando la rete torna', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  const rete = await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'anna' }));
  await apriProva(page);
  rete.attiva = false;
  await context.setOffline(true);
  await aggiungi(page, 'Scritto in aereo');
  await expect(indicatore(page)).toHaveText('Senza rete, 1 modifica da inviare', {
    timeout: 10_000,
  });
  rete.attiva = true;
  await context.setOffline(false);
  await expect(indicatore(page)).toHaveText('Aggiornato');
  expect(finto.cronologia[0]).toBe('aggiunge "Scritto in aereo"');
});

test('lo stesso campo cambiato su due dispositivi: decide l’utente', async ({
  browser,
  context,
  page: telefono,
  sito,
}) => {
  const finto = new GitHubFinto();
  const altro = await browser.newContext({ serviceWorkers: 'block' });
  const computer = await altro.newPage();
  await collegaRete(context, finto);
  const rete = await collegaRete(altro, finto);
  await entra(telefono, sito, finto.invita({ login: 'anna' }));
  await apriProva(telefono);
  await aggiungi(telefono, 'Titolo iniziale');
  await expect(indicatore(telefono)).toHaveText('Aggiornato', { timeout: 10_000 });
  await entra(computer, sito, finto.invita({ login: 'bruno' }));
  await apriProva(computer);
  // Il computer è senza rete: altrimenti potrebbe ricevere la modifica prima di fare la sua.
  await expect(scheda(computer, 'Titolo iniziale')).toBeVisible();
  rete.attiva = false;

  for (const [pagina, titolo] of [
    [telefono, 'Titolo di Anna'],
    [computer, 'Titolo di Bruno'],
  ] as const) {
    await scheda(pagina, 'Titolo iniziale').getByText('Modifica', { exact: true }).click();
    await pagina.locator('details[open]').getByLabel('Titolo').fill(titolo);
    await pagina.locator('details[open]').getByRole('button', { name: 'Salva' }).click();
    await expect(scheda(pagina, titolo)).toBeVisible();
  }
  await tornaInPrimoPiano(telefono);
  await expect(indicatore(telefono)).toHaveText('Aggiornato');
  rete.attiva = true;
  await tornaInPrimoPiano(computer);
  await expect(indicatore(computer)).toHaveText('1 scelta da fare', { timeout: 15_000 });
  await indicatore(computer).click();

  await expect(computer.getByRole('heading', { name: 'Da decidere' })).toBeVisible();
  const salva = computer.getByRole('button', { name: 'Salva le scelte' });
  await expect(salva).toBeDisabled();
  await expect(computer.getByLabel(/Titolo di Anna/)).toBeVisible();
  await expect(computer.getByText(/Su GitHub, anna, \d/)).toBeVisible();
  await expect(computer.getByText(/Su questo dispositivo, bruno, \d/)).toBeVisible();
  await computer.getByLabel(/Titolo di Bruno/).check();
  await salva.click();
  await expect(computer.getByText('Non c’è nulla da decidere.')).toBeVisible();
  await expect(indicatore(computer)).toHaveText('Aggiornato', { timeout: 10_000 });
  await tornaInPrimoPiano(telefono);
  await expect(scheda(telefono, 'Titolo di Bruno')).toBeVisible();
  await altro.close();
});

test('con due schede aperte si sincronizza una per volta', async ({ context, page, sito }) => {
  const finto = new GitHubFinto();
  const rete = await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'anna' }));
  await apriProva(page);
  const seconda = await context.newPage();
  await seconda.goto(`${sito.url}#/prova-sync`);
  await expect(indicatore(seconda)).toHaveText('Aggiornato');

  // Una modifica in una scheda compare subito nell'altra.
  await aggiungi(page, 'Condiviso tra schede');
  await expect(scheda(seconda, 'Condiviso tra schede')).toBeVisible();
  rete.richieste.length = 0;
  await Promise.all([tornaInPrimoPiano(page), tornaInPrimoPiano(seconda)]);
  await expect(indicatore(page)).toHaveText('Aggiornato');
  await expect(indicatore(seconda)).toHaveText('Aggiornato');
  await expect.poll(() => new Set(rete.richieste.map((r) => r.pagina)).size).toBe(2);

  const cambi = rete.richieste.filter((r, i) => r.pagina !== rete.richieste[i - 1]?.pagina);
  expect(cambi).toHaveLength(2);
  expect(rete.richieste.filter((r) => r.metodo === 'PATCH')).toHaveLength(1);
});

test.describe('con il service worker', () => {
  test.use({ serviceWorkers: 'allow' });
  test.skip(({ browserName }) => browserName === 'webkit', 'route non vede le richieste');

  test('una modifica fatta senza rete resta anche chiudendo e riaprendo l’app', async ({
    context,
    page,
    sito,
  }) => {
    const finto = new GitHubFinto();
    const rete = await collegaRete(context, finto);
    await entra(page, sito, finto.invita({ login: 'anna' }));
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    rete.attiva = false;
    await context.setOffline(true);
    await apriProva(page);
    await aggiungi(page, 'Scritto in aereo');
    await page.close();
    const riaperta = await context.newPage();
    await riaperta.goto(`${sito.url}#/prova-sync`);
    await expect(scheda(riaperta, 'Scritto in aereo')).toBeVisible();
    await expect(indicatore(riaperta)).toHaveText('Senza rete, 1 modifica da inviare');

    rete.attiva = true;
    await context.setOffline(false);
    await expect(indicatore(riaperta)).toHaveText('Aggiornato');
    expect(finto.cronologia[0]).toBe('aggiunge "Scritto in aereo"');
  });
});
