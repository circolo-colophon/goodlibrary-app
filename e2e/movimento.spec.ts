import type { Page } from '@playwright/test';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

// Il libro che esce dallo Scaffale, la copertina che cresce in Vetrina e il passaggio tra le pagine
// del menu. WebKit nelle fotografie appiattisce il 3D: lì il volo si guarda solo nei video.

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
const inVolo = (pagina: Page) => pagina.locator('.volo');
const titolo = (pagina: Page) =>
  pagina.getByRole('region', { name: 'Libro scelto' }).getByRole('heading');

async function apriScaffale(pagina: Page, sito: Parameters<typeof apriLibreria>[1]) {
  await pagina.addInitScript(() => localStorage.setItem('aspetto', 'scaffale'));
  await apriLibreria(pagina, sito, LIBRI);
  await expect(dorso(pagina, 0)).toBeVisible();
  await pagina.evaluate(() => document.fonts.ready);
}

test('Scaffale: il libro si sfila e arriva in cornice, quello di prima torna a posto', async ({
  page,
  sito,
}) => {
  await apriScaffale(page, sito);
  await expect(page.locator('.dorso[data-via]')).toHaveCount(1);
  await dorso(page, 2).click();
  await expect(inVolo(page)).toHaveCount(2);
  await expect(titolo(page)).toHaveText('Mare 2');
  // Via tutti e due, ma i pulsanti ci sono ancora, con il loro nome.
  await expect(page.locator('.dorso[data-via]')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Mare 2, Ada Moro' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const { durate, proprieta } = await page.evaluate(() => {
    const moti = [...document.querySelectorAll('.voli')].flatMap((n) =>
      n.getAnimations({ subtree: true }),
    );
    return {
      durate: moti.map((m) => Number(m.effect?.getTiming().duration)),
      proprieta: [
        ...new Set(
          moti.flatMap((m) =>
            (m.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k)),
          ),
        ),
      ].sort(),
    };
  });
  expect(Math.max(...durate)).toBeLessThanOrEqual(1_050);
  expect(Math.min(...durate)).toBeGreaterThan(600);
  // Solo ciò che il browser muove da sé, senza rifare i conti della pagina.
  expect(proprieta).toEqual([
    'composite',
    'computedOffset',
    'easing',
    'offset',
    'opacity',
    'transform',
  ]);
  await expect(inVolo(page)).toHaveCount(0, { timeout: 3_000 });
  await expect(page.locator('.dorso[data-via]')).toHaveCount(1);
  await expect(dorso(page, 0).locator('.dorso-titolo')).toHaveCount(1);
  await expect(page.locator('.in-evidenza')).not.toHaveAttribute('data-vuota');
});

test('Scaffale: scegliendo un altro libro a metà strada nessuno salta', async ({ page, sito }) => {
  await apriScaffale(page, sito);
  await dorso(page, 2).click();
  await page.waitForTimeout(350);
  const salto = async (i: number) =>
    page.evaluate(async (id) => {
      const dove = () =>
        [...document.querySelectorAll('.scatola')].map((n) => n.getBoundingClientRect());
      // Fermi un istante, altrimenti si misurerebbe anche la strada fatta nel frattempo.
      const moti = document.querySelector('.voli')?.getAnimations({ subtree: true }) ?? [];
      const prima = dove();
      const quando = moti.map((m) => m.currentTime);
      document.getElementById(id)?.click();
      moti.forEach((m, k) => {
        m.currentTime = quando[k] ?? 0;
      });
      const dopo = dove();
      return Math.max(
        ...prima.map((r, k) => Math.hypot(r.x - (dopo[k]?.x ?? 1e4), r.y - (dopo[k]?.y ?? 1e4))),
      );
    }, `dorso-${LIBRI[i]?.id}`);
  expect(await salto(0)).toBeLessThan(3);
  await expect(titolo(page)).toHaveText('Il faro di carta 0');
  await page.waitForTimeout(150);
  expect(await salto(4)).toBeLessThan(3);
  await expect(inVolo(page)).toHaveCount(0, { timeout: 4_000 });
  await expect(titolo(page)).toHaveText('Il faro di carta 4');
  await expect(page.locator('.dorso[data-via]')).toHaveCount(1);
  await expect(dorso(page, 4)).toHaveAttribute('data-via');
});

