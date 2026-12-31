import type { Page } from '@playwright/test';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

// La copertina che si posa nella cornice dello Scaffale, quella che cresce in Vetrina e il passaggio
// tra le pagine del menu.

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const COLORI = ['#7d1d3f', '#1d5c63', '#efeae0', '#b3402a', '#22304e', '#e2a33f', '#2f6b57'];
const NOMI = ['Il faro di carta', 'Quello che resta della neve', 'Mare', 'Il treno dei bugiardi'];
const LIBRI = Array.from(
  { length: 40 },
  (_, i): LibroFinto => ({
    id: `moro-libro-${i}-${String(i).padStart(6, 'a')}`,
    titolo: `${NOMI[i % 4]} ${i}`,
    autori: ['Ada Moro'],
    pagine: 100 + ((i * 97) % 800),
    ...(i % 5 && { foto: [COLORI[i % 7] ?? '', COLORI[(i + 3) % 7]] }),
    lettura: { stato: 'letto' },
  }),
);
const dorso = (pagina: Page, i: number) => pagina.locator(`#dorso-${LIBRI[i]?.id}`);
const idDorso = (i: number) => `dorso-${LIBRI[i]?.id}`;
const cornice = (pagina: Page) => pagina.locator('.in-evidenza .cornice');
const strati = (pagina: Page) => pagina.locator('.strato');
/** Di quanto si alza il dorso scelto. */
const ALZATO = 'matrix(1, 0, 0, 1, 0, -18)';
const titolo = (pagina: Page) =>
  pagina.getByRole('region', { name: 'Libro scelto' }).getByRole('heading');

async function apriScaffale(pagina: Page, sito: Parameters<typeof apriLibreria>[1]) {
  await pagina.addInitScript(() => localStorage.setItem('aspetto', 'scaffale'));
  await apriLibreria(pagina, sito, LIBRI);
  await expect(dorso(pagina, 0)).toBeVisible();
  await pagina.evaluate(() => document.fonts.ready);
}

test('Scaffale: il dorso si alza e resta, la copertina nuova si posa nella cornice ferma', async ({
  page,
  sito,
}) => {
  await apriScaffale(page, sito);
  const fermo = await cornice(page).boundingBox();
  await expect(dorso(page, 0)).toHaveCSS('transform', ALZATO);
  const durante = await page.evaluate(async (id) => {
    const quadro = document.querySelector('.in-evidenza .cornice');
    document.getElementById(id)?.click();
    // Si aspetta che la copertina nuova sia pronta: allora partono tutti e due i movimenti.
    while (!document.querySelector('.strato:not(:only-child):last-child:not([data-attende])'))
      await new Promise((f) => requestAnimationFrame(f));
    const moti = quadro?.getAnimations({ subtree: true }) ?? [];
    const dati = moti.map((m) => m.effect as KeyframeEffect);
    return {
      cornice: quadro?.getBoundingClientRect().toJSON() as DOMRect,
      tempi: dati.map((d) => [d.getTiming().duration, d.getTiming().easing]),
      da: dati.at(-1)?.getKeyframes()[0]?.transform,
      proprieta: [
        ...new Set(dati.flatMap((d) => d.getKeyframes().flatMap((k) => Object.keys(k)))),
      ].sort(),
    };
  }, idDorso(2));
  expect(durante.cornice.y).toBeCloseTo(fermo?.y ?? 0, 0);
  expect(durante.cornice.height).toBeCloseTo(fermo?.height ?? 0, 0);
  expect(durante.tempi).toEqual([
    [220, 'ease-out'],
    [380, 'cubic-bezier(0.2, 0.75, 0.25, 1)'],
  ]);
  expect(durante.da).toBe('translateY(18px) scale(0.965)');
  // Solo ciò che il browser muove da sé, senza rifare i conti della pagina.
  expect(durante.proprieta).toEqual([
    'composite',
    'computedOffset',
    'easing',
    'offset',
    'opacity',
    'transform',
  ]);
  await expect(strati(page)).toHaveCount(1);
  await expect(titolo(page)).toHaveText('Mare 2');
  await expect(dorso(page, 2)).toHaveCSS('transform', ALZATO);
  await expect(dorso(page, 0)).toHaveCSS('transform', 'none');
  // Sulla mensola non manca nessuno.
  for (const i of [0, 2]) await expect(dorso(page, i).locator('.dorso-titolo')).toBeVisible();
});

