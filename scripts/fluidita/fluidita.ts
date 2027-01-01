import type { CDPSession, Page } from '@playwright/test';
import { apriLibreria, type LibroFinto } from '../../e2e/libreriaInventata';
import { test } from '../../e2e/sito';

// Ogni gesto si ripete e si guardano due cose. La pagina: quanto passa tra un fotogramma e l'altro di
// `requestAnimationFrame`, compreso il primo dopo il tocco. Il compositore, che muove `transform` e
// `opacity` da solo: quanti fotogrammi disegna e quanti ne perde, dalla traccia di Chromium.

const NOMI = ['Il faro di carta', 'Quello che resta della neve', 'Mare', 'Il treno dei bugiardi'];
const COLORI = ['#7d1d3f', '#1d5c63', '#efeae0', '#b3402a', '#22304e', '#e2a33f', '#2f6b57'];
const LIBRI = Array.from(
  { length: 500 },
  (_, i): LibroFinto => ({
    id: `moro-libro-${i}-${String(i).padStart(6, 'a')}`,
    titolo: `${NOMI[i % 4]} ${i}`,
    autori: ['Ada Moro'],
    pagine: 100 + ((i * 97) % 800),
    ...(i % 6 && { foto: [COLORI[i % 7] ?? '', COLORI[(i + 3) % 7]] }),
    copertinaDritta: true,
    lettura: { stato: 'letto' },
  }),
);
/** Bastano perché i numeri si ripetano, e il tutto dura circa un minuto. */
const GIRI = 4;

interface Misura {
  tocco: number[];
  intervalli: number[];
  disegnati: number;
  persi: number;
}
const vuota = (): Misura => ({ tocco: [], intervalli: [], disegnati: 0, persi: 0 });

/** Fa un gesto, tra quelli di `preparaGesti` o con il dito, e guarda i `dura` millisecondi dopo. */
async function misura(
  page: Page,
  somma: Misura,
  dura: number,
  gesto: string | ((cdp: CDPSession) => Promise<unknown>),
) {
  const cdp = await page.context().newCDPSession(page);
  const eventi: { name: string; ts: number }[] = [];
  cdp.on('Tracing.dataCollected', ({ value }) => {
    eventi.push(...(value as unknown as { name: string; ts: number }[]));
  });
  await cdp.send('Tracing.start', {
    traceConfig: {
      includedCategories: [
        'disabled-by-default-devtools.timeline.frame',
        'devtools.timeline.frame',
        'blink.user_timing',
      ],
    },
  });
  const guarda = page.evaluate(
    async ([gesto, ms]) => {
      const tempi: number[] = [];
      performance.mark('misura-inizio');
      const inizio = performance.now();
      const fatto = new Promise<void>((basta) => {
        const passo = (ora: number) => {
          tempi.push(performance.now());
          if (ora - inizio < ms) requestAnimationFrame(passo);
          else basta();
        };
        requestAnimationFrame(passo);
      });
      (window as unknown as { gesti: Record<string, () => void> }).gesti[gesto]?.();
      await fatto;
      performance.mark('misura-fine');
      return { inizio, tempi };
    },
    [typeof gesto === 'string' ? gesto : '', dura] as const,
  );
  const [pagina] = await Promise.all([guarda, typeof gesto === 'string' ? null : gesto(cdp)]);
  const finita = new Promise((fatto) => cdp.once('Tracing.tracingComplete', fatto));
  await cdp.send('Tracing.end');
  await finita;
  await cdp.detach();
  const quando = (nome: string) => eventi.find(({ name }) => name === nome)?.ts ?? 0;
  const [da, a] = [quando('misura-inizio'), quando('misura-fine')];
  const dentro = eventi.filter(({ ts }) => ts >= da && ts <= a);
  somma.disegnati += dentro.filter(({ name }) => name === 'DrawFrame').length;
  somma.persi += dentro.filter(({ name }) => name === 'DroppedFrame').length;
  const [primo = 0, ...altri] = pagina.tempi;
  somma.tocco.push(primo - pagina.inizio);
  altri.reduce((prima, ora) => {
    somma.intervalli.push(ora - prima);
    return ora;
  }, primo);
}

function racconta(nome: string, lentezza: number, m: Misura) {
  const ordinati = m.intervalli.toSorted((a, b) => a - b);
  const quota = (q: number) => (ordinati[Math.floor(q * (ordinati.length - 1))] ?? 0).toFixed(1);
  const mediana = m.tocco.toSorted((a, b) => a - b)[Math.floor(m.tocco.length / 2)] ?? 0;
  const lunghi = m.intervalli.filter((i) => i > 34).length;
  console.log(
    [
      `${nome}, ${lentezza}x`,
      `primo fotogramma dopo il tocco ${mediana.toFixed(0)} ms`,
      `intervallo mediano ${quota(0.5)}, 95% ${quota(0.95)}, massimo ${quota(1)} ms`,
      `oltre 34 ms ${lunghi} su ${m.intervalli.length}`,
      `compositore: ${m.disegnati} disegnati, ${m.persi} persi`,
    ].join(' | '),
  );
}

