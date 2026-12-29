import type { Page } from '@playwright/test';
import { apriLibreria, LIBRI, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const FARO = 'verdi-il-faro-di-carta-aaaaaa';
const PAROLA = 'dvorak-parola-cccccc';

const pulsante = (pagina: Page, name: string | RegExp) => pagina.getByRole('button', { name });
const risultato = (pagina: Page) =>
  pagina.getByRole('dialog').getByRole('img', { name: 'La copertina come sarà salvata' });
const proporzione = (pagina: Page) =>
  risultato(pagina).evaluate((nodo) => {
    const tela = nodo as HTMLCanvasElement;
    return tela.width / (tela.height || 1);
  });

/** Un libro inventato, storto su un tavolo, con dentro la foto anche dei metadati EXIF. */
async function foto(pagina: Page): Promise<Buffer> {
  const base64 = await pagina.evaluate(() => {
    const tela = document.createElement('canvas');
    [tela.width, tela.height] = [900, 1200];
    const disegno = tela.getContext('2d');
    if (!disegno) throw new Error('canvas');
    disegno.fillStyle = '#6b4226';
    disegno.fillRect(0, 0, 900, 1200);
    const forma = (colore: string, punti: [number, number][]) => {
      disegno.fillStyle = colore;
      disegno.beginPath();
      for (const [x, y] of punti) disegno.lineTo(x, y);
      disegno.fill();
    };
    // Visto di sbieco: in alto è più lontano.
    forma('#e8e2d0', [
      [230, 180],
      [690, 180],
      [750, 1020],
      [170, 1020],
    ]);
    forma('#2457a6', [
      [215, 400],
      [705, 400],
      [715, 540],
      [205, 540],
    ]);
    return tela.toDataURL('image/jpeg', 0.92).split(',')[1] ?? '';
  });
  const jpeg = Buffer.from(base64, 'base64');
  const exif = Buffer.from('Exif\0\0MM\0*\0\0\0\b\0\0\0\0\0\0SEGRETO', 'latin1');
  const testata = Buffer.from([0xff, 0xe1, 0, exif.length + 2]);
  return Buffer.concat([jpeg.subarray(0, 2), testata, exif, jpeg.subarray(2)]);
}

async function scegli(pagina: Page, buffer: Buffer) {
  const attesa = pagina.waitForEvent('filechooser');
  await pulsante(pagina, /^(Galleria|Scegli un’immagine): Copertina$/).click();
  await (await attesa).setFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer });
  await expect(pagina.getByRole('heading', { name: 'Sistema la copertina' })).toBeVisible();
  await expect.poll(() => proporzione(pagina)).toBeGreaterThan(0);
}

