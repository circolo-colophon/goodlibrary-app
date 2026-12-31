import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { apriLibreria, idCopia, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

// La pagina di una persona: i libri che la rappresentano e l'ex libris.

test.use({ serviceWorkers: 'block' });

const COLORI = ['#7d1d3f', '#1d5c63', '#efeae0', '#b3402a', '#22304e', '#e2a33f', '#2f6b57'];
const TITOLI = ['Il faro di carta', 'La neve', 'Mare', 'Il treno', 'Otto notti', 'Vento', 'Sale'];
const LIBRI = TITOLI.map(
  (titolo, i): LibroFinto => ({
    id: `moro-libro-${i}-aaaaa${i}`,
    titolo,
    autori: ['Ada Moro'],
    ...(i % 3 && { foto: [COLORI[i] ?? '', COLORI[(i + 3) % 7]] }),
    lettura:
      i === 5 ? { stato: 'da-leggere', desiderato: true } : { stato: 'letto', voto: 5 - i / 2 },
    diBea: { stato: i === 2 ? 'da-leggere' : 'letto' },
  }),
);
const id = (i: number) => LIBRI[i]?.id ?? '';
const diBea = (i: number) => idCopia(id(i), 'bea');

const profilo = (pagina: Page) =>
  pagina.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((fatto) => {
      const apertura = indexedDB.open('goodlibrary');
      apertura.onsuccess = () => fatto(apertura.result);
    });
    const riga = await new Promise<{ dati: { cinque?: string[]; exlibris?: unknown } }>((fatto) => {
      const lettura = db.transaction('utenti').objectStore('utenti').get('anna');
      lettura.onsuccess = () => fatto(lettura.result);
    });
    db.close();
    return { cinque: riga.dati.cinque, exlibris: riga.dati.exlibris };
  });
const scelti = (pagina: Page) => pagina.locator('.cinque-scelti strong');
const inCima = (pagina: Page) => pagina.locator('.cinque a');
const finestra = (pagina: Page) => pagina.getByRole('dialog');

test('si apre da Impostazioni; i libri si scelgono, si spostano e si tolgono dalla tastiera', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/impostazioni' });
  await page.getByRole('link', { name: 'La tua pagina' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'I libri di Anna' })).toBeVisible();
  await expect(page.getByText('6 libri, 1 nella lista dei desideri.')).toBeVisible();
  // Senza scelte non c'è nulla di vuoto.
  await expect(page.locator('.personale, .cinque, .ripiano')).toHaveCount(0);

  await page.getByRole('button', { name: 'Scegli i tuoi libri' }).press('Enter');
  const tra = finestra(page).locator('.scegli-libro');
  await expect(tra).toHaveCount(6);
  await expect(tra.filter({ hasText: 'Vento' })).toHaveCount(0);
  for (const titolo of ['Mare', 'La neve', 'Il treno', 'Sale', 'Otto notti']) {
    await tra.filter({ hasText: titolo }).press('Enter');
  }
  await expect(scelti(page)).toHaveText(['Mare', 'La neve', 'Il treno', 'Sale', 'Otto notti']);
  await tra.filter({ hasText: 'Il faro' }).press('Enter');
  await expect(finestra(page).getByText('Sono già cinque.')).toBeVisible();
  await expect(scelti(page)).toHaveCount(5);

  // Il fuoco segue il libro che si sposta.
  const prima = finestra(page).getByRole('button', { name: 'Sposta prima «Il treno»' });
  await prima.press('Enter');
  await expect(prima).toBeFocused();
  await prima.press('Enter');
  await expect(finestra(page).getByText('«Il treno» ora è il numero 1 di 5.')).toBeVisible();
  await expect(prima).toHaveAttribute('aria-disabled', 'true');
  await expect(prima).toBeFocused();
  await finestra(page).getByRole('button', { name: 'Sposta dopo «Mare»' }).press('Enter');
  await expect(scelti(page)).toHaveText(['Il treno', 'La neve', 'Mare', 'Sale', 'Otto notti']);
  await finestra(page).getByRole('button', { name: 'Togli «Mare»' }).press('Enter');
  await expect(finestra(page).getByRole('button', { name: 'Togli «Sale»' })).toBeFocused();
  await finestra(page).getByLabel('Cerca tra i tuoi libri').fill('otto');
  await expect(tra).toHaveText(['Otto notti']);
  await tra.press('Enter');
  await expect(scelti(page)).toHaveText(['Il treno', 'La neve', 'Sale']);
  await page.keyboard.press('Escape');

  await expect(inCima(page)).toHaveCount(3);
  await expect(inCima(page).first()).toHaveAccessibleName('Il treno, Ada Moro');
  await expect.poll(async () => (await profilo(page)).cinque).toEqual([id(3), id(1), id(6)]);
  await page.reload();
  await expect(inCima(page)).toHaveCount(3);
  await inCima(page).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Il treno' })).toBeVisible();
});