test('Scaffale: toccando in fretta la cornice non si svuota, e resta l’ultimo', async ({
  page,
  sito,
}) => {
  await apriScaffale(page, sito);
  const { salti, vuota, massimo } = await page.evaluate(async (ids) => {
    const fotogramma = () => new Promise((f) => requestAnimationFrame(f));
    const visti = () =>
      [...document.querySelectorAll('.strato:not([data-attende])')].map((n) =>
        Number(getComputedStyle(n).opacity),
      );
    const esito = { salti: 0, vuota: 0, massimo: 0 };
    for (const id of ids) {
      const prima = visti();
      document.getElementById(id)?.click();
      const dopo = visti();
      // Al tocco ciò che si vede resta com'è: niente scatti.
      prima.forEach((o, k) => {
        if (Math.abs(o - (dopo[k] ?? 0)) > 0.02) esito.salti++;
      });
      for (let k = 0; k < 6; k++) {
        await fotogramma();
        const ora = visti();
        if (!ora.length) esito.vuota++;
        esito.massimo = Math.max(esito.massimo, ora.length);
      }
    }
    return esito;
  }, [2, 1, 4, 3, 0, 5, 2, 3, 1].map(idDorso));
  expect({ salti, vuota }).toEqual({ salti: 0, vuota: 0 });
  expect(massimo).toBeLessThan(8);
  await expect(titolo(page)).toHaveText('Quello che resta della neve 1');
  await expect(strati(page)).toHaveCount(1);
  await expect(page.locator('.dorso[aria-pressed="true"]')).toHaveCount(1);
  await expect(dorso(page, 1)).toHaveAttribute('aria-pressed', 'true');
  // La copertina è quella del suo libro.
  const colore = await cornice(page)
    .locator('img')
    .evaluate(async (foto: HTMLImageElement) => {
      await foto.decode();
      const tela = new OffscreenCanvas(1, 1).getContext('2d');
      tela?.drawImage(foto, 0, 0, 1, 1, 0, 0, 1, 1);
      return [...(tela?.getImageData(0, 0, 1, 1).data ?? [])].slice(0, 3);
    });
  [0x1d, 0x5c, 0x63].forEach((atteso, k) => {
    expect(Math.abs((colore[k] ?? 0) - atteso)).toBeLessThan(12);
  });
});

test('Scaffale: se la copertina tarda resta quella di prima, ma solo per un istante', async ({
  page,
  sito,
}) => {
  await apriScaffale(page, sito);
  await expect(cornice(page).locator('.cartoncino')).toBeVisible();
  // Da qui in poi nessuna foto finisce di caricarsi.
  await page.evaluate(() => {
    HTMLImageElement.prototype.decode = () => new Promise(() => {});
  });
  const { prima, dopo } = await page.evaluate(async (id) => {
    const inizio = performance.now();
    document.getElementById(id)?.click();
    const vecchia = document.querySelector('.strato:first-child');
    await new Promise((f) => setTimeout(f, 100));
    const prima = {
      vecchia: Number(vecchia && getComputedStyle(vecchia).opacity),
      nuova: document.querySelectorAll('.strato[data-attende]').length,
    };
    while (document.querySelector('.strato[data-attende]'))
      await new Promise((f) => requestAnimationFrame(f));
    return { prima, dopo: performance.now() - inizio };
  }, idDorso(2));
  expect(prima).toEqual({ vecchia: 1, nuova: 1 });
  expect(dopo).toBeGreaterThan(200);
  expect(dopo).toBeLessThan(600);
  await expect(strati(page)).toHaveCount(1);
  await expect(titolo(page)).toHaveText('Mare 2');
});

test('Vetrina: la copertina cresce nella scheda e rientra dov’era', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI);
  await page.evaluate(() => scrollTo(0, 1_600));
  await page.waitForTimeout(300);
  // Una tutta a schermo: toccandone una coperta dalla barra l'elenco si sposterebbe prima.
  const quale = await page.evaluate(() =>
    [...document.querySelectorAll('.tessera')]
      .find((n) => {
        const { top, bottom } = n.getBoundingClientRect();
        return top > 60 && bottom < innerHeight - 90;
      })
      ?.getAttribute('href'),
  );
  const tessera = page.locator(`.tessera[href="${quale}"]`);
  const prima = await tessera.boundingBox();
  await tessera.click();
  await expect(page.locator('.crescita')).toHaveCount(1);
  await expect(page.locator('.pagina-libro')).toBeVisible();
  await expect(page.locator('.crescita')).toHaveCount(0);
  await expect(page.locator('.pagina-libro-copertina > .faccia')).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await page.goBack();
  await expect(page.locator('.crescita')).toHaveCount(1);
  await expect(page.locator('.crescita')).toHaveCount(0);
  await expect(page.locator('[data-attesa]')).toHaveCount(0);
  const dopo = await tessera.boundingBox();
  expect(dopo?.y).toBeCloseTo(prima?.y ?? 0, 0);
  await expect(tessera.locator('.faccia')).toBeVisible();
});