const rallenta = async (page: Page, rate: number) =>
  (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });

/**
 * La prima volta l'app calcola in sottofondo un'impronta per copertina. Qui si misura la vita di tutti
 * i giorni, quindi si aspetta che abbia finito.
 */
const finiteLeImpronte = (page: Page, quante: number) =>
  page.waitForFunction(
    async (attese) => {
      const db = await new Promise<IDBDatabase>((fatto) => {
        const apertura = indexedDB.open('goodlibrary');
        apertura.onsuccess = () => fatto(apertura.result);
      });
      const riga = await new Promise<{ valore?: object } | undefined>((fatto) => {
        const lettura = db.transaction('meta').objectStore('meta').get('impronte');
        lettura.onsuccess = () => fatto(lettura.result);
      });
      db.close();
      return Object.keys(riga?.valore ?? {}).length >= attese;
    },
    quante,
    { polling: 1_000, timeout: 60_000 },
  );

/** I gesti stanno nella pagina: a `evaluate` non si passano funzioni. */
const preparaGesti = (page: Page) =>
  page.evaluate(() => {
    const visibili = (selettore: string) =>
      [...document.querySelectorAll<HTMLElement>(selettore)].filter((n) => {
        const { top, bottom } = n.getBoundingClientRect();
        return top > 300 && bottom < innerHeight - 60;
      });
    const menu = (voce: string) =>
      document.querySelector<HTMLElement>(`.navigazione a[href="#/${voce}"]`)?.click();
    let giro = 0;
    Object.assign(window, {
      gesti: {
        scegliUnAltro: () => {
          const liberi = visibili('.dorso[aria-pressed="false"]');
          liberi[(giro++ * 3) % liberi.length]?.click();
        },
        apriScheda: () => visibili('.tessera')[giro++ % 2]?.click(),
        indietro: () => history.back(),
        vaiADiario: () => menu('diario'),
        vaiALibreria: () => menu('libri'),
        vaiAdAmici: () => menu('amici'),
      },
    });
  });

// Quattro volte più lento è un telefono medio, sei uno economico.
const LENTEZZE = [4, 6];

test('movimenti con 500 libri e il processore rallentato', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI);
  await finiteLeImpronte(page, LIBRI.filter(({ foto }) => foto).length);
  const riposo = () => page.waitForTimeout(250);
  for (const aspetto of ['scaffale', 'vetrina']) {
    await page.evaluate((a) => localStorage.setItem('aspetto', a), aspetto);
    await page.reload();
    await page
      .locator(aspetto === 'scaffale' ? '.dorso' : '.tessera')
      .first()
      .waitFor();
    await preparaGesti(page);
    for (const lentezza of LENTEZZE) {
      await page.evaluate(() => scrollTo(0, 260));
      await page.waitForTimeout(800);
      await rallenta(page, lentezza);
      const [primo, secondo, terzo, quarto] = [vuota(), vuota(), vuota(), vuota()];
      for (let i = 0; i < GIRI; i++) {
        if (aspetto === 'scaffale') {
          await misura(page, primo, 700, 'scegliUnAltro');
          await riposo();
          continue;
        }
        await misura(page, primo, 450, 'apriScheda');
        await riposo();
        await misura(page, secondo, 550, 'indietro');
        await riposo();
        await misura(page, terzo, 350, 'vaiADiario');
        await riposo();
        await misura(page, quarto, 350, 'vaiALibreria');
        await riposo();
        await page.evaluate(() => scrollTo(0, 260));
        await riposo();
      }
      await rallenta(page, 1);
      if (aspetto === 'scaffale') racconta('Scaffale, la copertina si posa', lentezza, primo);
      else {
        racconta('Vetrina, la copertina cresce', lentezza, primo);
        racconta('Vetrina, la copertina rientra', lentezza, secondo);
        racconta('Menu, verso Diario', lentezza, terzo);
        racconta('Menu, verso Libreria', lentezza, quarto);
      }
    }
  }
});

/** Una passata di dito, lunga quanto la misura: la fa il browser, come su un telefono. */
const scorri = (verso: 1 | -1) => (cdp: CDPSession) =>
  cdp.send('Input.synthesizeScrollGesture', {
    x: 200,
    y: verso > 0 ? 700 : 400,
    yDistance: -verso * 1_400,
    speed: 1_600,
    gestureSourceType: 'touch',
  });

/** Tutti i pezzi in mezzo al loro passaggio: all'inizio entrano a poco a poco, e sarebbero pochi. */
async function neveFitta(page: Page) {
  await page.waitForFunction(() => document.querySelectorAll('.stagione i').length > 0);
  await page.evaluate(() => {
    const moti = document.getAnimations().filter(({ id }) => id === 'di-fondo');
    moti.forEach((moto) => {
      // I gemelli nella fascia del libro scelto stanno dove sono i loro pezzi.
      const nodo = (moto.effect as KeyframeEffect).target;
      const i = [...(nodo?.parentNode?.children ?? [])].indexOf(nodo as Element);
      const { delay, duration } = moto.effect?.getTiming() ?? {};
      moto.currentTime = Number(delay) + (Number(duration) * ((i * 37) % 60)) / 100;
    });
  });
}

