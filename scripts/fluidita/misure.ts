import type { CDPSession, Page } from '@playwright/test';

// Come si misura un movimento: lo usano `fluidita.ts` e `circolo.ts`.

export interface Misura {
  tocco: number[];
  intervalli: number[];
  disegnati: number;
  persi: number;
}
export const vuota = (): Misura => ({ tocco: [], intervalli: [], disegnati: 0, persi: 0 });

/** Fa un gesto, tra quelli di `preparaGesti` o con il dito, e guarda i `dura` millisecondi dopo. */
export async function misura(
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

export function racconta(nome: string, lentezza: number, m: Misura) {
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

export const rallenta = async (page: Page, rate: number) =>
  (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });

/** I gesti stanno nella pagina: a `evaluate` non si passano funzioni. */
export const preparaGesti = (page: Page) =>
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

/** Una passata di dito, lunga quanto la misura: la fa il browser, come su un telefono. */
export const scorri = (verso: 1 | -1) => (cdp: CDPSession) =>
  cdp.send('Input.synthesizeScrollGesture', {
    x: 200,
    y: verso > 0 ? 700 : 400,
    yDistance: -verso * 1_400,
    speed: 1_600,
    gestureSourceType: 'touch',
  });
