import type { CDPSession, Page } from '@playwright/test';
import { collegaRete, indicatore } from '../../e2e/rete';
import { expect, test } from '../../e2e/sito';
import { circoloInventato, personaInventata } from '../../src/sync/circoloInventato';
import { GitHubFinto } from '../../src/sync/githubFinto';
import { misura, preparaGesti, racconta, rallenta, scorri, vuota } from './misure';

// Un circolo di 30 persone e 3.300 libri, sul telefono di una di loro: quanto dura il primo ingresso,
// quanta memoria serve e se poi l'app resta fluida. La rete qui non costa nulla: si misura solo il
// lavoro del telefono.

const LENTEZZA = 4;
/** `LIBRI=300 npm run fluidita -- circolo` per avere un termine di paragone. */
const LIBRI = Number(process.env.LIBRI ?? 3_300);
const MB = 1_048_576;

/** Una copertina vera, piccola: la stessa per tutti i libri. */
const copertina = (page: Page) =>
  page.evaluate(async () => {
    const tela = new OffscreenCanvas(400, 600);
    const disegno = tela.getContext('2d');
    if (!disegno) throw new Error('canvas');
    disegno.fillStyle = '#1d5c63';
    disegno.fillRect(0, 0, 400, 600);
    const jpeg = await tela.convertToBlob({ type: 'image/jpeg' });
    return [...new Uint8Array(await jpeg.arrayBuffer())];
  });

const memoria = async (cdp: CDPSession) => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  return (metrics.find(({ name }) => name === 'JSHeapUsedSize')?.value ?? 0) / MB;
};

/** Da qui in poi conta per quanto la pagina resta bloccata. */
const ascoltaBlocchi = (page: Page) =>
  page.evaluate(() => {
    const blocchi: number[] = [];
    Object.assign(window, { blocchi });
    new PerformanceObserver((elenco) => {
      for (const { duration } of elenco.getEntries()) blocchi.push(duration);
    }).observe({ entryTypes: ['longtask'] });
  });
const blocchi = async (page: Page) => {
  const tutti = await page.evaluate(() => (window as unknown as { blocchi: number[] }).blocchi);
  const somma = tutti.reduce((a, b) => a + b, 0);
  return `bloccata ${(somma / 1000).toFixed(1)} s in tutto, al massimo ${Math.max(0, ...tutti).toFixed(0)} ms di fila`;
};

test('primo ingresso in un circolo di 30 persone e molti libri, poi la vita di tutti i giorni', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  await page.goto(`${sito.url}#/impostazioni`);
  finto.scriviAMano(
    circoloInventato({ libri: LIBRI, copertina: Uint8Array.from(await copertina(page)) }),
  );
  await collegaRete(context, finto);
  await page.getByText('Ho un account GitHub').click();
  const io = personaInventata(0);
  await page.getByLabel('Token', { exact: true }).fill(finto.invita({ login: io }));

  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  await ascoltaBlocchi(page);
  await rallenta(page, LENTEZZA);
  const prima = await memoria(cdp);
  const inizio = Date.now();
  await page.getByRole('button', { name: 'Collega', exact: true }).click();
  await expect(page.getByText('Collegato come')).toBeVisible();
  // La pagina che ha più da fare: rilegge e riordina i libri di tutti mentre arrivano.
  await page.evaluate(() => {
    location.hash = '#/amici';
  });
  let massimo = prima;
  while ((await indicatore(page).textContent()) !== 'Aggiornato') {
    if (Date.now() - inizio > 150_000) throw new Error('Il primo ingresso non finisce.');
    massimo = Math.max(massimo, await memoria(cdp));
    await page.waitForTimeout(200);
  }
  const durata = (Date.now() - inizio) / 1000;
  await cdp.send('HeapProfiler.collectGarbage');
  console.log(
    [
      `Primo ingresso con ${LIBRI} libri, ${LENTEZZA}x: ${durata.toFixed(1)} s senza contare la rete`,
      await blocchi(page),
      `memoria da ${prima.toFixed(0)} a ${massimo.toFixed(0)} MB, alla fine ${(await memoria(cdp)).toFixed(0)} MB`,
      `${finto.richieste.filter((r) => !r.startsWith('GET /git/blobs')).length} richieste, più le copertine a schermo`,
    ].join(' | '),
  );

  for (const [rotta, attesa, nome] of [
    ['libri', '.tessera', 'Libreria'],
    ['amici', '.amici', 'Amici'],
  ] as const) {
    await rallenta(page, 1);
    await page.goto(`${sito.url}#/${rotta}`);
    await rallenta(page, LENTEZZA);
    await ascoltaBlocchi(page);
    const da = Date.now();
    await page.reload();
    await page.locator(attesa).first().waitFor();
    console.log(`${nome}, ${LENTEZZA}x: riaperta in ${((Date.now() - da) / 1000).toFixed(1)} s`);
    await preparaGesti(page);
    await page.waitForTimeout(2_000);
    const scorre = vuota();
    for (let i = 0; i < 2; i++) await misura(page, scorre, 1_000, scorri(i % 2 ? -1 : 1));
    racconta(`${nome}, scorrere`, LENTEZZA, scorre);
    const passa = vuota();
    for (let i = 0; i < 2; i++) {
      await misura(page, passa, 600, rotta === 'libri' ? 'vaiAdAmici' : 'vaiALibreria');
      await page.waitForTimeout(600);
      await misura(page, passa, 600, rotta === 'libri' ? 'vaiALibreria' : 'vaiAdAmici');
      await page.waitForTimeout(600);
    }
    racconta(`Tra Libreria e Amici, partendo da ${nome}`, LENTEZZA, passa);
  }

  const casella = page.getByRole('searchbox').first();
  await casella.click();
  await page.waitForTimeout(1_500);
  const tempi = await casella.evaluate(async (nodo) => {
    const campo = nodo as HTMLInputElement;
    const scrivi = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    const tempi: number[] = [];
    // L'ultima parola ha un errore di battitura: è la ricerca più costosa.
    for (const parola of ['giardino', 'quaderno 10', 'mulimo']) {
      for (let i = 1; i <= parola.length; i++) {
        const inizio = performance.now();
        scrivi?.call(campo, parola.slice(0, i));
        campo.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((fatto) => requestAnimationFrame(() => setTimeout(fatto)));
        tempi.push(performance.now() - inizio);
      }
    }
    return tempi.sort((a, b) => a - b);
  });
  const quota = (q: number) => (tempi[Math.floor(q * (tempi.length - 1))] ?? 0).toFixed(0);
  console.log(
    `Chi ce l’ha?, ${LENTEZZA}x: da una lettera al risultato, mediana ${quota(0.5)} ms, 95% ${quota(0.95)}, massimo ${quota(1)}`,
  );
  await expect(page.locator('.chi-esito')).toContainText('errore di battitura');
});
