import type { Page } from '@playwright/test';
import { apriLibreria } from './libreriaInventata';
import { foto, motoreFinto } from './libroInventato';
import { expect, test } from './sito';

// Un libro dopo l'altro, dal telefono: pochi tocchi e nessuna attesa.

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const barra = (pagina: Page) =>
  pagina.getByRole('navigation').getByRole('link', { name: 'Aggiungi' });
const titoloPagina = (pagina: Page) => pagina.getByRole('heading', { level: 1 });
const copertina = (pagina: Page) => pagina.getByRole('region', { name: 'Copertina', exact: true });

/** Tocca «Aggiungi», e fotografa la copertina con la fotocamera che si apre. */
async function aggiungi(pagina: Page) {
  const immagine = await foto(pagina, 'copertina');
  const fotocamera = pagina.waitForEvent('filechooser');
  await barra(pagina).click();
  const aperta = await fotocamera;
  expect(await aperta.element().getAttribute('capture')).toBe('environment');
  await aperta.setFiles(immagine);
  await expect(copertina(pagina)).toContainText('Letta in');
}

/** Conta quante volte si apre la fotocamera da qui in poi. */
function conta(pagina: Page) {
  const aperte = { quante: 0 };
  pagina.on('filechooser', () => aperte.quante++);
  return aperte;
}

test('dopo aver salvato, «Aggiungi» comincia un altro libro con la fotocamera', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, []);
  // Anche il pulsante della libreria vuota.
  const immagine = await foto(page, 'copertina');
  const fotocamera = page.waitForEvent('filechooser');
  await page.getByRole('link', { name: 'Aggiungi il primo libro' }).click();
  await (await fotocamera).setFiles(immagine);
  await expect(copertina(page)).toContainText('Letta in');
  await pulsante(page, 'Salva e completa dopo').click();
  await pulsante(page, 'Salva in libreria').click();
  await expect(pulsante(page, /^Aggiungi un altro/)).toBeVisible();

  await page.getByRole('link', { name: 'Libreria', exact: true }).click();
  await expect(titoloPagina(page)).toHaveText('Libreria');
  await aggiungi(page);
  await expect(page.getByText('è in libreria')).toHaveCount(0);
  await pulsante(page, 'No, è un altro libro').click();
  await pulsante(page, 'Salva e completa dopo').click();
  await pulsante(page, 'Salva in libreria').click();
  await expect(pulsante(page, /^Aggiungi un altro/)).toBeVisible();

  // Anche senza uscire dalla schermata finale.
  await aggiungi(page);
  await expect(page.getByText('è in libreria')).toHaveCount(0);
});

test('chiudendo la fotocamera senza scattare c’è la pagina Aggiungi', async ({ page, sito }) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [{ id: 'mare-aaaaaa', titolo: 'Mare' }]);
  for (let volta = 0; volta < 2; volta++) {
    const fotocamera = page.waitForEvent('filechooser');
    await barra(page).click();
    await fotocamera; // e non si sceglie nulla
    await expect(titoloPagina(page)).toHaveText('Aggiungi');
    await expect(pulsante(page, 'Galleria: Copertina')).toBeVisible();
    await expect(pulsante(page, 'Scrivi i dati a mano')).toBeVisible();
    // Aver aperto la fotocamera anche da qui non conta come un libro a metà.
    const altra = page.waitForEvent('filechooser');
    await pulsante(page, 'Scatta la prossima: Copertina').click();
    await altra;
    await page.getByRole('link', { name: 'Libreria', exact: true }).click();
    await expect(titoloPagina(page)).toHaveText('Libreria');
  }
  await page.goBack();
  await expect(titoloPagina(page)).toHaveText('Aggiungi');
});

test('un libro a metà si riprende, senza fotocamera, anche riaprendo l’app', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [{ id: 'mare-aaaaaa', titolo: 'Mare' }]);
  await aggiungi(page);
  const aperte = conta(page);
  await page.getByRole('link', { name: 'Libreria', exact: true }).click();
  await expect(titoloPagina(page)).toHaveText('Libreria');
  await barra(page).click();
  await expect(copertina(page)).toContainText('Letta in');

  await page.goto(`${sito.url}#/libri`);
  await page.reload();
  await expect(titoloPagina(page)).toHaveText('Libreria');
  await barra(page).click();
  await expect(page.getByText('Riprendi da dove eri rimasto.')).toBeVisible();
  await expect(copertina(page)).toContainText('Letta in');
  expect(aperte.quante).toBe(0);
});

test.describe('sul computer', () => {
  test.use({ hasTouch: false, isMobile: false, viewport: { width: 1280, height: 800 } });
  test('«Aggiungi un libro» apre la pagina, e non la scelta di un file', async ({ page, sito }) => {
    await motoreFinto(page);
    await page.addInitScript(() => localStorage.setItem('aspetto', 'scaffale'));
    await apriLibreria(page, sito, [{ id: 'mare-aaaaaa', titolo: 'Mare' }]);
    test.skip(
      await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
      'questo browser si presenta sempre come un telefono',
    );
    const aperte = conta(page);
    const link = page.getByRole('link', { name: 'Aggiungi un libro' });
    await link.click();
    await expect(titoloPagina(page)).toHaveText('Aggiungi');
    await pulsante(page, 'Scrivi i dati a mano').click();
    await page.getByRole('textbox', { name: 'Titolo' }).fill('Neve');
    await pulsante(page, 'Salva in libreria').click();
    await expect(pulsante(page, /^Aggiungi un altro/)).toBeVisible();
    // In Scaffale il pulsante c'è anche qui.
    await link.click();
    await expect(pulsante(page, 'Scrivi i dati a mano')).toBeVisible();
    expect(aperte.quante).toBe(0);
  });
});
