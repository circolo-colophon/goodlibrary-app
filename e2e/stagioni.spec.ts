import type { Page } from '@playwright/test';
import type { Effetto } from '../src/dominio/stagioni';
import { apriLibreria, idCopia, type LibroFinto, LIBRI as MIEI } from './libreriaInventata';
import { expect, type Sito, test } from './sito';

// Neve, petali, lucciole e foglie dietro a Libreria, Amici e Diario: quando ci sono, dove, e che cosa li ferma.

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'no-preference' } });

const SCHERMI = { telefono: { width: 360, height: 740 }, computer: { width: 1280, height: 900 } };
const NEVE = '2026-12-20';
/** Bea ha uno dei miei libri, e l'ha recensito: la sua pagina e le attività hanno che cosa mostrare. */
const LIBRI = MIEI.map((libro, i): LibroFinto => {
  const diBea = { stato: 'letto', fine: '2026-11-01', voto: 4, recensione: 'Si legge.' } as const;
  return i === 1 ? { ...libro, diBea } : libro;
});
/** Le pagine che hanno gli effetti. */
const CON = ['#/libri', '#/amici', '#/amici/bea', '#/amici/anna', '#/diario', '#/statistiche'];
const aria = (pagina: Page) => pagina.locator('.stagione');
const giorno = (pagina: Page, quale: string) =>
  pagina.clock.setFixedTime(new Date(`${quale}T12:00:00`));

async function apri(
  pagina: Page,
  sito: Sito,
  {
    quando = NEVE,
    aspetto = 'vetrina',
    rotta = '#/libri',
  }: { quando?: string; aspetto?: 'vetrina' | 'scaffale'; rotta?: string } = {},
) {
  await giorno(pagina, quando);
  await pagina.addInitScript((a) => {
    if (!localStorage.getItem('aspetto')) localStorage.setItem('aspetto', a);
  }, aspetto);
  await apriLibreria(pagina, sito, LIBRI, { rotta, effetti: true });
}

const vai = (pagina: Page, rotta: string) =>
  pagina.evaluate((r) => {
    location.hash = r;
  }, rotta);

/** Abbastanza perché l'effetto parta, se deve: i libri ci sono già, e nulla si muove più. */
async function niente(pagina: Page) {
  await pagina.waitForTimeout(1_200);
  await expect(aria(pagina)).toHaveCount(0);
}

/** In quale stato sono i movimenti di fondo, e quanti. */
const moti = (pagina: Page) =>
  pagina.evaluate(() => {
    const stati: Record<string, number> = {};
    for (const { id, playState } of document.getAnimations())
      if (id === 'di-fondo') stati[playState] = (stati[playState] ?? 0) + 1;
    return stati;
  });

const GIORNI: [giorno: string, effetto: Effetto | null][] = [
  ['2026-12-07', null],
  ['2026-12-08', 'neve'],
  ['2026-12-31', 'neve'],
  ['2027-01-01', 'neve'],
  ['2027-01-06', 'neve'],
  ['2027-01-07', null],
  ['2027-03-20', null],
  ['2027-03-21', 'petali'],
  ['2027-04-20', 'petali'],
  ['2027-04-21', null],
  ['2027-05-31', null],
  ['2027-06-01', 'lucciole'],
  ['2027-06-30', 'lucciole'],
  ['2027-07-01', null],
  ['2027-09-30', null],
  ['2027-10-01', 'foglie'],
  ['2027-11-02', 'foglie'],
  ['2027-11-03', null],
];

