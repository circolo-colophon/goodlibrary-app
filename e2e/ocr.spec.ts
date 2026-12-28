import type { Page } from '@playwright/test';
import { expect, test } from './sito';

const RIGHE = [
  'Titolo originale: Der Leuchtturm',
  'Traduzione di Anna Verdi',
  '© 1994 Edizioni Inventate, Padova',
  'Prima edizione: maggio 1987',
];

/** Disegna un colophon inventato e lo dà alla pagina come se fosse una foto. */
async function scegliFoto(pagina: Page, { girata = false } = {}) {
  const dati = await pagina.evaluate(
    ({ righe, girata }) => {
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = girata ? [1600, 1000] : [1000, 1600];
      const disegno = tela.getContext('2d');
      if (!disegno) throw new Error('canvas');
      disegno.fillStyle = '#e9e2d0';
      disegno.fillRect(0, 0, tela.width, tela.height);
      if (girata) {
        disegno.translate(1600, 0);
        disegno.rotate(Math.PI / 2);
      }
      disegno.fillStyle = '#222';
      disegno.font = '40px Georgia, serif';
      for (const [i, riga] of righe.entries()) disegno.fillText(riga, 100, 300 + i * 90);
      return tela.toDataURL('image/png').split(',')[1] ?? '';
    },
    { righe: RIGHE, girata },
  );
  const foto = { name: 'colophon.png', mimeType: 'image/png', buffer: Buffer.from(dati, 'base64') };
  await pagina.getByLabel('Scegli una foto').setInputFiles(foto);
}

async function controllaLetto(pagina: Page) {
  const righe = pagina.getByRole('listitem');
  for (const riga of RIGHE) await expect(righe.filter({ hasText: riga })).toHaveCount(1);
}

test('l’OCR legge una pagina, anche girata e poi senza rete, senza rivolgersi a terzi', async ({
  page,
  context,
  sito,
}) => {
  test.setTimeout(60_000);
  const esterne: string[] = [];
  const errori: string[] = [];
  context.on('request', (r) => {
    if (!r.url().startsWith(sito.url) && !/^(blob|data):/.test(r.url())) esterne.push(r.url());
  });
  page.on('pageerror', (e) => errori.push(e.message));

  await page.goto(sito.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.goto(`${sito.url}#/prova-ocr`);
  await scegliFoto(page);
  await controllaLetto(page);
  await scegliFoto(page, { girata: true });
  await expect(page.getByText('pagina girata di 270°')).toBeVisible();
  await controllaLetto(page);

  await sito.spegni();
  await page.reload();
  await scegliFoto(page);
  await controllaLetto(page);
  expect(esterne).toEqual([]);
  expect(errori).toEqual([]);
});
