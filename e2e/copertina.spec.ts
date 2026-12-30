import type { Page } from '@playwright/test';
import { apriLibreria, LIBRI, type LibroFinto } from './libreriaInventata';
import { motoreFinto, PAGINE } from './libroInventato';
import { copertinaLocale, fotoStorta, guarda } from './libroStorto';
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

async function scegli(pagina: Page, buffer: Buffer) {
  const attesa = pagina.waitForEvent('filechooser');
  await pulsante(pagina, /^(Galleria|Scegli un’immagine): Copertina$/).click();
  await (await attesa).setFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer });
  await expect(pagina.getByRole('heading', { name: 'Sistema la copertina' })).toBeVisible();
  await expect.poll(() => proporzione(pagina)).toBeGreaterThan(0);
}

/** Libro e immagine come stanno nell'archivio. */
async function salvata(pagina: Page, id: string) {
  const libro = await pagina.evaluate(async (id) => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((f) => {
        richiesta.onsuccess = () => f(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const voce = await attendi(db.transaction('libri').objectStore('libri').get(id));
    db.close();
    return voce.dati;
  }, id);
  const byte = await copertinaLocale(pagina, id);
  return { libro, immagine: byte && (await guarda(pagina, byte)) };
}

test('da una foto storta si salva una copertina dritta, e si può annullare', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  const prima = await salvata(page, FARO);
  await pulsante(page, 'Cambia immagine').click();
  await scegli(page, await fotoStorta(page));
  await expect(page.getByText('Non ho trovato i bordi')).toHaveCount(0);
  await pulsante(page, 'Salva la copertina').click();
  await expect(page.getByText('Copertina cambiata.')).toBeVisible();

  const dopo = await salvata(page, FARO);
  expect(dopo.libro).toMatchObject({ copertina: true, copertinaDa: 'anna', copertinaDritta: true });
  expect(dopo.libro.modificatoIl).not.toBe(prima.libro.modificatoIl);
  expect(dopo.immagine).toMatchObject({ altezza: 600, exif: false });
  expect(dopo.immagine?.peso).toBeLessThan(100_000);
  expect(dopo.immagine?.dritta).toBe(true);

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
  await scegli(page, await fotoStorta(page));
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

test('con il dito l’angolo si muove fine e resta dove lo si lascia, anche accanto a un bordo', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Cambia immagine').click();
  await scegli(page, await fotoStorta(page));
  /** Un dito che si sposta di `x`, `y` in `passi` movimenti, uno ogni `ogni` millisecondi. */
  const dito = (x: number, y: number, passi: number, ogni: number) =>
    pulsante(page, 'Angolo in basso a destra').evaluate(
      async (nodo, { x, y, passi, ogni }) => {
        // Un puntatore inventato non si può catturare.
        nodo.setPointerCapture = () => {};
        const tela = document.querySelector('dialog canvas') as HTMLCanvasElement;
        const centro = () => {
          const r = nodo.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        };
        const da = centro();
        const manda = (tipo: string, quota: number) =>
          nodo.dispatchEvent(
            new PointerEvent(tipo, {
              bubbles: true,
              pointerId: 7,
              pointerType: 'touch',
              clientX: da.x + x * quota,
              clientY: da.y + y * quota,
            }),
          );
        const fotogramma = () => new Promise((f) => requestAnimationFrame(f));
        const anteprima = tela.toDataURL();
        manda('pointerdown', 0);
        for (let i = 1; i <= passi; i++) {
          await new Promise((f) => setTimeout(f, ogni));
          manda('pointermove', i / passi);
        }
        await fotogramma();
        await fotogramma();
        const prima = centro();
        const ferma = tela.toDataURL() === anteprima;
        manda('pointerup', 1);
        await fotogramma();
        await fotogramma();
        const dopo = centro();
        const da0 = (p: typeof da) => ({ x: p.x - da.x, y: p.y - da.y });
        return { prima: da0(prima), dopo: da0(dopo), ferma };
      },
      { x, y, passi, ogni },
    );
  const lontano = (p: { x: number; y: number }) => Math.hypot(p.x, p.y);

  // Piano: si sposta meno del dito. È vicino al bordo, ma non ci torna da solo.
  const piano = await dito(-8, -8, 16, 40);
  expect(lontano(piano.prima)).toBeGreaterThan(2);
  expect(lontano(piano.prima)).toBeLessThan(9);
  expect(piano.ferma).toBe(true);
  expect(piano.dopo.x).toBeCloseTo(piano.prima.x, 0);
  expect(piano.dopo.y).toBeCloseTo(piano.prima.y, 0);

  // Svelto: resta sotto il dito.
  const svelto = await dito(-40, -60, 6, 1);
  expect(svelto.prima.x).toBeCloseTo(-40, 0);
  expect(svelto.dopo.y).toBeCloseTo(-60, 0);
});

/**
 * Il libro di `libroInventato`, coricato su un tavolo scuro. Il quadrato nero, che per il motore
 * finto è il verso giusto, sta nell'angolo in alto a sinistra della copertina.
 */
async function fotoCoricata(pagina: Page, gradi: 90 | 270, affondato = false) {
  const base64 = await pagina.evaluate(
    ({ gradi, affondato, fondo }) => {
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = [1200, 900];
      const disegno = tela.getContext('2d');
      if (!disegno) throw new Error('canvas');
      disegno.fillStyle = '#6b4226';
      disegno.fillRect(0, 0, 1200, 900);
      disegno.translate(600, 450);
      disegno.rotate((gradi * Math.PI) / 180);
      disegno.fillStyle = fondo;
      disegno.fillRect(-300, -420, 600, 840);
      disegno.fillStyle = '#101010';
      disegno.fillRect(-300, -420, 40, 40);
      if (affondato) {
        // Un lato sfuma nel tavolo: il bordo lì non si vede.
        disegno.fillStyle = '#704628';
        disegno.fillRect(0, 340, 300, 80);
      }
      return tela.toDataURL('image/jpeg', 0.95).split(',')[1] ?? '';
    },
    { gradi, affondato, fondo: PAGINE.copertina.fondo },
  );
  return Buffer.from(base64, 'base64');
}

/** In quale angolo dell'anteprima sta il quadrato nero, in senso orario da quello in alto a sinistra. */
const segno = (pagina: Page) =>
  risultato(pagina).evaluate((nodo) => {
    const tela = nodo as HTMLCanvasElement;
    const disegno = tela.getContext('2d');
    const [a, b] = [0.04, 0.96];
    const luci = [
      [a, a],
      [b, a],
      [b, b],
      [a, b],
    ].map(([x = 0, y = 0]) => {
      const { data } = disegno?.getImageData(x * tela.width, y * tela.height, 1, 1) ?? {};
      return (data?.[0] ?? 0) + (data?.[1] ?? 0) + (data?.[2] ?? 0);
    });
    return luci.indexOf(Math.min(...luci));
  });

test('un libro fotografato di traverso si propone in piedi, dal lato in cui si legge', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  for (const gradi of [90, 270] as const) {
    await pulsante(page, 'Cambia immagine').click();
    await scegli(page, await fotoCoricata(page, gradi));
    await expect.poll(() => proporzione(page)).toBeCloseTo(600 / 840, 1);
    await expect.poll(() => segno(page)).toBe(0);
    // Cercando di nuovo i bordi non torna coricato.
    await pulsante(page, 'Cerca i bordi').click();
    await expect(page.getByText(/Bordi (trovati|dubbi)/)).toBeVisible();
    await expect.poll(() => segno(page)).toBe(0);
    await expect(page.getByText('tocca «Ruota»')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('se il testo non si legge il libro si propone in piedi lo stesso, e lo si dice', async ({
  page,
  sito,
}) => {
  await motoreFinto(page, { illeggibile: true });
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Cambia immagine').click();
  await scegli(page, await fotoCoricata(page, 270));
  await expect.poll(() => proporzione(page)).toBeCloseTo(600 / 840, 1);
  await expect(page.getByText('Se la copertina è capovolta, tocca «Ruota».')).toBeVisible();
  const prima = await segno(page);
  await pulsante(page, 'Ruota').click();
  await expect.poll(() => segno(page)).toBe((prima + 1) % 4);
});

test('se un bordo non si vede bene si chiede di controllare gli angoli', async ({ page, sito }) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Cambia immagine').click();
  await scegli(page, await fotoCoricata(page, 90, true));
  await expect(page.getByText('Bordi dubbi: controlla gli angoli.')).toBeVisible();
});

test('un’immagine incollata diventa la copertina, poi si toglie e torna il cartoncino', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${PAROLA}` });
  const cartoncino = page.locator('.pagina-libro .cartoncino');
  await expect(cartoncino).toBeVisible();
  await pulsante(page, 'Aggiungi la copertina').click();
  const base64 = (await fotoStorta(page)).toString('base64');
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
  await expect(page.getByText('Togliere la copertina?')).toBeVisible();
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

test('una copertina salvata si ritocca, anche se la aveva messa un altro', async ({
  page,
  sito,
}) => {
  const libri: LibroFinto[] = LIBRI.map((libro) =>
    libro.id === FARO ? { ...libro, copertinaDa: 'bea', creatoDa: 'anna' } : libro,
  );
  await apriLibreria(page, sito, libri, { rotta: `#/libri/${FARO}` });
  await pulsante(page, 'Cambia immagine').click();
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
