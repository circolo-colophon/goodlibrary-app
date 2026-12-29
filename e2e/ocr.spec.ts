import type { Page } from '@playwright/test';
import { CONFIG } from '../src/config';
import { foto } from './libroInventato';
import { expect, test } from './sito';

/** I file del motore OCR scaricati finora, conservati dal service worker. */
const scaricati = (pagina: Page) =>
  pagina.evaluate(async () =>
    (await (await caches.open('ocr')).keys()).map((r) => r.url.split('/').pop() ?? ''),
  );

const MODELLI = {
  'v5-latin': { famiglia: 'v5', riconosci: 'latin_PP-OCRv5_mobile_rec_onnx_infer.tar' },
  'v6-tiny': { famiglia: 'v6', riconosci: 'PP-OCRv6_tiny_rec_onnx_infer.tar' },
};
// Cambiando `modelloOcr` in config.ts i due si scambiano, e questi test restano validi.
const scelto: string = CONFIG.modelloOcr;
const MODELLO = MODELLI[CONFIG.modelloOcr];
const nomeRiserva = scelto === 'v5-latin' ? 'v6-tiny' : 'v5-latin';
const RISERVA = { nome: nomeRiserva, ...MODELLI[nomeRiserva] } as const;

const RIGHE = [
  'Titolo originale: Der Leuchtturm',
  'Traduzione di Anna Verdi',
  '© 1994 Edizioni Inventate, Padova',
  'Prima edizione: maggio 1987',
];

/** Disegna un colophon inventato e lo dà alla pagina come se fosse una foto. */
async function scegliFoto(pagina: Page, gradi: 0 | 90 | 180 = 0) {
  const dati = await pagina.evaluate(
    ({ righe, gradi }) => {
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = gradi === 90 ? [1600, 1000] : [1000, 1600];
      const disegno = tela.getContext('2d');
      if (!disegno) throw new Error('canvas');
      disegno.fillStyle = '#e9e2d0';
      disegno.fillRect(0, 0, tela.width, tela.height);
      if (gradi) disegno.translate(tela.width, gradi === 180 ? tela.height : 0);
      disegno.rotate((gradi * Math.PI) / 180);
      disegno.fillStyle = '#222';
      disegno.font = '40px Georgia, serif';
      for (const [i, riga] of righe.entries()) disegno.fillText(riga, 100, 300 + i * 90);
      return tela.toDataURL('image/png').split(',')[1] ?? '';
    },
    { righe: RIGHE, gradi },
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
  await expect(page.getByLabel('Modello')).toHaveValue(CONFIG.modelloOcr);
  expect(await scaricati(page)).toEqual([]);
  await scegliFoto(page);
  await controllaLetto(page);
  const file = await scaricati(page);
  expect(file).toContain(MODELLO.riconosci);
  expect(file.filter((nome) => nome.includes(RISERVA.famiglia))).toEqual([]);
  for (const [gradi, rimedio] of [
    [90, 270],
    [180, 180],
  ] as const) {
    await scegliFoto(page, gradi);
    await expect(page.getByText(`pagina girata di ${rimedio}°`)).toBeVisible();
    await controllaLetto(page);
  }

  await sito.spegni();
  await page.reload();
  await scegliFoto(page);
  await controllaLetto(page);
  expect(esterne).toEqual([]);
  expect(errori).toEqual([]);
});

test('il modello di riserva si scarica solo quando lo si sceglie', async ({ page, sito }) => {
  test.setTimeout(60_000);
  await page.goto(sito.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.goto(`${sito.url}#/prova-ocr`);
  await page.getByLabel('Modello').selectOption(RISERVA.nome);
  expect(await scaricati(page)).toEqual([]);
  await scegliFoto(page);
  await controllaLetto(page);
  const file = await scaricati(page);
  expect(file).toContain(RISERVA.riconosci);
  expect(file.filter((nome) => nome.includes(MODELLO.famiglia))).toEqual([]);
});

test('in modalità aereo si aggiunge un libro dalle foto, con il motore vero', async ({
  page,
  sito,
}) => {
  test.setTimeout(60_000);
  await page.goto(sito.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.goto(`${sito.url}#/aggiungi`);
  const scatta = async (tipo: 'frontespizio' | 'colophon', nome: string) => {
    const immagine = await foto(page, tipo);
    await page.getByRole('button', { name: `Passa a questa: ${nome}` }).click();
    const scelta = page.waitForEvent('filechooser');
    await page
      .getByRole('button', { name: new RegExp(`^(Scatta|Scegli) la prossima: ${nome}`) })
      .click();
    await (await scelta).setFiles(immagine);
  };
  const lette = page.getByText(/^Letta in \d+,\d s/);
  // La prima foto, con la rete, scarica il motore. La bozza resta.
  await scatta('frontespizio', 'Frontespizio');
  await expect(lette).toHaveCount(1, { timeout: 30_000 });

  await sito.spegni();
  await page.reload();
  await expect(lette).toHaveCount(1);
  await scatta('colophon', 'Colophon');
  await expect(lette).toHaveCount(2, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(page.getByRole('textbox', { name: /^Titolo/ })).toHaveValue(
    'Quello che resta della neve',
  );
  await expect(page.getByRole('textbox', { name: 'Anno di stampa' })).toHaveValue('2025');
  await page.getByRole('button', { name: 'Salva in libreria' }).click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
});