/** `page.clock` cambierebbe anche i cronometri di `performance`: qui si sposta solo il calendario. */
const aDicembre = (page: Page) =>
  page.addInitScript(() => {
    const Vera = Date;
    const scarto = new Vera('2026-12-20T12:00:00').getTime() - Vera.now();
    window.Date = class extends Vera {
      constructor(...parti: unknown[]) {
        if (parti.length) super(...(parti as [number]));
        else super(Vera.now() + scarto);
      }
      static override now = () => Vera.now() + scarto;
    } as DateConstructor;
  });

/** Ricarica con questo aspetto, con la neve o senza, e prepara i gesti. */
async function riapri(page: Page, aspetto: string, neve: boolean, attesa: string) {
  await page.evaluate(
    ([a, n]) => {
      localStorage.setItem('aspetto', a);
      localStorage.setItem('effetti-stagione', n);
    },
    [aspetto, neve ? 'si' : 'no'] as const,
  );
  await page.reload();
  await page.locator(attesa).first().waitFor();
  await preparaGesti(page);
  await page.evaluate(() => scrollTo(0, 260));
  await page.waitForTimeout(800);
  if (neve) await neveFitta(page);
  await rallenta(page, 4);
}

test('scorrere e scegliere un libro, con e senza neve', async ({ page, sito }) => {
  await aDicembre(page);
  await apriLibreria(page, sito, LIBRI, { effetti: true });
  await finiteLeImpronte(page, LIBRI.filter(({ foto }) => foto).length);
  for (const aspetto of ['scaffale', 'vetrina']) {
    const misure = [false, true].map((neve) => ({ neve, scorre: vuota(), sceglie: vuota() }));
    // Alternando, un computer che rallenta a metà pesa su tutti e due allo stesso modo.
    for (const { neve, scorre, sceglie } of [...misure, ...misure]) {
      await riapri(page, aspetto, neve, aspetto === 'scaffale' ? '.dorso' : '.tessera');
      for (let i = 0; i < 3; i++) {
        await misura(page, scorre, 1_000, scorri(i % 2 ? -1 : 1));
        await page.waitForTimeout(150);
      }
      for (let i = 0; aspetto === 'scaffale' && i < 3; i++) {
        await misura(page, sceglie, 700, 'scegliUnAltro');
        await page.waitForTimeout(250);
      }
      await rallenta(page, 1);
    }
    for (const { neve, scorre, sceglie } of misure) {
      const come = neve ? 'con la neve' : 'senza neve';
      const nome = aspetto === 'scaffale' ? 'Scaffale' : 'Vetrina';
      racconta(`${nome}, scorrere, ${come}`, 4, scorre);
      if (aspetto === 'scaffale') racconta(`${nome}, scegliere un libro, ${come}`, 4, sceglie);
    }
  }
});

test('Diario, Amici e il passaggio tra le schede, con e senza neve', async ({ page, sito }) => {
  const recensione =
    'Parla di pali e di fili, ma soprattutto di chi resta quando il lavoro finisce.';
  const libri = LIBRI.map((libro, i): LibroFinto => {
    const fine = `2026-${String(11 - (i % 10)).padStart(2, '0')}-08`;
    const lettura = { stato: 'letto', fine, voto: 4, recensione } as const;
    return { ...libro, lettura, ...(i < 60 && { diBea: lettura }) };
  });
  await aDicembre(page);
  await apriLibreria(page, sito, libri, { rotta: '#/diario', effetti: true });
  await page.waitForTimeout(2_000);
  const misure = [false, true].map((neve) => ({
    neve,
    diario: vuota(),
    amici: vuota(),
    passa: vuota(),
  }));
  for (const aspetto of ['scaffale', 'vetrina', 'scaffale', 'vetrina']) {
    for (const { neve, diario, amici, passa } of misure) {
      await riapri(page, aspetto, neve, '.diario .faccia');
      for (const verso of [1, -1] as const) await misura(page, diario, 1_000, scorri(verso));
      await misura(page, passa, 350, 'vaiAdAmici');
      await page.locator('.amici').waitFor();
      await page.waitForTimeout(400);
      for (const verso of [1, -1] as const) await misura(page, amici, 1_000, scorri(verso));
      await misura(page, passa, 350, 'vaiADiario');
      await rallenta(page, 1);
    }
  }
  for (const { neve, diario, amici, passa } of misure) {
    const come = neve ? 'con la neve' : 'senza neve';
    racconta(`Diario, scorrere, ${come}`, 4, diario);
    racconta(`Amici, scorrere, ${come}`, 4, amici);
    racconta(`Da Diario ad Amici e ritorno, ${come}`, 4, passa);
  }
});
