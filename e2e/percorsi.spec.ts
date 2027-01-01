import type { Page } from '@playwright/test';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

// Dove si trova ogni cosa: la propria scheda tra gli Amici, le schede del Diario, e le strade che
// l'Aiuto descrive a parole.

test.use({ serviceWorkers: 'block' });

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome });
const collegamento = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('main').getByRole('link', { name: nome });
const titolo = (pagina: Page) => pagina.getByRole('heading', { level: 1 });
const schede = (pagina: Page) => pagina.getByRole('navigation', { name: 'Diario' });

const FARO: LibroFinto = {
  id: 'verdi-il-faro-di-carta-aaaaaa',
  titolo: 'Il faro di carta',
  autori: ['Anna Verdi'],
  lettura: { stato: 'letto', fine: '2026-03-10' },
};
const VENTO: LibroFinto = {
  id: 'verdi-vento-bbbbbb',
  titolo: 'Vento',
  lettura: { stato: 'da-leggere', desiderato: true },
};
const CON_CITAZIONE: LibroFinto = { ...FARO, citazioni: [{ testo: 'La luce gira piano.' }] };

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`${aspetto}: la mia scheda è la prima cosa in Amici, e porta alla mia pagina`, async ({
    page,
    sito,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await apriLibreria(page, sito, [FARO, VENTO], { rotta: '#/amici' });
    const mia = page.locator('.mia-scheda');
    // I desideri non sono libri che ho.
    await expect(mia).toHaveText('AnnaLa tua pagina1 libro');
    await expect(page.locator('main .mia-scheda, main h2').first()).toHaveClass(/mia-scheda/);
    await expect(page.locator('.amici .mia-scheda')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      'niente esce di lato',
    ).toBeLessThanOrEqual(360);
    await mia.press('Enter');
    await expect(titolo(page)).toHaveText('I libri di Anna');
    await collegamento(page, 'Torna agli amici').click();
    await expect(titolo(page)).toHaveText('Amici');
  });
}

test('le richieste di amicizia restano in vista sotto la mia scheda, a 360×640', async ({
  page,
  sito,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await apriLibreria(page, sito, [FARO], {
    rotta: '#/amici',
    amici: { bea: 'Bea' },
    amicizie: {
      anna: { diPrima: false, verso: {} },
      bea: { diPrima: false, verso: { anna: { detto: 'si', volta: 1, chiuse: 0 } } },
    },
  });
  await expect(page.locator('.mia-scheda')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('heading', { name: 'Una richiesta di amicizia' })).toBeInViewport();
  await expect(pulsante(page, /^Accetta/)).toBeInViewport({ ratio: 1 });
});

test('la mia scheda c’è anche senza amici', async ({ page, sito }) => {
  await apriLibreria(page, sito, [], { rotta: '#/amici', amici: {} });
  await expect(page.locator('.mia-scheda')).toHaveText('AnnaLa tua paginaAncora nessun libro');
});

test('il nome si cambia dalla propria pagina, e senza nome non si salva', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [FARO], { rotta: '#/amici/anna' });
  await pulsante(page, 'Nome').press('Enter');
  const casella = page.getByLabel('Il tuo nome');
  await casella.fill('   ');
  await pulsante(page, 'Salva il nome').click();
  await expect(page.getByRole('alert')).toHaveText('Scrivi un nome.');
  await casella.fill('Anna Verdi');
  await casella.press('Enter');
  await expect(page.getByText('per gli altri sei Anna Verdi')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pulsante(page, 'Nome')).toBeFocused();
  await expect(titolo(page)).toHaveText('I libri di Anna Verdi');
});