test('un amico vede i libri scelti e l’ex libris, solo se li ho voluti', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, {
    rotta: '#/amici/bea',
    pagine: {
      bea: {
        cinque: [diBea(4), 'sparito-aaaaaa', diBea(0)],
        exlibris: { disegno: 'alba', mostra: true },
      },
    },
  });
  await expect(page.getByRole('heading', { name: 'I libri che rappresentano Bea' })).toBeVisible();
  await expect(inCima(page)).toHaveCount(2);
  await expect(inCima(page).first()).toHaveAccessibleName('Otto notti, Ada Moro');
  await expect(page.getByRole('img', { name: /^Ex libris di Bea: l’alba/ })).toBeVisible();
  await expect(page.getByText('Questo riquadro lo vedi solo tu')).toHaveCount(0);
});

for (const pagina of [
  undefined,
  { cinque: [], exlibris: { disegno: 'alba', mostra: false } },
  { cinque: 'strano', exlibris: 7 },
]) {
  test(`un amico non vede nulla di vuoto: ${JSON.stringify(pagina)}`, async ({ page, sito }) => {
    await apriLibreria(page, sito, LIBRI, {
      rotta: '#/amici/bea',
      ...(pagina && { pagine: { bea: pagina } }),
    });
    await expect(page.getByRole('heading', { name: 'I libri di Bea' })).toBeVisible();
    await expect(page.getByText('Togli l’amicizia')).toBeVisible();
    await expect(page.locator('.personale')).toHaveCount(0);
  });
}

test('chi non è un amico non sa nemmeno che ci sono', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, {
    rotta: '#/amici/bea',
    amicizie: { anna: { diPrima: false, verso: {} }, bea: { diPrima: false, verso: {} } },
    pagine: { bea: { cinque: [diBea(4)], exlibris: { disegno: 'alba', mostra: true } } },
  });
  await expect(page.getByText('Non siete amici')).toBeVisible();
  await expect(page.locator('.personale, .exlibris')).toHaveCount(0);
});

test('cancellando un libro sparisce anche dalla pagina, annullando torna', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, {
    rotta: `#/libri/${id(1)}`,
    pagine: { anna: { cinque: [id(1), id(3)] } },
  });
  await page.getByRole('button', { name: 'Cancella il libro' }).click();
  await page.getByRole('button', { name: /^Sì, cancella/ }).click();
  await expect(page.getByRole('button', { name: 'Annulla' })).toBeVisible();
  // Senza ricaricare: «Annulla» vale finché l'app resta aperta.
  const vai = (rotta: string) => page.evaluate((dove) => location.assign(dove), rotta);
  await vai('#/amici/anna');
  await expect(inCima(page)).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Il libro che rappresenta Anna' })).toBeVisible();
  await vai(`#/libri/${id(1)}`);
  await page.getByRole('button', { name: 'Annulla' }).click({ timeout: 5000 });
  await vai('#/amici/anna');
  await expect(inCima(page)).toHaveCount(2);
  await expect(inCima(page).first()).toHaveAccessibleName('La neve, Ada Moro');
});