/** Libro e immagine come stanno nell'archivio, con il colore al centro della fascia. */
const salvata = (pagina: Page, id: string) =>
  pagina.evaluate(async (id) => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((f) => {
        richiesta.onsuccess = () => f(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const t = db.transaction(['libri', 'copertine']);
    const libro = await attendi(t.objectStore('libri').get(id));
    const voce = await attendi(t.objectStore('copertine').get(id));
    db.close();
    const byte: Uint8Array | null = voce && !voce.cancellato ? voce.dati : null;
    if (!byte) return { libro: libro.dati, immagine: null };
    const bitmap = await createImageBitmap(
      new Blob([new Uint8Array(byte)], { type: 'image/jpeg' }),
    );
    const tela = document.createElement('canvas');
    [tela.width, tela.height] = [bitmap.width, bitmap.height];
    const disegno = tela.getContext('2d');
    disegno?.drawImage(bitmap, 0, 0);
    const colore = (x: number, y: number) => [
      ...(disegno?.getImageData(x * tela.width, y * tela.height, 1, 1).data ?? []),
    ];
    const testo = new TextDecoder('latin1').decode(byte);
    return {
      libro: libro.dati,
      immagine: {
        larghezza: bitmap.width,
        altezza: bitmap.height,
        peso: byte.length,
        exif: testo.includes('Exif') || testo.includes('SEGRETO'),
        angoli: [colore(0.01, 0.01), colore(0.99, 0.01), colore(0.99, 0.99), colore(0.01, 0.99)],
      },
    };
  }, id);

test('da una foto storta si salva una copertina dritta, e si può annullare', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  const prima = await salvata(page, FARO);
  await pulsante(page, 'Cambia immagine').click();
  await expect(page.getByText(/l’ha messa/)).toHaveCount(0);
  await scegli(page, await foto(page));
  await expect(page.getByText('Non ho trovato i bordi')).toHaveCount(0);
  await pulsante(page, 'Salva la copertina').click();
  await expect(page.getByText('Copertina cambiata.')).toBeVisible();

  const dopo = await salvata(page, FARO);
  expect(dopo.libro).toMatchObject({ copertina: true, copertinaDa: 'anna', modificatoDa: 'anna' });
  expect(dopo.libro.modificatoIl).not.toBe(prima.libro.modificatoIl);
  expect(dopo.immagine).toMatchObject({ altezza: 600, exif: false });
  expect(dopo.immagine?.peso).toBeLessThan(100_000);
  // Il tavolo è marrone scuro: negli angoli deve esserci la carta.
  for (const [r = 0, , b = 0] of dopo.immagine?.angoli ?? []) {
    expect(Math.min(r, b)).toBeGreaterThan(170);
  }

  await pulsante(page, /^Annulla: rimetti/).click();
  await expect(page.getByText('Copertina cambiata.')).toHaveCount(0);
  const { immagine } = await salvata(page, FARO);
  expect(immagine).toMatchObject({ larghezza: 400, altezza: 600, exif: false });
  expect(immagine?.angoli).toEqual(prima.immagine?.angoli);
});

test('gli angoli si spostano con il dito, sotto la lente, e con la tastiera', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  // Safari dà il fuoco ai pulsanti solo da tastiera: è lì che deve tornare alla chiusura.
  await pulsante(page, 'Cambia immagine').press('Enter');
  await scegli(page, await foto(page));
  const angolo = pulsante(page, 'Angolo in basso a destra');
  const centro = async () => {
    const b = await angolo.boundingBox();
    if (!b) throw new Error('angolo');
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const da = await centro();
  await page.mouse.move(da.x + 8, da.y + 8);
  await page.mouse.down();
  await page.mouse.move(da.x - 32, da.y - 52, { steps: 5 });
  // La lente mostra il punto scelto e non sta sotto il dito.
  const lente = page.locator('.lente');
  await expect(lente).toBeVisible();
  const cerchio = await lente.boundingBox();
  expect((cerchio?.y ?? 0) + (cerchio?.height ?? 0)).toBeLessThan(da.y - 60);
  await page.mouse.up();
  await expect(lente).toHaveCount(0);
  const a = await centro();
  expect(a.x - da.x).toBeCloseTo(-40, 0);
  expect(a.y - da.y).toBeCloseTo(-60, 0);

  await angolo.focus();
  await page.keyboard.press('Shift+ArrowUp');
  await page.keyboard.press('ArrowLeft');
  const b = await centro();
  expect(b.y).toBeLessThan(a.y - 3);
  expect(b.x).toBeLessThan(a.x);

  // Girata, la copertina è distesa ma gli angoli restano dove sono sulla foto.
  await pulsante(page, 'Foto intera').click();
  await expect.poll(() => proporzione(page)).toBeCloseTo(0.75, 1);
  await pulsante(page, 'Ruota').click();
  await expect.poll(() => proporzione(page)).toBeCloseTo(4 / 3, 1);
  await expect(pulsante(page, 'Angolo in basso a destra')).toHaveCount(1);
  await pulsante(page, 'Cerca i bordi').click();
  await expect(page.getByText('Bordi trovati.')).toBeVisible();
  await expect.poll(() => proporzione(page)).toBeLessThan(0.8);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(pulsante(page, 'Cambia immagine')).toBeFocused();
  expect((await salvata(page, FARO)).libro.copertinaDa ?? null).toBeNull();
});

test('un’immagine incollata diventa la copertina, poi si toglie e torna il cartoncino', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${PAROLA}` });
  const cartoncino = page.locator('.pagina-libro .cartoncino');
  await expect(cartoncino).toBeVisible();
  await pulsante(page, 'Aggiungi la copertina').click();
  const base64 = (await foto(page)).toString('base64');
  await page.evaluate((contenuto) => {
    const byte = Uint8Array.from(atob(contenuto), (c) => c.charCodeAt(0));
    const dati = new DataTransfer();
    dati.items.add(new File([byte], 'foto.jpg', { type: 'image/jpeg' }));
    const opzioni = { bubbles: true, cancelable: true, clipboardData: dati };
    document.dispatchEvent(new ClipboardEvent('paste', opzioni));
  }, base64);
  await expect.poll(() => proporzione(page).catch(() => 0)).toBeGreaterThan(0);
  await pulsante(page, 'Salva la copertina').click();
  await expect(page.getByText('Copertina aggiunta.')).toBeVisible();
  const immagine = page.locator('.pagina-libro .faccia img');
  await expect(immagine).toBeVisible();
  await expect(cartoncino).toHaveCount(0);
  const { immagine: messa } = await salvata(page, PAROLA);
  // Nella scheda ha la forma vera del libro.
  const forma = await page.locator('.pagina-libro .faccia').boundingBox();
  const alta = await immagine.boundingBox();
  expect(forma?.height).toBeCloseTo(alta?.height ?? 0, 0);
  const vera = (messa?.larghezza ?? 0) / (messa?.altezza ?? 1);
  expect((forma?.width ?? 0) / (forma?.height ?? 1)).toBeCloseTo(vera, 1);

  await pulsante(page, 'Cambia immagine').click();
  await pulsante(page, 'Togli la copertina').click();
  await expect(page.getByText('Togliere la copertina per tutti?')).toBeVisible();
  await pulsante(page, 'Sì, togli').click();
  await expect(cartoncino).toBeVisible();
  expect(await salvata(page, PAROLA)).toMatchObject({
    libro: { copertina: false, copertinaDa: null },
    immagine: null,
  });
  await pulsante(page, /^Annulla: rimetti/).click();
  await expect(immagine).toBeVisible();
  expect((await salvata(page, PAROLA)).immagine).toEqual(messa);
});

test('prima di cambiare la copertina di un amico si avvisa; quelle salvate si ritoccano', async ({
  page,
  sito,
}) => {
  const libri: LibroFinto[] = LIBRI.map((libro) =>
    libro.id === FARO ? { ...libro, copertinaDa: 'bea', creatoDa: 'anna' } : libro,
  );
  await apriLibreria(page, sito, libri, { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Cambia immagine').click();
  await expect(page.getByText(/^Questa copertina l’ha messa Bea\. È in comune/)).toBeVisible();
  await pulsante(page, 'Ritocca questa').click();
  // Parte dall'immagine intera: 400 x 600.
  await expect.poll(() => proporzione(page).catch(() => 0)).toBeCloseTo(2 / 3, 2);
  const angolo = pulsante(page, 'Angolo in basso a destra');
  await angolo.focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('Shift+ArrowUp');
  const sinistro = pulsante(page, 'Angolo in basso a sinistra');
  await sinistro.focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => proporzione(page)).toBeCloseTo(400 / 480, 1);
  await page.getByRole('checkbox', { name: 'Colori originali' }).check();
  await pulsante(page, 'Salva la copertina').click();
  await expect(page.getByText('Copertina cambiata.')).toBeVisible();
  const { libro, immagine } = await salvata(page, FARO);
  expect(libro).toMatchObject({ copertinaDa: 'anna' });
  // Non si ingrandisce mai oltre ciò che c'era.
  expect(immagine).toMatchObject({ larghezza: 400, exif: false });
  expect(immagine?.altezza).toBeCloseTo(480, -1);

  await pulsante(page, /^Annulla: rimetti/).click();
  await expect.poll(async () => (await salvata(page, FARO)).libro.copertinaDa).toBe('bea');
});

test('un file che non è un’immagine non rovina nulla', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Cambia immagine').click();
  const attesa = page.waitForEvent('filechooser');
  await pulsante(page, /^(Galleria|Scegli un’immagine): Copertina$/).click();
  const file = { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('non è una foto') };
  await (await attesa).setFiles(file);
  await expect(page.getByRole('alert')).toHaveText('Questa immagine non si può aprire.');
  await pulsante(page, 'Chiudi').click();
  expect((await salvata(page, FARO)).libro.copertinaDa ?? null).toBeNull();
});
