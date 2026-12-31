import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { creaLettura, creaLibro } from '../src/dominio/crea';
import { scriviJson } from '../src/dominio/formato';
import { percorsoDi } from '../src/dominio/percorsi';
import { profiliDiPrima } from '../src/sync/dispositivoDiProva';
import { GitHubFinto } from '../src/sync/githubFinto';
import { scriviInvito } from '../src/sync/invito';
import { collegaRete, entra, entraConInvito, indicatore } from './rete';
import { expect, RAMO_COMPILATO, type Sito, test } from './sito';

// Il trasloco dei dati veri da `prova` a `main`, visto da chi usa l'app. Il GitHub è finto.

test.use({ serviceWorkers: 'block' });

const scheda = (pagina: Page, titolo: string) =>
  pagina.getByRole('region', { name: titolo, exact: true });
const pulsante = (pagina: Page, name: string) => pagina.getByRole('button', { name, exact: true });

const FARO = creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, 'anna');
const MARE = creaLibro({ titolo: 'Mare interno' }, 'anna');
const LETTURA = creaLettura({ libroId: FARO.id, utente: 'anna', stato: 'da-leggere' });

/** Anna ha due libri e una lettura, e sul suo telefono c'è la versione dell'app che usa `prova`. */
async function primaDelTrasloco(pagina: Page, sito: Sito) {
  const finto = new GitHubFinto('prova');
  finto.scriviAMano({
    ...profiliDiPrima('anna', 'bruno'),
    [percorsoDi('libri', FARO)]: scriviJson('libri', FARO),
    [percorsoDi('libri', MARE)]: scriviJson('libri', MARE),
    [percorsoDi('letture', LETTURA)]: scriviJson('letture', LETTURA),
  });
  sito.usaRamo('prova');
  const rete = await collegaRete(pagina.context(), finto);
  await entra(pagina, sito, finto.invita({ login: 'anna' }));
  await pagina.goto(`${sito.url}#/prova-sync`);
  await expect(scheda(pagina, FARO.titolo)).toBeVisible();
  return { finto, rete };
}

/** La versione nuova è pubblicata, e chi usa l'app la carica. */
async function aggiorna(pagina: Page, sito: Sito) {
  sito.usaRamo('main');
  await pagina.reload();
}

/** Un libro con copertina, una lettura cambiata e un libro cancellato. */
async function modifica(pagina: Page) {
  await pagina.locator('summary').getByText('Aggiungi un libro').click();
  const modulo = pagina.locator('details[open] form');
  await modulo.getByLabel('Titolo').fill('Mai inviato');
  const buffer = await readFile('public/icone/icona-192.png');
  await modulo
    .getByLabel('Copertina')
    .setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer });
  await modulo.getByRole('button', { name: 'Salva' }).click();
  await expect(scheda(pagina, 'Mai inviato')).toBeVisible();

  const faro = scheda(pagina, FARO.titolo);
  await faro.getByText('Modifica la lettura').click();
  await faro.locator('details[open]').getByLabel('Voto').fill('4');
  await faro.locator('details[open]').getByRole('button', { name: 'Salva' }).click();
  await expect(faro.getByText('voto 4')).toBeVisible();

  await scheda(pagina, MARE.titolo).getByRole('button', { name: 'Cancella il libro' }).click();
  await pulsante(pagina, 'Sì, cancella').click();
  await expect(scheda(pagina, MARE.titolo)).toBeHidden();
}

const titoliSuGitHub = (finto: GitHubFinto) =>
  Object.entries(finto.file)
    .filter(([percorso]) => percorso.startsWith('libri/'))
    .map(([, testo]) => (JSON.parse(testo) as { titolo: string }).titolo)
    .sort();

/** Tutto ciò che `modifica` ha fatto è su `main`, in un commit solo. */
async function arrivatoTutto(finto: GitHubFinto, primaErano: number) {
  await expect.poll(() => titoliSuGitHub(finto)).toEqual([FARO.titolo, 'Mai inviato']);
  expect(finto.cronologia).toHaveLength(primaErano + 1);
  expect(finto.file[percorsoDi('letture', LETTURA)]).toContain('"voto": 4');
  const copertine = Object.keys(finto.file).filter((f) => f.startsWith('copertine/'));
  expect(copertine).toHaveLength(1);
  expect(finto.rami.has('prova')).toBe(false);
}

/** Come quando si riapre l'app dopo averla lasciata in secondo piano. */
const tornaInPrimoPiano = (pagina: Page) =>
  pagina.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