for (const disegno of ['La nicchia', 'L’alba', 'Il timbro']) {
  test(`ex libris: ${disegno} si scarica grande, con il nome scritto`, async ({ page, sito }) => {
    await apriLibreria(page, sito, LIBRI, {
      rotta: '#/amici/anna',
      emblemi: { anna: { simbolo: 'volpe', colore: 'vino', sfondo: 'raggi' } },
    });
    await page.getByRole('button', { name: 'Il tuo ex libris' }).click();
    await expect(page.getByRole('radio', { name: 'La nicchia' })).toBeChecked();
    await expect(page.getByLabel('Mostralo nella tua pagina')).not.toBeChecked();
    await page.getByRole('radio', { name: disegno }).check();
    const scarica = finestra(page).getByRole('button', { name: 'Scarica' });
    await expect(scarica).toBeEnabled({ timeout: 15_000 });
    const attesa = page.waitForEvent('download');
    await scarica.click();
    const file = await attesa;
    expect(file.suggestedFilename()).toBe('ex-libris.png');
    const byte = await readFile(await file.path());
    const { largo, alto, diverso } = await page.evaluate(async (base64) => {
      const png = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const foto = await createImageBitmap(new Blob([png], { type: 'image/png' }));
      // Il file e ciò che si vede hanno gli stessi testi e gli stessi disegni: qui si contano i
      // colori lungo la riga del nome, che senza il testo sarebbe quasi vuota.
      const tela = new OffscreenCanvas(300, 420);
      const disegna = tela.getContext('2d');
      disegna?.drawImage(foto, 0, 0, 300, 420);
      const conta = (x: number, y: number, w: number, h: number) => {
        const punti = disegna?.getImageData(x, y, w, h).data ?? new Uint8ClampedArray();
        const [r = 0] = punti;
        let quanti = 0;
        for (let i = 0; i < punti.length; i += 4) if (Math.abs((punti[i] ?? 0) - r) > 60) quanti++;
        return quanti / (punti.length / 4);
      };
      return {
        largo: foto.width,
        alto: foto.height,
        diverso: { nome: conta(100, 305, 100, 70), segno: conta(120, 180, 60, 60) },
      };
    }, byte.toString('base64'));
    expect([largo, alto]).toEqual([2400, 3360]);
    expect(diverso.nome).toBeGreaterThan(0.05);
    expect(diverso.segno).toBeGreaterThan(0.05);
    if (process.env.USCITA)
      await file.saveAs(`${process.env.USCITA}/${disegno}-${test.info().project.name}.png`);

    await page.getByLabel('Mostralo nella tua pagina').check();
    await finestra(page).getByRole('button', { name: 'Fatto' }).click();
    await expect(page.getByRole('img', { name: /^Ex libris di Anna/ })).toBeVisible();
    await expect.poll(async () => (await profilo(page)).exlibris).toMatchObject({ mostra: true });
  });
}

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`${aspetto}: a 320 px nulla esce di lato, e tutto si tocca bene`, async ({ page, sito }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await apriLibreria(page, sito, LIBRI, {
      rotta: '#/amici/anna',
      pagine: {
        anna: { cinque: [0, 1, 2, 3, 4].map(id), exlibris: { disegno: 'timbro', mostra: true } },
      },
    });
    const difetti = () =>
      page.evaluate(() => {
        const trovati: string[] = [];
        for (const n of [document.documentElement, document.querySelector('dialog')]) {
          if (n && n.scrollWidth > n.clientWidth) trovati.push(`${n.tagName} esce di lato`);
        }
        const tasti = '.la-tua-pagina :is(button, a), dialog button, .exlibris-opzioni label';
        for (const n of document.querySelectorAll(tasti)) {
          const { width, height } = n.getBoundingClientRect();
          const minimo = n.matches('a') ? 40 : 44;
          if (width < minimo || height < minimo)
            trovati.push(`${n.ariaLabel ?? n.textContent}: ${width} x ${height}`);
        }
        return trovati;
      });
    await expect(inCima(page)).toHaveCount(5);
    expect(await difetti()).toEqual([]);
    await page.getByRole('button', { name: 'Scegli i tuoi libri' }).press('Enter');
    await expect(scelti(page)).toHaveCount(5);
    expect(await difetti()).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Scegli i tuoi libri' })).toBeFocused();
    await page.getByRole('button', { name: 'Il tuo ex libris' }).press('Enter');
    await expect(finestra(page).getByRole('button', { name: 'Scarica' })).toBeEnabled({
      timeout: 15_000,
    });
    expect(await difetti()).toEqual([]);
  });
}

test('l’ex libris si condivide nello stesso tocco, come immagine', async ({ page, sito }) => {
  await page.addInitScript(() => {
    const visti: { nomi: string[]; attivo: boolean }[] = [];
    Object.assign(window, { condivisi: visti });
    Object.assign(navigator, {
      canShare: () => true,
      share: async ({ files }: { files: File[] }) => {
        visti.push({
          nomi: files.map((file) => `${file.name} ${file.type}`),
          attivo: navigator.userActivation?.isActive ?? true,
        });
      },
    });
  });
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici/anna' });
  await page.getByRole('button', { name: 'Il tuo ex libris' }).click();
  const condividi = finestra(page).getByRole('button', { name: 'Condividi' });
  await expect(condividi).toBeEnabled({ timeout: 15_000 });
  await condividi.click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { condivisi: unknown }).condivisi))
    .toEqual([{ nomi: ['ex-libris.png image/png'], attivo: true }]);
});
