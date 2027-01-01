import type { Page } from '@playwright/test';
import { apriLibreria, idCopia, LIBRI, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

// Leggibilità di ogni pagina in ogni aspetto e tema, senza strumenti esterni.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

/** Bea gestisce, Carlo ha chiesto l'amicizia, a Dora l'ho chiesta io, Elio non sa nulla. */
const si = { detto: 'si', volta: 1, chiuse: 0 } as const;
const CIRCOLO = {
  amici: { bea: 'Bea', carlo: 'Carlo Precipitevolissimevolmente', dora: 'Dora', elio: 'Elio' },
  amicizie: {
    anna: { diPrima: false, verso: { dora: si } },
    carlo: { diPrima: false, verso: { anna: si } },
    dora: { diPrima: false, verso: {} },
    elio: { diPrima: false, verso: {} },
  },
  gestisce: 'bea',
  obiettivi: { anna: { 2026: 24 } },
};

// Le Statistiche si aprono sull'anno in corso, e COMPLETI ha un libro finito nel 2026.
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-31T12:00:00')));

/** La scheda del primo libro con tutto ciò che può contenere. */
const COMPLETI: LibroFinto[] = LIBRI.map((libro, i) => {
  if (i) return libro;
  const etichette = ['da rileggere', 'Precipitevolissimevolmente in vacanza'];
  const recensione = 'Čechov avrebbe riso.\n\nPrecipitevolissimevolmente.';
  const comune = { voto: 4.5, etichette, recensione, spoiler: true };
  return {
    ...libro,
    lettura: { ...comune, stato: 'letto', fine: '2026' },
    diBea: { ...comune, stato: 'abbandonato', inizio: '2025-02-01' },
  };
});

const PAGINE = [
  '#/libri',
  `#/libri/${LIBRI[0]?.id}`,
  `#/libri/${idCopia(LIBRI[0]?.id ?? '', 'bea')}`,
  '#/aggiungi',
  '#/amici',
  '#/amici/anna',
  '#/amici/bea',
  '#/amici/carlo',
  '#/diario',
  '#/statistiche',
  '#/impostazioni',
  '#/conflitti',
  '#/raddrizza',
  '#/numeri',
  '#/importa',
  '#/prova-sync',
  '#/invito',
  '#/inviti',
  '#/aiuto',
];
const MODI = [
  { aspetto: 'vetrina', tema: 'light' },
  { aspetto: 'vetrina', tema: 'dark' },
  { aspetto: 'scaffale', tema: 'light' },
  { aspetto: 'scaffale', tema: 'dark' },
  { aspetto: 'vetrina', tema: 'light', tinta: 'salvia' },
  { aspetto: 'vetrina', tema: 'dark', tinta: 'salvia' },
  { aspetto: 'vetrina', tema: 'light', tinta: 'corallo' },
  { aspetto: 'vetrina', tema: 'dark', tinta: 'corallo' },
  { aspetto: 'scaffale', tema: 'dark', tinta: 'notte' },
  { aspetto: 'scaffale', tema: 'dark', tinta: 'bordeaux' },
] as const satisfies { aspetto: string; tema: string; tinta?: string }[];
const SCHERMI = { telefono: { width: 390, height: 844 }, computer: { width: 1280, height: 900 } };

/** Un cartoncino per ognuno dei sette colori, più i libri con la foto. */
const TUTTI_I_COLORI: LibroFinto[] = [
  ...COMPLETI,
  ...Array.from({ length: 30 }, (_, i) => ({
    id: `colore-${i}-abc${String(i).padStart(3, '0')}`,
    titolo: `Čechov e l’isola ${i}`,
    autori: ['Łucja Nowak'],
    lettura: { stato: i % 2 ? ('letto' as const) : ('da-leggere' as const) },
  })),
];

async function vai(pagina: Page, rotta: string) {
  await pagina.evaluate((r) => {
    location.hash = r;
  }, rotta);
  await expect(pagina.locator('h1')).toBeAttached();
  // Le letture dall'archivio e i colori arrivano poco dopo il titolo.
  await pagina.waitForTimeout(250);
  // Nelle Statistiche conta anche il modulo dell'obiettivo; la riga la prova `obiettivo.spec.ts`.
  const obiettivo = pagina.getByRole('button', { name: 'Cambia l’obiettivo' });
  if (rotta === '#/statistiche' && (await obiettivo.count())) await obiettivo.click();
  await expect(pagina.getByText('Cerco i bordi…')).toHaveCount(0);
}

/** Testi con un contrasto minore di 4,5:1 sul primo sfondo pieno che hanno dietro. */
const pocoLeggibili = (pagina: Page) =>
  pagina.evaluate(() => {
    type Colore = [number, number, number, number];
    const tela = document.createElement('canvas');
    tela.width = 1;
    tela.height = 1;
    const disegno = tela.getContext('2d', { willReadFrequently: true });
    if (!disegno) throw new Error('canvas');
    const leggi = (css: string): Colore => {
      disegno.clearRect(0, 0, 1, 1);
      disegno.fillStyle = css;
      disegno.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = disegno.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const luce = ([r, g, b]: Colore) => {
      const l = [r, g, b].map((v) => {
        const x = v / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * (l[0] ?? 0) + 0.7152 * (l[1] ?? 0) + 0.0722 * (l[2] ?? 0);
    };
    const sfondo = (nodo: Element): Colore => {
      for (let n: Element | null = nodo; n; n = n.parentElement) {
        const colore = leggi(getComputedStyle(n).backgroundColor);
        if (colore[3] > 0.99) return colore;
      }
      throw new Error('nessuno sfondo');
    };
    const esiti: string[] = [];
    let provati = 0;
    const passeggiata = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (passeggiata.nextNode()) {
      const testo = passeggiata.currentNode.textContent?.trim();
      const nodo = passeggiata.currentNode.parentElement;
      if (!testo || !nodo?.checkVisibility()) continue;
      if (nodo.closest(':disabled, script, .nascosto')) continue;
      const [x, y] = [luce(leggi(getComputedStyle(nodo).color)), luce(sfondo(nodo))];
      const rapporto = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      provati++;
      if (rapporto < 4.5) esiti.push(`${testo.slice(0, 40)}: ${rapporto.toFixed(2)}`);
    }
    return { provati, esiti };
  });

for (const modo of MODI) {
  const { aspetto, tema } = modo;
  const tinta = 'tinta' in modo ? modo.tinta : null;
  test(`contrasto di almeno 4,5:1: ${aspetto} ${tinta ?? ''}, tema ${tema}`, async ({
    page,
    sito,
  }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.addInitScript(
      ([a, t]) => {
        localStorage.setItem('aspetto', a);
        if (t) localStorage.setItem(`colore-${a}`, t);
      },
      [aspetto, tinta] as const,
    );
    await page.setViewportSize({ width: 390, height: 2400 });
    await apriLibreria(page, sito, TUTTI_I_COLORI, CIRCOLO);
    for (const [schermo, misure] of Object.entries(SCHERMI)) {
      await page.setViewportSize({ ...misure, height: 2400 });
      for (const rotta of PAGINE) {
        await vai(page, rotta);
        const { provati, esiti } = await pocoLeggibili(page);
        // L'invito è apposta una pagina quasi vuota.
        expect(provati, rotta).toBeGreaterThan(rotta === '#/invito' ? 3 : 5);
        expect(esiti, `${rotta}, ${schermo}`).toEqual([]);
      }
    }
    await vai(page, '#/aggiungi');
    await page.getByRole('button', { name: 'Scrivi i dati a mano' }).click();
    await page.getByRole('button', { name: 'Salva in libreria' }).click();
    await expect(page.getByText('Prima di salvare correggi')).toBeVisible();
    expect((await pocoLeggibili(page)).esiti).toEqual([]);

    await vai(page, `#/libri/${LIBRI[0]?.id}`);
    await page.getByRole('button', { name: 'Modifica la recensione' }).click();
    await page.getByRole('button', { name: 'Contiene spoiler' }).click();
    expect((await pocoLeggibili(page)).esiti).toEqual([]);
    await page.getByRole('button', { name: 'Modifica la lettura' }).click();
    await page.getByRole('button', { name: 'Modifica i dati' }).click();
    await page.getByLabel(/^Titolo obbligatorio/).fill('');
    await page.getByRole('button', { name: 'Salva le modifiche' }).click();
    await expect(page.getByText('Il titolo è obbligatorio.')).toBeVisible();
    expect((await pocoLeggibili(page)).esiti).toEqual([]);

    await page.getByRole('button', { name: 'Cambia immagine' }).click();
    await page.getByRole('button', { name: 'Togli la copertina' }).click();
    expect((await pocoLeggibili(page)).esiti).toEqual([]);
    await page.getByRole('button', { name: 'Ritocca questa' }).click();
    await expect(page.getByText('Verrà così.')).toBeVisible();
    expect((await pocoLeggibili(page)).esiti).toEqual([]);
  });
}

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`testo al 200%, ${aspetto}: niente esce dallo schermo o si sovrappone`, async ({
    page,
    sito,
  }) => {
    await page.addInitScript((a) => {
      localStorage.setItem('aspetto', a);
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.fontSize = '200%';
      });
    }, aspetto);
    await apriLibreria(page, sito, COMPLETI, CIRCOLO);
    for (const misure of Object.values(SCHERMI)) {
      await page.setViewportSize(misure);
      for (const rotta of PAGINE) {
        await vai(page, rotta);
        // Nella scheda contano anche i moduli aperti.
        const recensione = page.getByRole('button', { name: 'Modifica la recensione' });
        if (rotta === PAGINE[1]) {
          await recensione.click();
          await page.getByRole('button', { name: 'Contiene spoiler' }).click();
          await expect(page.getByLabel('La tua recensione')).toBeVisible();
          const largo = () => document.documentElement.scrollWidth <= innerWidth;
          expect(await page.evaluate(largo), `recensione a ${misure.width} px`).toBe(true);
        }
        for (const nome of ['Modifica la lettura', 'Modifica i dati']) {
          const apri = page.getByRole('button', { name: nome });
          if (rotta === PAGINE[1] && (await apri.count())) await apri.click();
        }
        const controlla = () =>
          page.evaluate(() => {
            const larga = document.documentElement.scrollWidth - innerWidth;
            // Titoli, pulsanti e voci non devono essere tagliati né uscire di lato.
            // Filtri e generi stanno su una riga che scorre.
            const tagliati = [
              ...document.querySelectorAll<HTMLElement>(
                'h1, h2, .bottone, button, nav a span, dd, p',
              ),
            ]
              .filter(
                (n) =>
                  n.checkVisibility() && !n.closest('.nascosto, .dorso, .filtri, .generi-riga'),
              )
              .filter((n) => {
                const { left, right } = n.getBoundingClientRect();
                return n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline'
                  ? true
                  : left < -1 || right > innerWidth + 1;
              })
              .map((n) => `${n.tagName} ${n.textContent?.slice(0, 40)}`);
            return { larga: Math.max(0, larga), tagliati };
          });
        const bene = { larga: 0, tagliati: [] };
        expect(await controlla(), `${rotta} a ${misure.width} px`).toEqual(bene);
        if (rotta !== PAGINE[1]) continue;
        // La finestra della copertina, con ogni sua domanda, e quella per ritoccarla.
        await page.getByRole('button', { name: 'Cambia immagine' }).click();
        await page.getByRole('button', { name: 'Togli la copertina' }).click();
        expect(await controlla(), `copertina a ${misure.width} px`).toEqual(bene);
        await page.getByRole('button', { name: 'Ritocca questa' }).click();
        await expect(page.getByRole('button', { name: /^Angolo/ })).toHaveCount(4);
        expect(await controlla(), `ritocco a ${misure.width} px`).toEqual(bene);
        await page.keyboard.press('Escape');
      }
    }
  });

  test(`${aspetto}: nessuna richiesta a terzi, nessuna violazione della CSP, caratteri giusti`, async ({
    page,
    sito,
  }) => {
    const fuori: string[] = [];
    const errori: string[] = [];
    page.on('request', (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(sito.url)) fuori.push(r.url());
    });
    page.on('console', (m) => {
      // Il service worker lo blocca questo file di test: la sua assenza non è un difetto.
      if (m.type() !== 'error' || m.text().startsWith('Service worker non registrato')) return;
      errori.push(m.text());
    });
    page.on('pageerror', (e) => errori.push(e.message));
    await page.addInitScript((a) => {
      localStorage.setItem('aspetto', a);
      document.addEventListener('securitypolicyviolation', (e) => {
        console.error(`CSP: ${e.violatedDirective} ${e.blockedURI}`);
      });
    }, aspetto);
    // Senza un account collegato non si parla nemmeno con GitHub.
    await apriLibreria(page, sito, LIBRI, { collegato: false });
    for (const rotta of PAGINE) await vai(page, rotta);
    await vai(page, PAGINE[1] ?? '');
    await page.getByRole('button', { name: 'Cambia immagine' }).click();
    await page.getByRole('button', { name: 'Ritocca questa' }).click();
    await expect(page.getByRole('button', { name: /^Angolo/ })).toHaveCount(4);
    await page.keyboard.press('Escape');
    await vai(page, '#/libri');
    const usati = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
    });
    const attesi =
      aspetto === 'vetrina'
        ? ['Bricolage Grotesque', 'Instrument Sans']
        : ['Barlow', 'Barlow Condensed', 'Josefin Sans'];
    expect([...new Set(usati.map((f) => f.replaceAll('"', '')))].sort()).toEqual(attesi);
    expect(fuori).toEqual([]);
    expect(errori).toEqual([]);
  });

  test(`${aspetto}: i titoli stanno nei cartoncini e sui dorsi`, async ({ page, sito }) => {
    const parole = ['Precipitevolissimevolmente', 'Mammamia', 'WWW', 'il', 'faro', 'OMBROMANZIA'];
    const libri = Array.from({ length: 60 }, (_, i) => ({
      id: `titolo-${i}-abcdef`,
      titolo: Array.from({ length: 1 + (i % 11) }, (_, k) => parole[(i * 7 + k * 5) % 6]).join(' '),
      autori: ['Anna Verdi'],
      ...(i % 2 && { pagine: 90 + i * 12 }),
      lettura: { stato: 'in-lettura' as const },
    }));
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await page.setViewportSize({ width: 390, height: 4000 });
    await apriLibreria(page, sito, libri);
    for (const { width } of Object.values(SCHERMI)) {
      await page.setViewportSize({ width, height: 4000 });
      await page.waitForTimeout(200);
      const { provati, fuori } = await page.evaluate(async () => {
        await document.fonts.ready;
        const fuori: string[] = [];
        let provati = 0;
        for (const titolo of document.querySelectorAll<HTMLElement>('.cartoncino-titolo')) {
          if (!titolo.checkVisibility()) continue;
          provati++;
          const autore = titolo.nextElementSibling;
          const { bottom } = titolo.getBoundingClientRect();
          const limite = autore?.checkVisibility()
            ? autore.getBoundingClientRect().top
            : titolo.parentElement?.getBoundingClientRect().bottom;
          if (titolo.scrollWidth > titolo.clientWidth || bottom > (limite ?? 0) + 1) {
            fuori.push(`cartoncino: ${titolo.textContent}`);
          }
        }
        for (const riga of document.querySelectorAll<HTMLElement>('.dorso-riga')) {
          provati++;
          const dorso = riga.closest('.dorso')?.getBoundingClientRect();
          const testo = document.createRange();
          testo.selectNodeContents(riga);
          const r = testo.getBoundingClientRect();
          // In basso c'è la fascetta: 12 px di margine e 11 di fascetta.
          if (!dorso || r.bottom > dorso.bottom - 23 || r.left < dorso.left - 2) {
            fuori.push(`dorso: ${riga.textContent}`);
          }
        }
        return { provati, fuori };
      });
      expect(provati).toBeGreaterThan(20);
      expect(fuori).toEqual([]);
    }
  });

  test(`${aspetto}: ciò che si tocca è alto almeno 44 px`, async ({ page, sito }) => {
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await apriLibreria(page, sito, LIBRI, CIRCOLO);
    for (const rotta of [
      '#/libri',
      '#/aggiungi',
      '#/impostazioni',
      '#/raddrizza',
      '#/numeri',
      '#/importa',
      '#/amici',
      '#/amici/anna',
      '#/amici/bea',
      '#/amici/carlo',
      '#/diario',
      '#/statistiche',
      '#/invito',
      '#/inviti',
      '#/aiuto',
      PAGINE[1] ?? '',
    ]) {
      await vai(page, rotta);
      if (rotta === PAGINE[1]) {
        await page.getByRole('button', { name: 'Modifica la lettura' }).click();
        await page.getByRole('button', { name: 'Cambia immagine' }).click();
        await page.getByRole('button', { name: 'Ritocca questa' }).click();
        await expect(page.getByRole('button', { name: /^Angolo/ })).toHaveCount(4);
      }
      const piccoli = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, .bottone, nav a, select, .indicatore')]
          .filter((n) => n.checkVisibility() && n.getBoundingClientRect().height < 43.9)
          .map((n) => `${n.textContent} ${n.getBoundingClientRect().height}`),
      );
      expect(piccoli, rotta).toEqual([]);
    }
  });
}
