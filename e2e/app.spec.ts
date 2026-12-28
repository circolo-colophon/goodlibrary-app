import type { Page } from '@playwright/test';
import { expect, test } from './sito';

const PAGINE = ['Libreria', 'Aggiungi', 'Amici', 'Impostazioni'];

const titolo = (pagina: Page, nome: string) =>
  expect(pagina.getByRole('heading', { level: 1, name: nome, exact: true })).toBeVisible();

const serviceWorkerPronto = (pagina: Page) =>
  pagina.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

test('si naviga tra le pagine e un ricaricamento resta dove si era', async ({ page, sito }) => {
  await page.goto(sito.url);
  await titolo(page, 'Libreria');
  await expect(page.getByText('Non c’è ancora nessun libro.')).toBeVisible();
  for (const nome of PAGINE) {
    await page.getByRole('link', { name: nome, exact: true }).click();
    await titolo(page, nome);
  }
  const risposta = await page.reload();
  expect(risposta?.status()).toBe(200);
  await titolo(page, 'Impostazioni');
});

test('un indirizzo sconosciuto riporta alla libreria', async ({ page, sito }) => {
  await page.goto(`${sito.url}#/inesistente`);
  await titolo(page, 'Pagina non trovata');
  await page.getByRole('link', { name: 'Torna alla libreria' }).click();
  await titolo(page, 'Libreria');
});

test('Impostazioni mostra versione, data e stato dell’archivio', async ({ page, sito }) => {
  await page.goto(`${sito.url}#/impostazioni`);
  await expect(page.locator('dd').first()).toHaveText(/^\d+\.\d+\.\d+ \(.+\)$/);
  await expect(page.locator('time')).toHaveText(/20\d\d/);
  await expect(page.locator('dd').last()).toHaveText(/^(Sì|No|Questo browser)/);
});

test('la navigazione è in basso su telefono e di lato su schermo largo', async ({ page, sito }) => {
  await page.goto(sito.url);
  const barra = page.getByRole('navigation');
  const telefono = page.viewportSize();
  const inBasso = await barra.boundingBox();
  expect(inBasso?.width).toBe(telefono?.width);
  expect(inBasso?.y).toBeGreaterThan((telefono?.height ?? 0) / 2);

  await page.setViewportSize({ width: 900, height: 700 });
  const diLato = await barra.boundingBox();
  expect(diLato).toMatchObject({ x: 0, y: 0, height: 700 });
  expect(diLato?.width).toBeLessThan(300);
});

test('si riapre con la rete staccata', async ({ page, sito }) => {
  await page.goto(sito.url);
  await serviceWorkerPronto(page);
  await sito.spegni();
  await page.goto(`${sito.url}#/amici`);
  await page.reload();
  await titolo(page, 'Amici');
});

test('nessuna violazione della CSP, che però è attiva', async ({ page, sito }) => {
  const errori: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errori.push(m.text()));
  page.on('pageerror', (e) => errori.push(e.message));
  await page.goto(sito.url);
  await serviceWorkerPronto(page);
  for (const nome of PAGINE) {
    await page.getByRole('link', { name: nome, exact: true }).click();
    await titolo(page, nome);
  }
  expect(errori).toEqual([]);

  const violata = await page.evaluate(
    () =>
      new Promise<string>((risolvi) => {
        document.addEventListener('securitypolicyviolation', (e) => risolvi(e.effectiveDirective));
        fetch('https://example.com/').catch(() => {});
      }),
  );
  expect(violata).toBe('connect-src');
});

test('avvisa della nuova versione e ricarica solo la scheda che la chiede', async ({
  context,
  page,
  sito,
}) => {
  // `page` è alla primissima visita: il service worker non la controlla ancora.
  await page.goto(sito.url);
  await serviceWorkerPronto(page);
  const altra = await context.newPage();
  await altra.goto(sito.url);
  for (const p of [page, altra]) {
    await p.evaluate(() => {
      document.body.dataset.segno = 'mai ricaricata';
    });
  }

  sito.pubblicaNuovaVersione();
  await altra.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update();
  });
  for (const p of [page, altra]) {
    await expect(p.getByText('Nuova versione disponibile')).toBeVisible();
    await expect(p.locator('body')).toHaveAttribute('data-segno', 'mai ricaricata');
  }

  await page.getByRole('button', { name: 'Aggiorna' }).click();
  await expect(page.locator('body')).not.toHaveAttribute('data-segno');
  await expect(page.getByText('Nuova versione disponibile')).toBeHidden();
  await expect(altra.locator('body')).toHaveAttribute('data-segno', 'mai ricaricata');

  await altra.getByRole('button', { name: 'Aggiorna' }).click();
  await expect(altra.locator('body')).not.toHaveAttribute('data-segno');
  await expect(altra.getByText('Nuova versione disponibile')).toBeHidden();
});