test('telefono: Letture, Statistiche e Citazioni sono tre schede del Diario', async ({
  page,
  sito,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await apriLibreria(page, sito, [CON_CITAZIONE], { rotta: '#/diario' });
  const voci = schede(page).getByRole('link');
  await expect(voci).toHaveText(['Letture', 'Statistiche', 'Citazioni']);
  const [prima, ultima] = [await voci.first().boundingBox(), await voci.last().boundingBox()];
  expect(prima?.y, 'su una riga sola').toBe(ultima?.y);
  for (const [nome, scritta] of [
    ['Statistiche', 'Statistiche'],
    ['Citazioni', 'Citazioni'],
    ['Letture', 'Diario'],
  ] as const) {
    await voci.filter({ hasText: nome }).click();
    await expect(titolo(page)).toHaveText(scritta);
    await expect(schede(page).locator('[aria-current="page"]')).toHaveText(nome);
    const menu = page.getByRole('navigation', { name: 'Pagine' });
    await expect(menu.locator('[aria-current]')).toHaveText('Diario');
  }
  await page.goBack();
  await expect(titolo(page)).toHaveText('Citazioni');
});

test('le schede dicono solo ciò che c’è; sul computer le Statistiche stanno nel menu', async ({
  page,
  sito,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await apriLibreria(page, sito, [FARO], { rotta: '#/diario' });
  await expect(schede(page).getByRole('link')).toHaveText(['Letture', 'Statistiche']);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator('.diario li')).toHaveCount(1);
  await expect(schede(page)).toHaveCount(0);

  await apriLibreria(page, sito, [CON_CITAZIONE], { rotta: '#/diario' });
  await expect(schede(page).getByRole('link')).toHaveText(['Letture', 'Citazioni']);
  await page.goto(`${sito.url}#/statistiche`);
  await expect(titolo(page)).toHaveText('Statistiche');
  await expect(schede(page)).toHaveCount(0);
});

test('se nessun libro finito ha una data, dalle Statistiche si possono aggiungere', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [{ ...FARO, lettura: { stato: 'letto' } }], {
    rotta: '#/statistiche',
  });
  await collegamento(page, 'Aggiungi le date').click();
  await expect(titolo(page)).toHaveText('Il tuo anno in libri');
});

test('le strade descritte nell’Aiuto esistono', async ({ page, sito }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await apriLibreria(page, sito, [CON_CITAZIONE], { rotta: '#/aiuto' });
  /** Apre una domanda e segue il suo link, come farebbe chi legge. */
  const segui = async (domanda: string, link: string) => {
    await page.goto(`${sito.url}#/aiuto`);
    const risposta = page
      .locator('details')
      .filter({ has: page.locator('summary').getByText(domanda) });
    await risposta.locator('summary').click();
    await risposta.getByRole('link', { name: link, exact: true }).first().click();
    await expect(titolo(page)).toHaveText(link);
  };

  await segui('Che cos’è il disegno accanto ai nomi?', 'Amici');
  await collegamento(page, 'La tua pagina').click();
  for (const nome of ['Emblema', 'Nome', 'Cinque libri', 'Ex libris']) {
    await expect(page.getByRole('button', { name: nome, exact: true })).toBeVisible();
  }

  await segui('Posso cambiare i colori dell’app?', 'Impostazioni');
  const aspetto = page.getByRole('group', { name: 'Aspetto e colori' });
  await expect(aspetto.getByRole('group', { name: 'Colore' })).toBeVisible();
  await segui('Come installo l’app?', 'Impostazioni');
  await expect(page.getByRole('region', { name: 'Installa l’app' })).toBeVisible();
  await segui('Come salvo una copia dei miei libri?', 'Impostazioni');
  await expect(pulsante(page, 'Salva una copia (.zip)')).toBeVisible();
  await expect(pulsante(page, 'Ripristina da una copia')).toBeVisible();

  await segui('Come porto qui i libri che ho su Goodreads?', 'Impostazioni');
  await collegamento(page, 'Importa da Goodreads').click();
  await expect(pulsante(page, 'Scegli il file .csv')).toBeVisible();

  await segui('Come faccio un’immagine con i libri', 'Statistiche');
  await expect(collegamento(page, /^Il tuo 2026 in libri$/)).toBeVisible();
  await segui('Come salvo una frase che mi piace?', 'Diario');
  await schede(page).getByRole('link', { name: 'Citazioni' }).click();
  await expect(titolo(page)).toHaveText('Citazioni');
});
