import type { Page } from '@playwright/test';
import { apriLibreria, LIBRI } from './libreriaInventata';
import { expect, test } from './sito';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
const TECNICHE = /github|token|repository|sincronizz|account/i;

const titolo = (pagina: Page) => pagina.getByRole('heading', { level: 1 });
const domanda = (pagina: Page, testo: string) => pagina.locator('summary', { hasText: testo });
const avviso = (pagina: Page) => pagina.getByRole('region', { name: 'App non installata' });

test('dalla libreria vuota e da Impostazioni si arriva all’Aiuto, che si apre senza rete', async ({
  page,
  sito,
}) => {
  await page.goto(sito.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByRole('link', { name: 'Leggi come funziona' }).click();
  await expect(titolo(page)).toHaveText('Aiuto');

  await sito.spegni();
  await page.goto(`${sito.url}#/impostazioni`);
  await page.reload();
  await page.getByRole('link', { name: 'apri l’Aiuto' }).click();
  await expect(titolo(page)).toHaveText('Aiuto');
  const copia = page.getByText('Trovi il file tra quelli scaricati.');
  await expect(copia).toBeHidden();
  await domanda(page, 'Come salvo una copia').click();
  await expect(copia).toBeVisible();
});

test.describe('chi legge', () => {
  test.use({ serviceWorkers: 'block' });

  test('le domande per chi gestisce le vede solo chi gestisce', async ({ browser, sito }) => {
    for (const gestisce of ['bea', 'anna']) {
      const contesto = await browser.newContext({ serviceWorkers: 'block', userAgent: ANDROID });
      const pagina = await contesto.newPage();
      await apriLibreria(pagina, sito, LIBRI, {
        rotta: '#/aiuto',
        amici: { bea: 'Bea' },
        gestisce,
      });
      await domanda(pagina, 'Chi vede i miei libri?').click();
      const suoi = pagina.getByRole('heading', { name: 'Per chi gestisce il circolo' });
      if (gestisce === 'anna') {
        await expect(suoi).toBeVisible();
        await expect(pagina.getByText('Gestisci tu il circolo')).toBeVisible();
      } else {
        await expect(pagina.getByText('Bea, che gestisce il circolo. Vede la')).toBeVisible();
        await expect(suoi).toHaveCount(0);
      }
      await contesto.close();
    }
  });

  test('su iPhone, senza averla installata, l’app avvisa che i dati si possono perdere', async ({
    browser,
    sito,
  }) => {
    const apri = async (userAgent: string, installata = false) => {
      const contesto = await browser.newContext({ serviceWorkers: 'block', userAgent });
      const pagina = await contesto.newPage();
      if (installata) {
        await pagina.addInitScript(() =>
          Object.defineProperty(navigator, 'standalone', { value: true }),
        );
      }
      await apriLibreria(pagina, sito, LIBRI, { avvisoLetto: false });
      return { contesto, pagina };
    };
    const safari = await apri(IPHONE);
    await expect(avviso(safari.pagina)).toBeVisible();
    expect(await avviso(safari.pagina).innerText()).not.toMatch(TECNICHE);
    await safari.pagina.getByRole('link', { name: 'Come evitarlo' }).click();
    await expect(safari.pagina.getByText('Con l’app sulla schermata Home')).toBeVisible();
    await safari.pagina.goto(`${sito.url}#/libri`);
    await safari.pagina.getByRole('button', { name: 'Ho capito' }).click();
    await expect(avviso(safari.pagina)).toHaveCount(0);
    // In Impostazioni resta, senza pulsante.
    await safari.pagina.goto(`${sito.url}#/impostazioni`);
    await expect(avviso(safari.pagina)).toBeVisible();
    await expect(avviso(safari.pagina).getByRole('button')).toHaveCount(0);
    await safari.contesto.close();

    for (const { contesto, pagina } of [await apri(IPHONE, true), await apri(ANDROID)]) {
      await expect(pagina.getByRole('link', { name: /Il faro|La neve|./ }).first()).toBeVisible();
      await pagina.goto(`${sito.url}#/impostazioni`);
      await expect(pagina.getByRole('heading', { name: 'Aspetto' })).toBeVisible();
      await expect(avviso(pagina)).toHaveCount(0);
      await contesto.close();
    }
  });

  test('Impostazioni: prima ciò che si usa di più, e solo ciò che serve', async ({
    page,
    sito,
  }) => {
    const [primo, ...altri] = LIBRI.map((libro) => ({ ...libro, copertinaDritta: true }));
    if (!primo) throw new Error('nessun libro');
    await apriLibreria(page, sito, [primo, ...altri], { rotta: '#/impostazioni', gestisce: 'bea' });
    await page.setViewportSize({ width: 390, height: 844 });
    const titoli = page.locator('main h2');
    const GRUPPI = [
      'Aspetto e colori',
      'I tuoi dispositivi',
      'La tua libreria',
      'Chi vede che cosa',
    ];
    const visibili = titoli.filter({ visible: true });
    await expect(visibili).toHaveText(GRUPPI);
    const minori = page.locator('main h3').filter({ visible: true });
    const MINORI = ['Installa l’app', 'Il tuo token'];
    await expect(minori).toHaveText(MINORI);
    // Ciò che riguarda la persona sta nella sua pagina.
    await expect(page.getByRole('button', { name: 'Emblema', exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Il tuo nome')).toHaveCount(0);
    const versione = page.getByText('Compilata il');
    await expect(versione).toBeHidden();
    await page.getByText('Informazioni tecniche').click();
    await expect(versione).toBeVisible();
    // Tempi ed errori di lettura non servono a chi non gestisce: stanno qui dentro.
    await expect(minori).toHaveText([...MINORI, 'Tempi ed errori di lettura']);

    // Con una copertina da raddrizzare compare anche la sua sezione.
    await apriLibreria(page, sito, [{ ...primo, copertinaDritta: false }, ...altri], {
      rotta: '#/impostazioni',
      gestisce: 'bea',
    });
    await expect(visibili).toHaveText(GRUPPI);
    await expect(minori).toHaveText([...MINORI, 'Copertine']);
    // Cancellare tutto resta l'ultima cosa del suo gruppo.
    await expect(
      page.getByRole('region', { name: 'La tua libreria' }).getByRole('button').last(),
    ).toHaveText('Cancella la mia libreria');
    await expect(page.getByRole('link', { name: 'Raddrizza le copertine' })).toBeVisible();
  });

  test('Impostazioni: chi gestisce ha in vista anche tempi ed errori di lettura', async ({
    page,
    sito,
  }) => {
    const libri = LIBRI.map((libro) => ({ ...libro, copertinaDritta: true }));
    await apriLibreria(page, sito, libri, { rotta: '#/impostazioni', gestisce: 'anna' });
    await expect(page.locator('main h2').filter({ visible: true })).toHaveText([
      'Aspetto e colori',
      'I tuoi dispositivi',
      'La tua libreria',
      'Chi vede che cosa',
      'Per chi gestisce',
    ]);
    const suoi = page.getByRole('region', { name: 'Per chi gestisce' });
    await expect(suoi.locator('h3')).toHaveText(['Numeri di pagina', 'Tempi ed errori di lettura']);
    await expect(page.getByText('Compilata il')).toBeHidden();
  });
});