test('nei file compilati qui c’è solo il ramo delle prove', async () => {
  for (const cartella of ['dist', 'dist-prova']) {
    const file = (await readdir(cartella, { recursive: true })).filter((f) => f.endsWith('.js'));
    const testi = await Promise.all(file.map((f) => readFile(join(cartella, f), 'utf8')));
    const rami = testi.flatMap((testo) => [...testo.matchAll(RAMO_COMPILATO)].map((m) => m[2]));
    if (cartella === 'dist') expect(rami.length).toBeGreaterThan(0);
    expect(rami.filter((ramo) => ramo !== 'test')).toEqual([]);
  }
});

test('la pubblicazione si ferma se il ramo compilato non è quello giusto', async () => {
  const controlla = async (testo: string) => {
    const cartella = await mkdtemp(join(tmpdir(), 'ramo-'));
    await writeFile(join(cartella, 'app.js'), testo);
    const { status } = spawnSync('node', ['scripts/controllaRamo.mjs', cartella, 'main']);
    await rm(cartella, { recursive: true });
    return status;
  };
  expect(await controlla('var a={ramoDati:`main`};')).toBe(0);
  for (const sbagliato of [
    'var a={ramoDati:`prova`};',
    'var a={ramoDati:"test"};',
    'var a={ramoDati:"main"},b={ramoDati:"test"};',
    'var a={ramoDati:b?"main":"test"};',
    'var a={ramoDati:c};',
    'var a={};',
  ]) {
    expect(await controlla(sbagliato), sbagliato).toBe(1);
  }
  // Una compilazione fatta qui usa il ramo delle prove: non si potrebbe pubblicare.
  expect(spawnSync('node', ['scripts/controllaRamo.mjs', 'dist', 'main']).status).toBe(1);
});

test('se il ramo delle prove non c’è l’app lo dice e lavora in locale', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  finto.rami.delete('test');
  await collegaRete(context, finto);
  await page.goto(`${sito.url}#/impostazioni`);
  await page.getByText('Ho un account GitHub').click();
  await page.getByLabel('Token', { exact: true }).fill(finto.invita({ login: 'anna' }));
  await pulsante(page, 'Collega').click();
  await expect(page.getByRole('alert')).toContainText('manca il ramo «test»');
  await page.goto(`${sito.url}#/prova-sync`);
  await page.locator('summary').getByText('Aggiungi un libro').click();
  await page.locator('details[open] form').getByLabel('Titolo').fill('Solo qui');
  await page.locator('details[open] form').getByRole('button', { name: 'Salva' }).click();
  await expect(scheda(page, 'Solo qui')).toBeVisible();
  await page.reload();
  await expect(scheda(page, 'Solo qui')).toBeVisible();
});

test('chi è in pari passa a main senza riscaricare né inviare nulla', async ({ page, sito }) => {
  const { finto, rete } = await primaDelTrasloco(page, sito);
  finto.trasloca();
  const { testa } = finto;
  rete.richieste.length = 0;
  await aggiorna(page, sito);
  await expect(indicatore(page)).toHaveText('Aggiornato');
  await expect.poll(() => rete.richieste.length).toBe(1);
  expect(rete.richieste[0]?.url).toMatch(/\/git\/ref\/heads\/main$/);
  await expect(scheda(page, FARO.titolo).getByText('anna: da-leggere')).toBeVisible();
  expect(finto.testa).toBe(testa);
});

test('ciò che non era partito parte tutto verso main, anche dopo molti commit altrui', async ({
  page,
  sito,
}) => {
  const { finto, rete } = await primaDelTrasloco(page, sito);
  rete.attiva = false;
  await modifica(page);
  for (let i = 0; i < 40; i++) {
    finto.scriviAMano({ [`note/${i}.txt`]: `Un commit di un altro dispositivo, il ${i}.` });
  }
  const suo = creaLibro({ titolo: 'Di Bruno' }, 'bruno');
  finto.scriviAMano({ [percorsoDi('libri', suo)]: scriviJson('libri', suo) });
  finto.trasloca();
  const erano = finto.cronologia.length;
  rete.attiva = true;
  await aggiorna(page, sito);
  await expect(scheda(page, 'Di Bruno')).toBeVisible();
  await expect(indicatore(page)).toHaveText('Aggiornato');
  finto.scriviAMano({ [percorsoDi('libri', suo)]: null });
  await arrivatoTutto(finto, erano + 1);
});

