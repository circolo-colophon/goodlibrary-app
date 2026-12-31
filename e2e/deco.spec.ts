import type { Page } from '@playwright/test';
import { apriLibreria, LIBRI, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

// Lo Scaffale in stile déco: le decorazioni non si toccano, non si leggono e non spostano nulla, e
// nella Vetrina non ce n'è nessuna.

const ORO = [217, 181, 102];
const NEVE = LIBRI[1]?.id ?? '';
const DA_LEGGERE = LIBRI[3]?.id ?? '';
const PAGINE = [
  '#/libri',
  `#/libri/${NEVE}`,
  '#/aggiungi',
  '#/amici',
  '#/amici/bea',
  '#/diario',
  '#/statistiche',
  '#/anno',
  '#/impostazioni',
  '#/invito',
  '#/inviti',
  '#/aiuto',
];

const scegliAspetto = (pagina: Page, aspetto: 'vetrina' | 'scaffale') =>
  pagina.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);

async function vai(pagina: Page, rotta: string) {
  await pagina.evaluate((r) => {
    location.hash = r;
  }, rotta);
  await expect(pagina.locator('h1')).toBeAttached();
  await pagina.waitForTimeout(200);
}

/** Tutto ciò che è disegnato con un file di `stile/deco/`, e che cosa ha di sbagliato. */
const disegni = (pagina: Page) =>
  pagina.evaluate(() => {
    const trovati: string[] = [];
    const sbagliati: string[] = [];
    for (const nodo of document.querySelectorAll('body, body *')) {
      for (const quale of ['', '::before', '::after']) {
        const stile = getComputedStyle(nodo, quale);
        if (quale && stile.content === 'none') continue;
        const immagini = `${stile.backgroundImage} ${stile.borderImageSource}`;
        if (!immagini.includes('svg')) continue;
        const nome = `${nodo.tagName}.${nodo.getAttribute('class')}${quale}`;
        trovati.push(nome);
        if (!quale) {
          // I bordi dei pulsanti e delle finestre; ogni altro elemento deve essere nascosto a chi ascolta.
          const suo = nodo.matches('button, .bottone, dialog') || nodo.closest('[aria-hidden]');
          if (!suo) sbagliati.push(`${nome}: è un elemento`);
          continue;
        }
        if (stile.content !== '""') sbagliati.push(`${nome}: si legge`);
        const fuori = stile.position === 'absolute';
        if (fuori && stile.pointerEvents !== 'none') sbagliati.push(`${nome}: si tocca`);
      }
    }
    return { trovati, sbagliati };
  });

