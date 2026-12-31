import type { Locator, Page } from '@playwright/test';
import type { TipoFoto } from '../src/estrazione/tipi';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { foto, motoreFinto } from './libroInventato';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

// «Quante pagine ha?»: si chiede con il libro in mano, e si salva da solo.

test.use({
  serviceWorkers: 'block',
  viewport: { width: 360, height: 640 },
  contextOptions: { reducedMotion: 'reduce' },
});

/** Un telefono piccolo a cui la tastiera ha tolto metà dello schermo. */
const CON_TASTIERA = { width: 360, height: 330 };
/** Lo stesso libro della copertina che il motore finto sa leggere. */
const NEVE: LibroFinto = {
  id: 'cadorin-quello-che-resta-bbbbbb',
  titolo: 'Quello che resta della neve',
  autori: ['Nives Cadorin'],
};
const POSTI = [
  'In lettura',
  'Letto',
  'Da leggere',
  'Lista dei desideri',
  'Abbandonato',
  'Decido dopo',
];

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const unAltro = (pagina: Page) => pulsante(pagina, /^Aggiungi un altro/);
const quante = (pagina: Page) => pagina.getByRole('textbox', { name: /^Quante pagine ha\?/ });
/** Il numero che c'era già: non è una domanda. */
const pagine = (pagina: Page) => pagina.getByRole('textbox', { name: /^Pagine/ });
const salvato = (pagina: Page) => pagina.getByRole('heading', { name: /è in libreria$/ });

const libri = (pagina: Page) =>
  pagina.evaluate(async () => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((fatto) => {
        richiesta.onsuccess = () => fatto(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const tutti = await attendi(db.transaction('libri').objectStore('libri').getAll());
    db.close();
    return tutti
      .map((r) => r.dati as Record<string, unknown>)
      .filter((d) => d.creatoDa !== 'bea')
      .sort((a, b) => (String(a.titolo) < String(b.titolo) ? -1 : 1));
  });
/** Le pagine di ogni libro, per titolo. */
const numeri = async (pagina: Page) =>
  Object.fromEntries((await libri(pagina)).map((l) => [l.titolo, l.pagine]));

async function scatta(pagina: Page, con: Locator, tipo: TipoFoto = 'copertina') {
  const immagine = await foto(pagina, tipo);
  const scelta = pagina.waitForEvent('filechooser');
  await con.click();
  await (await scelta).setFiles(immagine);
}

async function aMano(pagina: Page, titolo: string, pagine?: string) {
  await pulsante(pagina, 'Scrivi i dati a mano').click();
  await pagina.getByRole('textbox', { name: 'Titolo' }).fill(titolo);
  if (pagine) {
    await pulsante(pagina, 'Modifica gli altri dettagli').click();
    await pagina.getByRole('textbox', { name: 'Pagine', exact: true }).fill(pagine);
  }
  await pulsante(pagina, 'Salva in libreria').click();
  await expect(salvato(pagina)).toBeVisible();
}

const inFretta = async (pagina: Page, titolo: string) => {
  const veloce = pulsante(pagina, 'Salva e completa dopo');
  const altroLibro = pulsante(pagina, 'No, è un altro libro');
  await expect(veloce).toBeVisible();
  if (await altroLibro.isVisible()) await altroLibro.click();
  await veloce.click();
  await pagina.getByRole('textbox', { name: 'Titolo' }).fill(titolo);
  await pulsante(pagina, 'Salva in libreria').click();
  await expect(salvato(pagina)).toContainText(titolo);
};

test('due libri in fretta, con la tastiera aperta: ognuno ha le sue pagine', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await scatta(page, pulsante(page, /la prossima: Copertina$/));
  await inFretta(page, 'Alba');
  const [prima] = await libri(page);
  expect(prima).toMatchObject({ pagine: null, daCompletare: true });
  // La tastiera non si apre da sola, e sarà quella dei numeri.
  await expect(quante(page)).toBeVisible();
  await expect(quante(page)).not.toBeFocused();
  await expect(quante(page)).toHaveAttribute('inputmode', 'numeric');

  await quante(page).click();
  await page.setViewportSize(CON_TASTIERA);
  // Aprendo la tastiera il telefono porta in vista la casella; qui lo schermo si accorcia soltanto.
  await quante(page).evaluate((casella) => casella.scrollIntoView({ block: 'nearest' }));
  await expect(quante(page)).toBeFocused();
  await quante(page).pressSequentially('312');
  await expect(quante(page)).toBeInViewport({ ratio: 1 });
  // Si vede davvero: nemmeno la barra in basso lo copre.
  const coperto = await quante(page).evaluate((casella) => {
    const { left, bottom } = casella.getBoundingClientRect();
    return document.elementFromPoint(left + 20, bottom - 3) !== casella;
  });
  expect(coperto).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  // Subito il libro dopo, senza dire dove mettere questo e senza chiudere la tastiera.
  await scatta(page, unAltro(page));
  await inFretta(page, 'Brina');
  await expect(quante(page)).toHaveValue('');
  await quante(page).pressSequentially('98');
  await scatta(page, unAltro(page));
  await expect(salvato(page)).toHaveCount(0);

  await expect.poll(() => numeri(page)).toEqual({ Alba: 312, Brina: 98 });
  // Del primo libro è cambiato solo quel campo: è ancora da completare.
  const [dopo] = await libri(page);
  expect(dopo).toEqual({ ...prima, pagine: 312, modificatoIl: dopo?.modificatoIl });
});

test('uscendo subito il numero è salvato: dalla libreria, dalla barra e tornando indietro', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [], { rotta: '#/libri' });
  const attesi: Record<string, number> = {};
  const uscite: [string, () => Promise<unknown>][] = [
    ['Alba', () => page.getByRole('link', { name: 'Vai alla libreria' }).click()],
    ['Brina', () => page.getByRole('link', { name: 'Libreria', exact: true }).click()],
    ['Cenere', () => page.goBack()],
    ['Duna', () => pulsante(page, 'Dalla galleria o a mano').click()],
  ];
  for (const [i, [titolo, esci]] of uscite.entries()) {
    await page.evaluate(() => {
      window.location.hash = '#/aggiungi';
    });
    await aMano(page, titolo);
    attesi[titolo] = 100 + i;
    await quante(page).pressSequentially(String(100 + i));
    await esci();
    await expect(salvato(page)).toHaveCount(0);
    await expect.poll(() => numeri(page)).toEqual(attesi);
  }
});