for (const arrivato of [false, true]) {
  const come = arrivato ? 'arrivato senza risposta' : 'mai arrivato';
  test(`un invio interrotto subito prima, ${come}, non si perde e non si ripete`, async ({
    page,
    sito,
  }) => {
    const { finto, rete } = await primaDelTrasloco(page, sito);
    const erano = finto.cronologia.length;
    rete.attiva = false;
    await modifica(page);
    let interrotto = false;
    // Dallo spostamento del ramo in poi non arriva più nessuna risposta.
    await page.route('https://api.github.com/**', async (rotta) => {
      const sposta = rotta.request().method() === 'PATCH';
      if (!sposta && !interrotto) return rotta.fallback();
      if (sposta && !interrotto && arrivato) {
        finto.rami.set('prova', JSON.parse(rotta.request().postData() ?? '{}').sha);
      }
      interrotto = true;
      return rotta.abort('internetdisconnected');
    });
    rete.attiva = true;
    await tornaInPrimoPiano(page);
    await expect.poll(() => interrotto, { timeout: 15_000 }).toBe(true);
    // Si chiude l'app così com'è: il segno dell'invio a metà è già nell'archivio.
    await page.goto('about:blank');
    await page.unroute('https://api.github.com/**');
    finto.trasloca();
    expect(finto.cronologia).toHaveLength(erano + (arrivato ? 1 : 0));
    sito.usaRamo('main');
    await page.goto(`${sito.url}#/prova-sync`);
    await expect(scheda(page, 'Mai inviato')).toBeVisible();
    await expect(indicatore(page)).toHaveText('Aggiornato', { timeout: 15_000 });
    await arrivatoTutto(finto, erano);
  });
}

for (const caso of ['il solo README', 'una cronologia diversa'] as const) {
  test(`se main ha ${caso} l’app si ferma e i libri restano`, async ({ page, sito }) => {
    const { finto, rete } = await primaDelTrasloco(page, sito);
    rete.attiva = false;
    await modifica(page);
    const { file } = finto;
    finto.ramo = 'main';
    if (caso === 'una cronologia diversa') finto.scriviAMano(file);
    const { testa } = finto;
    rete.attiva = true;
    rete.richieste.length = 0;
    await aggiorna(page, sito);
    await expect(indicatore(page)).toHaveText('Non riesco ad aggiornare');
    await expect(scheda(page, FARO.titolo).getByText('voto 4')).toBeVisible();
    await expect(scheda(page, 'Mai inviato').getByRole('img')).toBeVisible();
    await expect(scheda(page, MARE.titolo)).toBeHidden();
    await indicatore(page).click();
    await expect(page.getByText(/vengono da un altro ramo/)).toBeVisible();
    expect(finto.testa).toBe(testa);
    expect(rete.richieste.filter(({ metodo }) => metodo !== 'GET')).toEqual([]);
  });
}

test('la versione vecchia non trova più prova: si ferma, e aggiornata invia tutto', async ({
  page,
  sito,
}) => {
  const { finto, rete } = await primaDelTrasloco(page, sito);
  finto.trasloca();
  const erano = finto.cronologia.length;
  await modifica(page);
  await expect(indicatore(page)).toHaveText('Non riesco ad aggiornare', { timeout: 15_000 });
  await page.reload();
  await expect(indicatore(page)).toHaveText('Non riesco ad aggiornare');
  await expect(scheda(page, 'Mai inviato')).toBeVisible();
  await indicatore(page).click();
  await expect(page.getByText(/Aggiorna l’app.*al sicuro su questo dispositivo/)).toBeVisible();
  expect(rete.richieste.filter(({ metodo }) => metodo === 'PATCH')).toEqual([]);
  expect(finto.cronologia).toHaveLength(erano);

  await aggiorna(page, sito);
  await expect(indicatore(page)).toHaveText('Aggiornato', { timeout: 15_000 });
  await arrivatoTutto(finto, erano);
});

test('una persona nuova entra con un invito dopo il trasloco', async ({
  browser,
  page,
  sito,
}: {
  browser: Browser;
  page: Page;
  sito: Sito;
}) => {
  const { finto } = await primaDelTrasloco(page, sito);
  finto.trasloca();
  sito.usaRamo('main');
  // Su un computer si entra subito; su iPhone l'app chiede prima di essere installata.
  const userAgent = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36';
  const contesto = await browser.newContext({ serviceWorkers: 'block', userAgent });
  await collegaRete(contesto, finto);
  const nuova = await contesto.newPage();
  const token = finto.invita({ login: 'circolo-bot' });
  const codice = scriviInvito({ token, id: 'lia', nome: 'Lia', gestore: 'Anna' });
  await nuova.goto(`${sito.url}#/invito/${codice}`);
  await entraConInvito(nuova);
  await expect.poll(() => finto.file['utenti/lia.json'] ?? '').toContain('"nome": "Lia"');
  await nuova.goto(`${sito.url}#/aggiungi`);
  await pulsante(nuova, 'Scrivi i dati a mano').click();
  await nuova.getByRole('textbox', { name: /^Titolo( obbligatorio)?$/ }).fill('Il primo di Lia');
  await pulsante(nuova, 'Salva in libreria').click();
  await expect.poll(() => titoliSuGitHub(finto), { timeout: 15_000 }).toContain('Il primo di Lia');
  expect([...finto.rami.keys()]).toEqual(['main']);
  await contesto.close();
});