test('tra le voci del menu la pagina scorre, il segno si sposta e si può toccare subito', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI);
  await expect(page.locator('.griglia')).toBeVisible();
  const passa = (nome: string) =>
    page.evaluate(async (voce) => {
      [...document.querySelectorAll<HTMLElement>('.navigazione a')]
        .find((n) => n.textContent?.includes(voce))
        ?.click();
      const fotogramma = () => new Promise((f) => requestAnimationFrame(f));
      await fotogramma();
      await fotogramma();
      const moti = document.getAnimations().map((m) => m.effect as KeyframeEffect);
      const pagina = moti.find((m) => m.target?.tagName === 'MAIN');
      const { x = 0, y = 0 } = document.querySelector('h1')?.getBoundingClientRect() ?? {};
      return {
        da: String(pagina?.getKeyframes()[0]?.transform),
        segno: moti.some((m) => m.pseudoElement === '::after'),
        toccabile: document.elementFromPoint(x + 5, y + 5)?.closest('h1') !== null,
        largo: document.documentElement.scrollWidth <= innerWidth,
      };
    }, nome);
  const avanti = { da: 'translateX(1.75rem)', segno: true, toccabile: true, largo: true };
  expect(await passa('Diario')).toEqual(avanti);
  expect(await passa('Amici')).toEqual({ ...avanti, da: 'translateX(-1.75rem)' });
});

test.describe('con «riduci movimento»', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('il cambio è immediato ovunque', async ({ page, sito }) => {
    await apriScaffale(page, sito);
    const quanti = (selettore: string) =>
      page.evaluate(async (s) => {
        document.querySelector<HTMLElement>(s)?.click();
        await new Promise((f) => requestAnimationFrame(f));
        return {
          strati: document.querySelectorAll('.strato:not(:only-child), .crescita').length,
          moti: document.getAnimations().length,
        };
      }, selettore);
    const niente = { strati: 0, moti: 0 };
    expect(await quanti(`#dorso-${LIBRI[2]?.id}`)).toEqual(niente);
    await expect(titolo(page)).toHaveText('Mare 2');
    await expect(dorso(page, 2)).toHaveCSS('transform', ALZATO);
    await expect(strati(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Passa a Vetrina' }).click();
    await expect(page.locator('.griglia')).toBeVisible();
    expect(await quanti('.tessera')).toEqual(niente);
    await expect(page.locator('.pagina-libro')).toBeVisible();
    expect(await quanti('.navigazione a[href="#/diario"]')).toEqual(niente);
  });
});

test('le tinte: tre per aspetto, ognuno ricorda la sua, e ci sono già al primo disegno', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI.slice(0, 3), { rotta: '#/impostazioni' });
  const colori = page.getByRole('group', { name: 'Colore' }).getByRole('radio');
  const barra = page.locator('meta[name="theme-color"]').first();
  const fondo = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await expect(colori).toHaveCount(3);
  await expect(page.getByRole('radio', { name: 'Limone' })).toBeChecked();
  await page.getByRole('radio', { name: 'Limone' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Salvia' })).toBeChecked();
  expect(await fondo()).toBe('rgb(229, 238, 230)');
  await expect(barra).toHaveAttribute('content', '#e5eee6');

  await page.getByRole('radio', { name: /Scaffale/ }).check();
  await expect(page.getByRole('radio', { name: 'Verde bosco' })).toBeChecked();
  await page.getByRole('radio', { name: 'Blu notte' }).check();
  expect(await fondo()).toBe('rgb(22, 41, 74)');
  await page.getByRole('radio', { name: /Vetrina/ }).check();
  await expect(page.getByRole('radio', { name: 'Salvia' })).toBeChecked();
  await page.getByRole('radio', { name: /Scaffale/ }).check();

  // Anche l'emblema ha un colore: i due non si disturbano.
  await page.goto(`${sito.url}#/amici/anna`);
  await page.getByRole('button', { name: 'Emblema', exact: true }).click();
  await page.getByRole('button', { name: /Colore$/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Oliva' }).check();
  await page.keyboard.press('Escape');
  await page.goto(`${sito.url}#/impostazioni`);
  await expect(page.getByRole('radio', { name: 'Blu notte' })).toBeChecked();

  // L'app non arriva mai: resta solo ciò che si vede prima che parta.
  await page.route('**/assets/index-*.js', (rotta) => rotta.abort());
  await page.reload();
  expect(await fondo()).toBe('rgb(22, 41, 74)');
  await expect(barra).toHaveAttribute('content', '#16294a');

  // Una tinta che questa versione non conosce vale come nessuna.
  await page.evaluate(() => localStorage.setItem('colore-scaffale', 'viola'));
  await page.reload();
  expect(await fondo()).toBe('rgb(23, 57, 47)');
});