test('lasciando l’app con la casella ancora attiva il numero è salvato', async ({ page, sito }) => {
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await aMano(page, 'Neve');
  await quante(page).pressSequentially('320');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => numeri(page)).toEqual({ Neve: 320 });
  await expect(quante(page)).toBeFocused();
});

for (const [larghezza, altezza] of [
  [320, 640],
  [360, 640],
  [390, 659],
  [1280, 800],
] as const) {
  test(`qualunque cosa si scelga o si sbagli, nulla si sposta: ${larghezza} px`, async ({
    page,
    sito,
  }) => {
    await page.setViewportSize({ width: larghezza, height: altezza });
    await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
    await aMano(page, 'Neve');
    const altezze = () =>
      page.evaluate(() =>
        ['.dove', '.quante-pagine input', '.un-altro button'].map(
          (quale) =>
            (document.querySelector(quale)?.getBoundingClientRect().top ?? 0) + window.scrollY,
        ),
      );
    const prima = await altezze();
    expect(prima).toEqual([...prima].sort((a, b) => a - b));
    // Il pulsante per il libro dopo si vede senza scorrere, e la barra in basso non lo copre.
    if (larghezza >= 360) {
      await expect(unAltro(page)).toBeInViewport({ ratio: 1 });
      const libero = await unAltro(page).evaluate((bottone) => {
        const { left, width, bottom } = bottone.getBoundingClientRect();
        return document.elementFromPoint(left + width / 2, bottom - 1) === bottone;
      });
      expect(libero).toBe(true);
    }
    expect((await quante(page).boundingBox())?.height).toBeGreaterThanOrEqual(44);
    for (const posto of POSTI) {
      await pulsante(page, posto).click();
      await expect(quante(page)).toHaveCount(posto === 'Lista dei desideri' ? 0 : 1);
      expect(await altezze(), posto).toEqual(prima);
    }
    await quante(page).fill('tante');
    await expect(page.getByRole('alert')).toContainText('Scrivi solo il numero');
    expect(await altezze(), 'con un errore').toEqual(prima);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(larghezza);
  });
}