for (const [nome, viewport] of Object.entries(SCHERMI)) {
  const largo = nome === 'computer';
  test.describe(nome, () => {
    test.use({ viewport });

    test('ogni periodo ha il suo effetto, dal primo giorno all’ultimo', async ({ page, sito }) => {
      test.setTimeout(90_000);
      await apri(page, sito, { rotta: '#/impostazioni' });
      const quanti = { neve: 80, petali: 28, lucciole: 24, foglie: 22 };
      for (const [quando, effetto] of GIORNI) {
        await test.step(quando, async () => {
          await giorno(page, quando);
          await vai(page, '#/libri');
          await expect(page.locator('.tessera').first()).toBeVisible();
          if (!effetto) return niente(page);
          await expect(aria(page)).toHaveAttribute('data-stagione', effetto);
          await expect(aria(page).locator('i')).toHaveCount(
            Math.round(quanti[effetto] * (largo ? 1.7 : 1)),
          );
        });
        await vai(page, '#/impostazioni');
        await expect(aria(page)).toHaveCount(0);
      }
    });

    test('se il giorno cambia ad app aperta, vale dalla volta dopo', async ({ page, sito }) => {
      await apri(page, sito, { quando: '2027-01-06' });
      await expect(aria(page)).toHaveAttribute('data-stagione', 'neve');
      await giorno(page, '2027-01-07');
      await page.getByRole('button', { name: 'Passa a Scaffale' }).click();
      await expect(page.locator('.dorso').first()).toBeVisible();
      await expect(aria(page)).toHaveAttribute('data-stagione', 'neve');
      // La volta dopo è anche un'altra pagina che ha gli effetti.
      await vai(page, '#/diario');
      await niente(page);
      await giorno(page, '2027-10-01');
      await niente(page);
      await vai(page, '#/libri');
      await expect(aria(page)).toHaveAttribute('data-stagione', 'foglie');
    });

    for (const aspetto of ['vetrina', 'scaffale'] as const) {
      test(`${aspetto}: sta dietro a tutto, non si tocca, non si legge e non sposta nulla`, async ({
        page,
        sito,
      }) => {
        await apri(page, sito, { aspetto });
        for (const rotta of CON) {
          await vai(page, rotta);
          await expect(page.locator('main h1').first(), rotta).toBeAttached();
          await expect(aria(page), rotta).toHaveCount(1);
          // Le copertine e i colori che arrivano dopo sposterebbero qualcosa da sé.
          await page.waitForTimeout(500);
          const esito = await page.evaluate(() => {
            const aria = document.querySelector<HTMLElement>('.stagione');
            if (!aria) throw new Error('manca');
            const posti = () =>
              JSON.stringify([
                document.documentElement.scrollWidth,
                document.documentElement.scrollHeight,
                ...[
                  ...document.querySelectorAll(
                    '#radice *:not(.stagione-fascia, .stagione-fascia *)',
                  ),
                ].map((n) => {
                  const { x, y, width, height } = n.getBoundingClientRect();
                  return [x, y, width, height].map(Math.round);
                }),
              ]);
            const stile = getComputedStyle(aria);
            const con = posti();
            const largo = document.documentElement.scrollWidth <= innerWidth;
            const toccati = [...Array(200).keys()].filter((i) => {
              const punto = [
                (i % 10) * (innerWidth / 10) + 9,
                Math.floor(i / 10) * 30 + 9,
              ] as const;
              return document
                .elementsFromPoint(...punto)
                .some((n) => n.closest('.stagione, .stagione-fascia'));
            }).length;
            const fascia = document.querySelector<HTMLElement>('.stagione-fascia');
            aria.style.display = 'none';
            if (fascia) fascia.style.display = 'none';
            const senza = posti();
            aria.style.display = '';
            if (fascia) fascia.style.display = '';
            return {
              fermi: con === senza,
              largo,
              toccati,
              nascosto: aria.getAttribute('aria-hidden'),
              testo: aria.textContent,
              sotto: stile.zIndex,
              // Le squame sono il `::before` di `body`, con lo stesso `z-index`: chi viene dopo le copre.
              inFondo: aria.parentElement === document.body && !aria.nextElementSibling,
              squame: getComputedStyle(document.body, '::before').zIndex,
            };
          });
          expect(esito, rotta).toEqual({
            fermi: true,
            largo: true,
            toccati: 0,
            nascosto: 'true',
            testo: '',
            sotto: '-1',
            inFondo: true,
            squame: aspetto === 'scaffale' ? '-1' : 'auto',
          });
        }
      });
    }

    test('Scaffale: passa anche dietro al libro scelto, e i dorsi restano coperti', async ({
      page,
      sito,
    }) => {
      await apri(page, sito, { aspetto: 'scaffale' });
      const gemelli = page.locator('.in-evidenza .stagione-gemelli');
      const quanti = largo ? 136 : 80;
      /** Di quanto il gemello più lontano è fuori posto, in pixel e in millesimi. */
      const scarto = () =>
        page.evaluate(() => {
          const [pezzi, copie] = ['.stagione i', '.stagione-gemelli i'].map((quali) => [
            ...document.querySelectorAll(quali),
          ]);
          let [spazio, tempo] = [0, 0];
          pezzi?.forEach((pezzo, i) => {
            const copia = copie?.[i];
            if (!copia) throw new Error('manca un gemello');
            const [a, b] = [pezzo.getBoundingClientRect(), copia.getBoundingClientRect()];
            spazio = Math.max(spazio, Math.abs(a.x - b.x), Math.abs(a.y - b.y));
            const [x, y] = [pezzo, copia].map((n) => Number(n.getAnimations()[0]?.currentTime));
            tempo = Math.max(tempo, Math.abs(Number(x) - Number(y)));
          });
          return { insieme: spazio < 0.5 && tempo < 1, quanti: copie?.length };
        });
      const bene = { insieme: true, quanti };
      await expect(gemelli.locator('i')).toHaveCount(quanti);
      await expect.poll(scarto).toEqual(bene);
      // Anche scorrendo, quando la fascia si ferma in alto.
      await page.evaluate(() => scrollTo(0, 300));
      await page.waitForTimeout(300);
      expect(await scarto()).toEqual(bene);
      const stile = await page.evaluate(() => {
        const fascia = document.querySelector<HTMLElement>('.in-evidenza');
        const finestra = fascia?.querySelector<HTMLElement>('.stagione-fascia');
        if (!fascia || !finestra) throw new Error('manca');
        const [f, d] = [fascia, finestra].map((n) => n.getBoundingClientRect());
        return {
          fondo: getComputedStyle(fascia).backgroundColor,
          uguale: f?.width === d?.width && f?.height === d?.height,
          sotto: getComputedStyle(finestra).zIndex,
          ritaglio: getComputedStyle(finestra).clipPath.startsWith('inset(0'),
          nascosta: finestra.getAttribute('aria-hidden'),
          largo: document.documentElement.scrollWidth <= innerWidth,
        };
      });
      expect(stile).toEqual({
        fondo: await page.evaluate(
          () => getComputedStyle(document.documentElement).backgroundColor,
        ),
        uguale: true,
        sotto: '-1',
        ritaglio: true,
        nascosta: 'true',
        largo: true,
      });
      // Chi esce ricomincia insieme al suo gemello.
      await page.evaluate(async () => {
        const nodo = document.querySelector('.stagione i');
        const questo = nodo?.getAnimations()[0];
        questo?.finish();
        while (nodo?.getAnimations()[0] === questo) await new Promise((f) => setTimeout(f, 20));
      });
      await expect.poll(scarto).toEqual(bene);
      // Nascondendo l'app si fermano insieme, e insieme riprendono.
      for (const [stato, quale] of [
        ['hidden', 'paused'],
        ['visible', 'running'],
      ] as const) {
        await page.evaluate((s) => {
          Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
        }, stato);
        await expect.poll(() => moti(page)).toEqual({ [quale]: quanti * 2 });
        await expect.poll(scarto).toEqual(bene);
      }
      await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await expect.poll(async () => (await scarto()).insieme).toBe(true);
      await page.setViewportSize(viewport);
      await expect.poll(scarto).toEqual(bene);
      // Cambiando pagina i gemelli spariscono, tornando ci sono di nuovo.
      await vai(page, '#/diario');
      await expect.poll(() => moti(page)).toEqual({ running: quanti });
      await vai(page, '#/libri');
      await expect(gemelli.locator('i')).toHaveCount(quanti);
      await expect.poll(scarto).toEqual(bene);
      await vai(page, '#/impostazioni');
      await expect.poll(() => moti(page)).toEqual({});
    });

    test('parte solo quando i libri si vedono', async ({ page, sito }) => {
      await page.addInitScript(() => {
        new MutationObserver((cambi) => {
          const nuovo = cambi
            .flatMap(({ addedNodes }) => [...addedNodes])
            .find((n) => n instanceof HTMLElement && n.className === 'stagione');
          if (!nuovo) return;
          const facce = [...document.querySelectorAll('.faccia:not(.cartoncino)')];
          const pronte = facce.filter((n) => n.querySelector('img')?.complete).length;
          document.body.dataset.pronte = `${pronte} di ${facce.length}`;
        }).observe(document, { childList: true, subtree: true });
      });
      await apri(page, sito);
      await expect(aria(page)).toHaveCount(1);
      // Il libro in lettura sta anche nel riquadro: quattro copertine per tre foto.
      await expect(page.locator('body')).toHaveAttribute('data-pronte', /^([1-9]\d*) di \1$/);
    });

    for (const rotta of CON.slice(1)) {
      test(`parte anche aprendo l’app su ${rotta}, dopo il contenuto`, async ({ page, sito }) => {
        await page.addInitScript(() => {
          new MutationObserver(() => {
            if (!document.querySelector('.stagione') || document.body.dataset.sotto) return;
            const cosa = 'main :is(.faccia, .pagina > :not(.testata))';
            document.body.dataset.sotto = String(document.querySelectorAll(cosa).length);
          }).observe(document, { childList: true, subtree: true });
        });
        await apri(page, sito, { rotta });
        await expect(aria(page)).toHaveAttribute('data-stagione', 'neve');
        await expect(page.locator('body')).toHaveAttribute('data-sotto', /^[1-9]/);
      });
    }

    test('tra le pagine che ce l’hanno continua, nelle altre sparisce', async ({ page, sito }) => {
      await apri(page, sito, { aspetto: 'scaffale' });
      const primo = () =>
        page.evaluate(() => {
          const nodo = document.querySelector<HTMLElement>('.stagione i');
          return { segno: nodo?.dataset.segno, ora: Number(nodo?.getAnimations()[0]?.currentTime) };
        });
      await expect(aria(page)).toHaveCount(1);
      // Un passaggio lunghissimo: se ricominciasse, l'ora tornerebbe indietro.
      await page.evaluate(() => {
        const nodo = document.querySelector<HTMLElement>('.stagione i');
        if (nodo) nodo.dataset.segno = 'lo stesso';
        nodo?.getAnimations()[0]?.effect?.updateTiming({ duration: 600_000 });
      });
      let prima = await primo();
      for (const rotta of [...CON, '#/libri']) {
        await vai(page, rotta);
        await expect(page.locator('main h1').first(), rotta).toBeAttached();
        await page.waitForTimeout(200);
        const ora = await primo();
        expect(ora.segno, rotta).toBe('lo stesso');
        expect(ora.ora, rotta).toBeGreaterThan(prima.ora);
        prima = ora;
      }
      for (const rotta of [
        `#/libri/${LIBRI[0]?.id}`,
        `#/libri/${idCopia(LIBRI[1]?.id ?? '', 'bea')}`,
        `#/libri/${LIBRI[0]?.id}/citazione`,
        '#/aggiungi',
        '#/citazioni',
        '#/anno',
        '#/impostazioni',
        '#/aiuto',
      ]) {
        await vai(page, '#/libri');
        await expect(aria(page), rotta).toHaveCount(1);
        await vai(page, rotta);
        await expect(page.locator('.app h1').first(), rotta).toBeAttached();
        await expect(aria(page), rotta).toHaveCount(0);
        await page.waitForTimeout(700);
        await expect(aria(page), rotta).toHaveCount(0);
        expect(await moti(page), rotta).toEqual({});
      }
    });

    test('ogni pezzo che esce ricomincia, da un altro punto', async ({ page, sito }) => {
      await apri(page, sito);
      await expect(aria(page)).toHaveCount(1);
      const { prima, dopo, ultimo } = await page.evaluate(async () => {
        const nodo = document.querySelector('.stagione i');
        const moto = () => nodo?.getAnimations()[0];
        const percorso = () =>
          // Tutto il passaggio: due sorteggi possono cominciare dallo stesso punto.
          JSON.stringify((moto()?.effect as KeyframeEffect | undefined)?.getKeyframes());
        const prima = percorso();
        // Due volte: anche chi ha già ricominciato deve continuare.
        let dopo = prima;
        for (let giro = 0; giro < 2; giro++) {
          const questo = moto();
          questo?.finish();
          while (moto() === questo) await new Promise((f) => setTimeout(f, 20));
          dopo = percorso();
        }
        return { prima, dopo, ultimo: moto()?.playState };
      });
      expect(dopo).not.toBe(prima);
      expect(ultimo).toBe('running');
      await expect(aria(page).locator('i')).toHaveCount(largo ? 136 : 80);
    });

    test('con l’app nascosta va in pausa, e poi riprende da lì', async ({ page, sito }) => {
      await apri(page, sito);
      const tutti = largo ? 136 : 80;
      await expect.poll(() => moti(page)).toEqual({ running: tutti });
      const mostra = (stato: 'hidden' | 'visible') =>
        page.evaluate((s) => {
          Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
          // Nascosta l'app non ci sono altri fotogrammi: la pausa deve valere già qui.
          return document
            .getAnimations()
            .filter(({ id, pending }) => id === 'di-fondo' && pending && s === 'hidden').length;
        }, stato);
      const ore = () =>
        page.evaluate(() =>
          document
            .getAnimations()
            .filter(({ id }) => id === 'di-fondo')
            .map(({ currentTime }) => Number(currentTime)),
        );
      expect(await mostra('hidden')).toBe(0);
      expect(await moti(page)).toEqual({ paused: tutti });
      const ferme = await ore();
      await page.waitForTimeout(400);
      expect(await ore()).toEqual(ferme);
      await mostra('visible');
      await expect.poll(() => moti(page)).toEqual({ running: tutti });
      const riprese = await ore();
      for (const [i, ora] of riprese.entries()) {
        expect(ora).toBeGreaterThanOrEqual(ferme[i] ?? 0);
        expect(ora - (ferme[i] ?? 0)).toBeLessThan(2_000);
      }
    });

    test('girando lo schermo si adatta senza ricominciare', async ({ page, sito }) => {
      await apri(page, sito);
      const ultimoPunto = () =>
        page.evaluate(() => {
          const moto = document.querySelector('.stagione i')?.getAnimations()[0];
          const ultimo = (moto?.effect as KeyframeEffect | undefined)?.getKeyframes().at(-1);
          const [, , y] = /translate3d\((.+?)px, (.+?)px/.exec(String(ultimo?.transform)) ?? [];
          return { y: Number(y), ora: Number(moto?.currentTime) };
        });
      await expect(aria(page)).toHaveCount(1);
      const prima = await ultimoPunto();
      expect(prima.y).toBe(viewport.height + 30);
      await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await expect.poll(async () => (await ultimoPunto()).y).toBe(viewport.width + 30);
      expect((await ultimoPunto()).ora).toBeGreaterThanOrEqual(prima.ora);
      await expect(aria(page).locator('i')).toHaveCount(
        Math.round(80 * Math.min(1.7, Math.max(1, viewport.height / 600))),
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
    });

    test('si spegne e si riaccende in Impostazioni, su questo dispositivo', async ({
      page,
      sito,
    }) => {
      await apri(page, sito, { rotta: '#/impostazioni' });
      const gruppo = page.getByRole('group', { name: 'Aspetto e colori' });
      const casella = gruppo.getByRole('checkbox', { name: /^Effetti di stagione/ });
      await expect(casella).toBeChecked();
      await expect(gruppo.getByText('Ora non partono')).toHaveCount(0);
      await casella.uncheck();
      await vai(page, '#/libri');
      await niente(page);
      await page.reload();
      await expect(page.locator('.tessera').first()).toBeVisible();
      await niente(page);
      await vai(page, '#/impostazioni');
      await expect(casella).not.toBeChecked();
      await casella.check();
      await vai(page, '#/libri');
      await expect(aria(page)).toHaveAttribute('data-stagione', 'neve');
    });

    test('con «riduci movimento» non parte, e Impostazioni lo dice', async ({ page, sito }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await apri(page, sito);
      await expect(page.locator('.tessera').first()).toBeVisible();
      await niente(page);
      // Anche attivandolo, o togliendolo, mentre la Libreria è aperta.
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect(aria(page)).toHaveCount(1);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(aria(page)).toHaveCount(0);
      await vai(page, '#/impostazioni');
      await expect(page.getByRole('checkbox', { name: /^Effetti di stagione/ })).toBeChecked();
      await expect(page.getByText(/^Ora non partono/)).toBeVisible();
    });
  });
}

test('una libreria vuota non ha effetti', async ({ page, sito }) => {
  sito.conEffetti();
  await giorno(page, NEVE);
  await page.goto(sito.url);
  await expect(page.getByText('Non c’è ancora nessun libro')).toBeVisible();
  await niente(page);
  // Nemmeno arrivandoci da una pagina che ce l'ha.
  await vai(page, '#/diario');
  await expect(aria(page)).toHaveCount(1);
  await vai(page, '#/libri');
  await expect(page.getByText('Non c’è ancora nessun libro')).toBeVisible();
  await niente(page);
});

test('nei test, se non li si chiede, gli effetti sono spenti', async ({ page, sito }) => {
  await giorno(page, NEVE);
  await apriLibreria(page, sito, LIBRI);
  await expect(page.locator('.tessera').first()).toBeVisible();
  await niente(page);
});