test.describe('senza movimento', () => {
  test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

  test('le decorazioni non si leggono e non si toccano', async ({ page, sito }) => {
    await scegliAspetto(page, 'scaffale');
    await apriLibreria(page, sito, LIBRI);
    for (const rotta of PAGINE) {
      await vai(page, rotta);
      const { trovati, sbagliati } = await disegni(page);
      expect(trovati.length, rotta).toBeGreaterThan(0);
      expect(sbagliati, rotta).toEqual([]);
    }
  });

  test('nella Vetrina non c’è nessuna decorazione, e Josefin Sans non si scarica', async ({
    page,
    sito,
  }) => {
    const josefin: string[] = [];
    page.on('request', (r) => r.url().includes('josefin') && josefin.push(r.url()));
    await scegliAspetto(page, 'vetrina');
    await apriLibreria(page, sito, LIBRI);
    for (const rotta of PAGINE) {
      await vai(page, rotta);
      expect((await disegni(page)).trovati, rotta).toEqual([]);
    }
    await vai(page, `#/libri/${NEVE}`);
    await expect(page.locator('.pagina-libro-copertina .segnalibro')).toHaveCount(0);
    expect(josefin).toEqual([]);
  });

  test('i titoli dei libri restano in Barlow Condensed', async ({ page, sito }) => {
    await scegliAspetto(page, 'scaffale');
    await apriLibreria(page, sito, LIBRI);
    const carattere = (selettore: string) =>
      page
        .locator(selettore)
        .first()
        .evaluate((n) => getComputedStyle(n).fontFamily.split(',')[0]?.replaceAll('"', ''));
    expect(await carattere('.in-evidenza h2')).toBe('Barlow Condensed');
    expect(await carattere('.scaffale h2')).toBe('Josefin Sans');
    expect(await carattere('.dorso-titolo')).toBe('Barlow Condensed');
    await vai(page, `#/libri/${NEVE}`);
    expect(await carattere('h1')).toBe('Barlow Condensed');
    expect(await carattere('#mia-lettura')).toBe('Josefin Sans');
    await vai(page, '#/diario');
    expect(await carattere('h1')).toBe('Josefin Sans');
  });

  test('i letti hanno il segnalibro d’oro, detto anche a parole', async ({ page, sito }) => {
    await scegliAspetto(page, 'scaffale');
    await apriLibreria(page, sito, LIBRI);
    const scelto = page.getByRole('region', { name: 'Libro scelto' });
    const segno = scelto.locator('.segnalibro');
    await expect(segno).toHaveCount(0);
    await expect(scelto.getByText('Letto', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: /^Quello che resta della neve/ }).click();
    await expect(segno).toBeVisible();
    await expect(scelto.getByText('Letto', { exact: true })).toBeAttached();
    const nastro = await segno.locator('.nastro').evaluate((n) => getComputedStyle(n).fill);
    expect(nastro).toBe(`rgb(${ORO.join(', ')})`);
  });

  test('la Libreria vuota ha un disegno, dopo i comandi', async ({ page, sito }) => {
    await scegliAspetto(page, 'scaffale');
    await page.goto(sito.url);
    const disegno = page.locator('.mensola-vuota');
    await expect(disegno).toBeVisible();
    await expect(disegno).toHaveAttribute('aria-hidden', 'true');
    const comando = page.getByRole('link', { name: 'Leggi come funziona' });
    const sotto = (await comando.boundingBox())?.y ?? 0;
    expect((await disegno.boundingBox())?.y).toBeGreaterThan(sotto);
    await page.getByRole('button', { name: 'Passa a Vetrina' }).click();
    await expect(disegno).toHaveCount(0);
  });

  for (const aspetto of ['vetrina', 'scaffale'] as const) {
    test(`l’immagine dell’anno, ${aspetto}: la cornice c’è solo in Scaffale`, async ({
      page,
      sito,
    }) => {
      const libri = LIBRI.map((libro): LibroFinto => {
        return { ...libro, lettura: { stato: 'letto', fine: '2026-03-01' } };
      });
      await scegliAspetto(page, aspetto);
      await apriLibreria(page, sito, libri, { rotta: '#/anno/2026' });
      const immagine = page.getByRole('img', { name: /^Anteprima/ });
      for (const formato of ['Post', 'Storia']) {
        await page.getByRole('radio', { name: formato }).check();
        await expect(page.getByRole('button', { name: 'Scarica' })).toBeEnabled();
        await expect(immagine).toHaveJSProperty('naturalHeight', formato === 'Post' ? 1350 : 1920);
        // Il lato sinistro della cornice, a mezza altezza.
        const colore = await immagine.evaluate(async (nodo) => {
          const elemento = nodo as HTMLImageElement;
          await elemento.decode();
          const tela = document.createElement('canvas');
          [tela.width, tela.height] = [elemento.naturalWidth, elemento.naturalHeight];
          const disegno = tela.getContext('2d');
          disegno?.drawImage(elemento, 0, 0);
          return [...(disegno?.getImageData(20, tela.height / 2, 1, 1).data ?? [])].slice(0, 3);
        });
        const lontano = Math.max(...colore.map((c, i) => Math.abs(c - (ORO[i] ?? 0))));
        if (aspetto === 'scaffale') expect(lontano, formato).toBeLessThan(40);
        else expect(lontano, formato).toBeGreaterThan(60);
      }
    });
  }

  test('con «riduci movimento» il sole non si vede', async ({ page, sito }) => {
    await scegliAspetto(page, 'scaffale');
    await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${DA_LEGGERE}` });
    await segnaLetto(page);
    await expect(page.locator('.sole')).toBeHidden();
  });
});

async function segnaLetto(pagina: Page) {
  await pagina.getByRole('button', { name: 'Modifica la lettura' }).click();
  await pagina.getByLabel('A che punto sei').selectOption({ label: 'Letto' });
  await pagina.getByRole('button', { name: 'Salva la lettura' }).click();
  await expect(pagina.getByRole('button', { name: 'Modifica la lettura' })).toBeVisible();
}

test.describe('con il movimento', () => {
  test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'no-preference' } });

  test('segnando un libro come letto si apre un sole, per meno di mezzo secondo', async ({
    page,
    sito,
  }) => {
    await scegliAspetto(page, 'scaffale');
    await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${DA_LEGGERE}` });
    await page.evaluate(() => {
      document.addEventListener('animationstart', (e) => {
        if (e.animationName !== 'sorge') return;
        const { duration, delay } =
          (e.target as Element).getAnimations()[0]?.effect?.getTiming() ?? {};
        document.body.dataset.sole = String(Number(duration) + Number(delay));
      });
    });
    await segnaLetto(page);
    const durata = () => page.locator('body').getAttribute('data-sole');
    await expect.poll(durata).not.toBeNull();
    expect(Number(await durata())).toBeLessThan(500);
    // Finito, non resta nulla: né un disegno, né un posto vuoto accanto al titolo.
    const sole = page.locator('.sole');
    await expect.poll(() => sole.evaluate((n) => getComputedStyle(n).opacity)).toBe('0');
    const alto = () =>
      page.locator('#mia-lettura').evaluate((n) => n.getBoundingClientRect().height);
    const con = await alto();
    await sole.evaluate((n) => n.remove());
    expect(await alto()).toBe(con);
  });

  test('un libro già letto, o in Vetrina, non fa aprire nulla', async ({ page, sito }) => {
    await scegliAspetto(page, 'scaffale');
    await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${NEVE}` });
    await segnaLetto(page);
    await expect(page.locator('.sole')).toHaveCount(0);
    await vai(page, '#/impostazioni');
    await page.getByRole('radio', { name: /Vetrina/ }).check();
    await vai(page, `#/libri/${DA_LEGGERE}`);
    await segnaLetto(page);
    await expect(page.locator('.sole')).toHaveCount(0);
  });
});

test('Josefin Sans non è tra i file di tutti, ma in Scaffale c’è anche senza rete', async ({
  page,
  sito,
}) => {
  const tenuto = () =>
    page.evaluate(async () => {
      const chiavi = await Promise.all(
        (await caches.keys()).map(async (nome) => (await caches.open(nome)).keys()),
      );
      return chiavi.flat().filter(({ url }) => url.includes('josefin')).length;
    });
  await page.goto(sito.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  expect(await tenuto()).toBe(0);
  await page.getByRole('button', { name: 'Passa a Scaffale' }).click();
  await expect.poll(tenuto).toBeGreaterThan(0);

  await sito.spegni();
  await page.reload();
  await expect(page.locator('h1')).toBeVisible();
  const caricato = await page.evaluate(async () => {
    const caratteri = await document.fonts.load('600 40px "Josefin Sans"', 'Libreria');
    return caratteri.map(({ status }) => status);
  });
  expect(caricato).toEqual(['loaded']);
});