test('un numero impossibile si segnala e non blocca; uno già scritto si corregge', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await aMano(page, 'Neve', '320');
  // L'ho già detto nella scheda: si mostra, non si richiede.
  await expect(quante(page)).toHaveCount(0);
  await expect(pagine(page)).toHaveValue('320');
  await pagine(page).fill('3200000');
  await expect(page.getByRole('alert')).toContainText('Non è salvato');
  await expect(pagine(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(pagine(page)).toHaveValue('3200000');
  await pulsante(page, 'Letto').click();
  await expect(page.getByText('Salvato. Voto e anno sono facoltativi.')).toBeVisible();
  // Resta quello di prima, non un pezzo di quello sbagliato.
  await expect.poll(() => numeri(page)).toEqual({ Neve: 320 });
  await pagine(page).fill('324');
  await pagine(page).press('Enter');
  await expect(page.getByText('Non è salvato')).toHaveCount(0);
  await expect.poll(() => numeri(page)).toEqual({ Neve: 324 });
  await pagine(page).fill('');
  await pagine(page).blur();
  await expect.poll(() => numeri(page)).toEqual({ Neve: null });
  await pagine(page).fill('0');
  await pagine(page).blur();
  await expect(page.getByRole('alert')).toContainText('Non è salvato');
  await expect.poll(() => numeri(page)).toEqual({ Neve: 320 });
});

test('dal libro di un amico le pagine arrivano già scritte', async ({ page, sito }) => {
  await motoreFinto(page);
  const suo = { ...NEVE, creatoDa: 'bea', editore: 'Ponte alle Grazie', pagine: 208 };
  await apriLibreria(page, sito, [suo], { rotta: '#/aggiungi' });
  await scatta(page, pulsante(page, /la prossima: Copertina$/));
  await pulsante(page, 'Sì, è questa').click();
  await pulsante(page, 'Salva in libreria').click();
  await expect(pagine(page)).toHaveValue('208');
  expect(await numeri(page)).toEqual({ [NEVE.titolo]: 208 });
});

test('un libro che desideravo: ora che ce l’ho si chiedono le pagine', async ({ page, sito }) => {
  await motoreFinto(page);
  const voluto = { ...NEVE, lettura: { stato: 'da-leggere', desiderato: true } } as const;
  await apriLibreria(page, sito, [voluto], { rotta: '#/aggiungi' });
  await scatta(page, pulsante(page, /la prossima: Copertina$/));
  await pulsante(page, 'Sì, ora ce l’ho').click();
  await quante(page).pressSequentially('208');
  await page.getByRole('link', { name: 'Vai alla libreria' }).click();
  await expect.poll(() => libri(page)).toMatchObject([{ pagine: 208, daCompletare: true }]);
});

test('completato con le foto, la scheda chiede le pagine una volta sola', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  const mio = (altro: object) => ({ ...NEVE, creatoDa: 'anna', daCompletare: true, ...altro });
  const contato = mio({ id: 'cadorin-contato-cccccc', pagine: 90 });
  await apriLibreria(page, sito, [mio({}), contato]);
  const completa = async (id: string) => {
    await page.evaluate((id) => {
      window.location.hash = `#/libri/${id}/completa`;
    }, id);
    await scatta(page, pulsante(page, /la prossima: Frontespizio$/), 'frontespizio');
    await expect(page.getByRole('region', { name: 'Frontespizio', exact: true })).toContainText(
      'Letta in',
    );
    await pulsante(page, 'Continua').click();
    await pulsante(page, 'Salva in libreria').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(NEVE.titolo);
  };
  await completa(NEVE.id);
  await expect(quante(page)).toBeInViewport({ ratio: 1 });
  await expect(quante(page)).not.toBeFocused();
  await quante(page).pressSequentially('208');
  await page.getByRole('link', { name: 'Libreria', exact: true }).click();
  await expect
    .poll(async () => (await libri(page)).find((l) => l.id === NEVE.id))
    .toMatchObject({ pagine: 208, daCompletare: false, editore: 'Ponte alle Grazie' });

  // Riaprendo la scheda non si chiede più, e nemmeno se il numero c'era.
  await page.evaluate((id) => {
    window.location.hash = `#/libri/${id}`;
  }, NEVE.id);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NEVE.titolo);
  await expect(page.getByText('208')).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await completa(contato.id);
  await expect(page.getByText('90', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox')).toHaveCount(0);
});

for (const [quando, pausa, lenta] of [
  // Più dei 3 secondi dopo cui parte un invio.
  ['con pause lunghe tra le cifre', 4_000, false],
  // Il libro appena salvato sta partendo proprio mentre si scrive.
  ['mentre un invio è già in corso', 700, true],
] as const) {
  test(`scrivere 320 fa un commit solo, ${quando}`, async ({ page, context, sito }) => {
    test.setTimeout(60_000);
    const finto = new GitHubFinto();
    await collegaRete(context, finto);
    await entra(page, sito, finto.invita({ login: 'anna' }));
    await page.evaluate(() => {
      window.location.hash = '#/aggiungi';
    });
    /** Il numero di pagine scritto da ogni commit che tocca il libro, dal primo. */
    const inviati = () =>
      finto.scritture
        .filter(({ percorso }) => percorso.startsWith('libri/'))
        .map(({ testo }) => (JSON.parse(testo) as { pagine: number | null }).pagine)
        .reverse();
    await aMano(page, 'Neve');
    let partito = Promise.resolve();
    if (lenta) {
      let segnala = () => {};
      partito = new Promise((fatto) => {
        segnala = fatto;
      });
      await context.route('https://api.github.com/**/git/ref/**', async (rotta) => {
        segnala();
        await new Promise((fatto) => setTimeout(fatto, 1_000));
        await rotta.fallback();
      });
    } else await expect.poll(inviati, { timeout: 10_000 }).toEqual([null]);
    await partito;
    await quante(page).click();
    for (const cifra of ['3', '2', '0']) {
      await quante(page).press(cifra);
      await page.waitForTimeout(pausa);
    }
    // Finché si scrive è partito al massimo il libro com'era, mai un pezzo di numero.
    const numerati = () => inviati().filter((n) => n !== null);
    expect(numerati()).toEqual([]);
    await quante(page).press('Enter');
    await expect(quante(page)).not.toBeFocused();
    await expect.poll(numerati, { timeout: 25_000 }).toEqual([320]);
    await expect(indicatore(page)).toHaveText('Aggiornato', { timeout: 10_000 });
    expect(numerati()).toEqual([320]);
    expect(inviati().length).toBeLessThanOrEqual(2);
  });
}