test('Scaffale: all’arrivo la copertina in volo e quella ferma sono uguali', async ({
  page,
  sito,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'nelle fotografie il 3D è appiattito');
  await apriScaffale(page, sito);
  for (const i of [2, 5]) {
    await dorso(page, i).click();
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      for (const moto of document.getAnimations()) {
        moto.pause();
        moto.currentTime = Number(moto.effect?.getComputedTiming().endTime) - 0.01;
      }
    });
    const clip = await page.locator('.in-evidenza > .faccia').boundingBox();
    if (!clip) throw new Error('cornice');
    const prima = await page.screenshot({ clip });
    await page.evaluate(() => {
      for (const moto of document.getAnimations()) moto.finish();
    });
    await expect(inVolo(page)).toHaveCount(0);
    const dopo = await page.screenshot({ clip });
    const diversi = await page.evaluate(
      async (due) => {
        const [a, b] = await Promise.all(
          due.map(async (base64) => {
            const byte = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
            const foto = await createImageBitmap(new Blob([byte], { type: 'image/png' }));
            // A misura di pixel CSS: mezzo pixel del telefono sull'orlo delle lettere non si nota.
            const [largo, alto] = [foto.width, foto.height].map((n) =>
              Math.round(n / devicePixelRatio),
            ) as [number, number];
            const disegno = new OffscreenCanvas(largo, alto).getContext('2d');
            if (!disegno) return [];
            disegno.imageSmoothingQuality = 'high';
            disegno.drawImage(foto, 0, 0, largo, alto);
            return disegno.getImageData(0, 0, largo, alto).data;
          }),
        );
        let quanti = 0;
        for (let k = 0; k < (a?.length ?? 0); k++) {
          if (Math.abs((a?.[k] ?? 0) - (b?.[k] ?? 0)) > 48) quanti++;
        }
        return quanti / (a?.length || 1);
      },
      [prima, dopo].map((p) => p.toString('base64')),
    );
    expect(diversi, `libro ${i}`).toBeLessThan(0.005);
  }
});

test('Scaffale: se la mensola non si vede basta una dissolvenza, e scorrendo si finisce subito', async ({
  page,
  sito,
}) => {
  await apriScaffale(page, sito);
  await page.evaluate(() => scrollTo(0, 1_400));
  await page.waitForTimeout(300);
  const visibile = await page.evaluate(() => {
    const fine = document.querySelector('.in-evidenza')?.getBoundingClientRect().bottom ?? 0;
    return [...document.querySelectorAll('.dorso')].find((n) => {
      const { top, bottom } = n.getBoundingClientRect();
      return top > fine && bottom < innerHeight - 80;
    })?.id;
  });
  // Tutto nella pagina: la dissolvenza dura un quinto di secondo.
  const dopo = await page.evaluate(async (id) => {
    const quanti = (selettore: string) => document.querySelectorAll(selettore).length;
    document.getElementById(id ?? '')?.click();
    await new Promise((f) => requestAnimationFrame(f));
    const subito = {
      sfumano: quanti('.volo[data-sfuma]'),
      volano: quanti('.volo:not([data-sfuma])'),
    };
    scrollBy(0, 40);
    await new Promise((f) => setTimeout(f, 300));
    return { ...subito, restano: quanti('.volo') };
  }, visibile);
  expect(dopo).toEqual({ sfumano: 1, volano: 1, restano: 0 });
  await expect(page.locator(`#${visibile}`)).toHaveAttribute('data-via');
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
          strati: document.querySelectorAll('.voli, .crescita').length,
          moti: document.getAnimations().length,
        };
      }, selettore);
    const niente = { strati: 0, moti: 0 };
    expect(await quanti(`#dorso-${LIBRI[2]?.id}`)).toEqual(niente);
    await expect(titolo(page)).toHaveText('Mare 2');
    await expect(page.locator('.in-evidenza')).not.toHaveAttribute('data-vuota');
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

  // Il colore dell'emblema si sceglie nella stessa pagina: i due non si disturbano.
  await page.getByRole('button', { name: 'Cambia l’emblema' }).click();
  await page.getByRole('button', { name: /Colore$/ }).click();
  await page.getByRole('dialog').getByRole('radio', { name: 'Oliva' }).check();
  await page.keyboard.press('Escape');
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
