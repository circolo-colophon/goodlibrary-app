import type { Page } from '@playwright/test';
import { profiliDiPrima } from '../src/sync/dispositivoDiProva';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const LIBRI: LibroFinto[] = [
  {
    id: 'melville-moby-dick-aaaaaa',
    titolo: 'Moby Dick',
    autori: ['Herman Melville'],
    lettura: { stato: 'letto' },
    diBea: { stato: 'letto', fine: '2026-03-10' },
  },
  {
    id: 'esopo-favole-bbbbbb',
    titolo: 'Favole',
    autori: ['Esopo'],
    lettura: { stato: 'letto' },
  },
  {
    id: 'shakespeare-amleto-cccccc',
    titolo: 'Amleto',
    autori: ['William Shakespeare'],
    lettura: { stato: 'da-leggere' },
  },
];
const AMICI = { bea: 'Bea Neri', carlo: 'Carlo', dora: 'Dora' };
/** Carlo e Dora sono arrivati dopo, e non sono amici di nessuno. */
const AMICIZIE = {
  carlo: { diPrima: false, verso: {} },
  dora: { diPrima: false, verso: {} },
};
const EMBLEMI = {
  bea: { simbolo: 'volpe', colore: 'mare', sfondo: 'raggi' },
  carlo: { simbolo: 'gufo', colore: 'notte', sfondo: 'stelle' },
  dora: { simbolo: 'drago', colore: 'vino', sfondo: 'unita' },
};
const CIRCOLO = { amici: AMICI, amicizie: AMICIZIE, emblemi: EMBLEMI };

const finestra = (pagina: Page) => pagina.getByRole('dialog', { name: 'Il tuo emblema' });
const pulsante = (pagina: Page, nome: string | RegExp) =>
  finestra(pagina).getByRole('button', { name: nome });
const opzione = (pagina: Page, nome: string | RegExp) =>
  finestra(pagina).getByRole('radio', { name: nome });
/** Il disegno di un medaglione, per vedere se è cambiato. */
const anteprima = (pagina: Page) =>
  finestra(pagina)
    .locator('.emblema-anteprima .medaglione')
    .evaluate((n) => n.outerHTML);

/** Il mio emblema, com'è scritto nell'archivio. */
const conservato = (pagina: Page) =>
  pagina.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((fatto) => {
      const apertura = indexedDB.open('goodlibrary');
      apertura.onsuccess = () => fatto(apertura.result);
    });
    const riga = await new Promise<{ dati: { emblema?: unknown } }>((fatto) => {
      const lettura = db.transaction('utenti').objectStore('utenti').get('anna');
      lettura.onsuccess = () => fatto(lettura.result);
    });
    db.close();
    return riga.dati.emblema;
  });

async function apriScelta(pagina: Page) {
  await pagina.getByRole('button', { name: 'Emblema', exact: true }).press('Enter');
  await expect(opzione(pagina, 'Le iniziali')).toBeVisible();
}

/** Ciò che esce di lato, nella pagina o nella finestra, e ciò che è troppo piccolo da toccare. */
const difetti = (pagina: Page) =>
  pagina.evaluate(() => {
    const trovati: string[] = [];
    const dialogo = document.querySelector('dialog');
    for (const n of [document.documentElement, dialogo]) {
      if (n && n.scrollWidth > n.clientWidth) trovati.push(`${n.tagName} esce di lato`);
    }
    for (const n of document.querySelectorAll('.emblema-opzione, dialog button, .tocca-emblema')) {
      const { width, height } = n.getBoundingClientRect();
      if (width < 44 || height < 44) trovati.push(`${n.textContent}: ${width} x ${height}`);
      if (n.scrollWidth > n.clientWidth + 1) trovati.push(`${n.textContent}: tagliato`);
    }
    return trovati;
  });

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`${aspetto}: si sceglie in tre passi, a 360 px, e resta scelto`, async ({ page, sito }) => {
    const errori: string[] = [];
    page.on('pageerror', (e) => errori.push(e.message));
    await page.setViewportSize({ width: 360, height: 640 });
    await page.addInitScript((a) => {
      localStorage.setItem('aspetto', a);
      document.addEventListener('securitypolicyviolation', (e) => {
        throw new Error(`CSP: ${e.violatedDirective}`);
      });
    }, aspetto);
    await apriLibreria(page, sito, LIBRI, { ...CIRCOLO, rotta: '#/amici/anna' });
    const mio = page.locator('.emblema-amico .medaglione');
    await expect(mio).toHaveAttribute('data-iniziali', 'A');
    await apriScelta(page);
    await expect(opzione(page, 'Le iniziali')).toBeChecked();
    await expect(
      finestra(page).getByText(/lo vedono tutti gli iscritti, come il tuo nome/),
    ).toBeAttached();

    // Le opere lette stanno davanti alle altre del loro gruppo; «Amleto» è solo da leggere.
    const libri = finestra(page).getByRole('group', { name: 'Dai libri' }).getByRole('radio');
    await expect(libri).toHaveCount(16);
    await expect(libri.first()).toHaveAccessibleName('Balena Moby Dick L’hai letto');
    const animali = finestra(page).getByRole('group', { name: 'Animali' }).getByRole('radio');
    await expect(animali).toHaveCount(8);
    await expect(animali.nth(1)).toHaveAccessibleName('Tartaruga Favole di Esopo L’hai letto');
    await expect(finestra(page).getByText('L’hai letto')).toHaveCount(3);

    const prima = await anteprima(page);
    await opzione(page, /^Burattino/).check();
    const burattino = await anteprima(page);
    expect(burattino).not.toBe(prima);
    await expect(finestra(page).getByText('Da «Le avventure di Pinocchio»')).toBeVisible();
    expect(await difetti(page)).toEqual([]);

    await pulsante(page, /Colore$/).click();
    await expect(finestra(page).getByRole('radio')).toHaveCount(8);
    await opzione(page, 'Prugna').check();
    expect(await difetti(page)).toEqual([]);
    await pulsante(page, /Sfondo$/).click();
    await expect(finestra(page).getByRole('radio')).toHaveCount(5);
    await opzione(page, 'Squame').check();
    expect(await difetti(page)).toEqual([]);
    expect(await anteprima(page)).toContain('data-tinta="prugna"');
    await expect(finestra(page).locator('.emblema-anteprima .medaglione-motivo')).toHaveCount(1);

    await pulsante(page, 'Fatto').press('Enter');
    await expect(page.getByRole('button', { name: 'Emblema', exact: true })).toBeFocused();
    // Il disegno cambia subito, l'archivio un attimo dopo: ricaricando prima si perderebbe.
    await expect.poll(() => conservato(page)).toMatchObject({ sfondo: 'squame' });
    await page.reload();
    await expect(mio).toHaveAttribute('data-tinta', 'prugna');
    await page.locator('.tocca-emblema').click();
    await expect(page.getByText('Da «Le avventure di Pinocchio»')).toBeVisible();

    // Le iniziali tengono colore e sfondo.
    await apriScelta(page);
    await expect(opzione(page, /^Burattino/)).toBeChecked();
    await opzione(page, 'Le iniziali').check();
    await page.keyboard.press('Escape');
    await expect(mio).toHaveAttribute('data-iniziali', 'A');
    await expect(mio).toHaveAttribute('data-tinta', 'prugna');
    await expect(mio.locator('.medaglione-motivo')).toHaveCount(1);
    expect(errori).toEqual([]);
  });
}

test('con la tastiera e con lo screen reader', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { ...CIRCOLO, rotta: '#/amici/anna' });
  await apriScelta(page);
  await expect(finestra(page).getByRole('heading', { name: 'Il tuo emblema' })).toBeFocused();
  await expect(pulsante(page, /Emblema$/)).toHaveAccessibleName('Passo 1 di 3: Emblema');
  await expect(pulsante(page, /Emblema$/)).toHaveAttribute('aria-current', 'step');
  // Le frecce scelgono, e la scelta non finisce sotto ciò che resta fermo in cima o in fondo.
  await opzione(page, 'Le iniziali').focus();
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown');
  const scelta = finestra(page).locator('.emblema-opzione:has(:checked)');
  await expect(scelta.getByRole('radio')).toBeFocused();
  await expect(opzione(page, 'Le iniziali')).not.toBeChecked();
  const riquadro = async (dove: string) => {
    const misure = await finestra(page).locator(dove).boundingBox();
    if (!misure) throw new Error(dove);
    return misure;
  };
  const attiva = await riquadro('.emblema-opzione:has(:checked)');
  const cima = await riquadro('.emblema-cima');
  expect(attiva.y).toBeGreaterThanOrEqual(cima.y + cima.height - 1);
  expect(attiva.y + attiva.height).toBeLessThanOrEqual((await riquadro('.emblema-fondo')).y + 1);

  // «A caso» dice che cosa è uscito; i disegni non si leggono mai.
  await pulsante(page, 'A caso').press('Enter');
  await expect(finestra(page).getByRole('status')).toHaveText(/^.+, colore .+, sfondo .+\.$/);
  await expect(finestra(page).getByRole('img')).toHaveCount(0);
  await expect(page.locator('.medaglione:not([aria-hidden="true"])')).toHaveCount(0);
});

test('tanti tocchi, un invio solo, quando si è finito', async ({ context, page, sito }) => {
  const finto = new GitHubFinto();
  finto.scriviAMano(profiliDiPrima('anna', 'bea'));
  await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'anna' }));
  await page.goto(`${sito.url}#/amici/anna`);
  const commit = finto.cronologia.length;
  await apriScelta(page);
  await opzione(page, /^Volpe/).check();
  await opzione(page, /^Gatto/).check();
  await pulsante(page, /Colore$/).click();
  await opzione(page, 'Oliva').check();
  // Di solito una modifica parte dopo tre secondi.
  await page.waitForTimeout(4_500);
  expect(finto.cronologia).toHaveLength(commit);
  await pulsante(page, /Sfondo$/).click();
  await opzione(page, 'Stelle').check();
  await pulsante(page, 'Fatto').click();
  await expect.poll(() => finto.cronologia.length, { timeout: 10_000 }).toBe(commit + 1);
  await expect(indicatore(page)).toHaveText('Aggiornato');
  const profilo = JSON.parse(finto.file['utenti/anna.json'] ?? '{}');
  expect(profilo.emblema).toEqual({ simbolo: 'gatto', colore: 'oliva', sfondo: 'stelle' });
});

test('l’emblema degli altri compare accanto al nome, anche di chi non è un amico', async ({
  page,
  sito,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await apriLibreria(page, sito, LIBRI, { ...CIRCOLO, rotta: '#/amici' });
  // Il medaglione non si legge e non si copia: resta solo il nome.
  const bea = page.locator('.amici a');
  await expect(bea).toHaveText('Bea Neri1 libro, 1 in comune con te');
  await expect(bea.locator('.medaglione')).toHaveAttribute('data-tinta', 'mare');
  await expect(bea.locator('.medaglione-motivo')).toHaveCount(1);
  const altre = page.getByRole('region', { name: 'Altre persone' }).getByRole('listitem');
  await expect(altre.locator('strong')).toHaveText(['Carlo', 'Dora']);
  await expect(altre.nth(0).locator('.medaglione-segno')).toHaveCount(1);
  // Un simbolo che questa versione non conosce.
  await expect(altre.nth(1).locator('.medaglione')).toHaveAttribute('data-iniziali', 'D');

  // Nei posti piccoli resta solo il simbolo.
  const notizia = page.locator('.diario > li').first();
  await expect(notizia).toContainText('Bea Neri ha finito');
  await expect(notizia.locator('.medaglione-segno')).toHaveCount(1);
  await expect(notizia.locator('.medaglione-motivo, .medaglione-filo')).toHaveCount(0);
  await page.getByLabel('Cerca un libro tra quelli degli amici').fill('moby');
  const chi = page.getByRole('link', { name: 'Bea Neri: Moby Dick' });
  await expect(chi.locator('.medaglione')).toBeVisible();
  expect(await difetti(page)).toEqual([]);

  await bea.click();
  const tocca = page.getByRole('button', { name: 'L’emblema di Bea Neri: Volpe' });
  await expect(tocca).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Dalle favole di Esopo')).toHaveCount(0);
  await tocca.click();
  await expect(tocca).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('status').getByText('Dalle favole di Esopo')).toBeVisible();
  expect(await difetti(page)).toEqual([]);
  await tocca.click();
  await expect(page.getByText('Dalle favole di Esopo')).toHaveCount(0);

  await page.goto(`${sito.url}#/amici/carlo`);
  await page.getByRole('button', { name: 'L’emblema di Carlo: Gufo' }).click();
  await expect(page.getByText('Dalle favole di La Fontaine')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chiedi l’amicizia a Carlo' })).toBeVisible();
  // Le iniziali non hanno nulla da raccontare.
  await page.goto(`${sito.url}#/amici/dora`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dora');
  await expect(page.locator('.emblema-amico .medaglione')).toBeVisible();
  await expect(page.getByRole('button', { name: /^L’emblema/ })).toHaveCount(0);
});

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`${aspetto}, testo al 200%: la scelta resta usabile`, async ({ page, sito }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.addInitScript((a) => {
      localStorage.setItem('aspetto', a);
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.fontSize = '200%';
      });
    }, aspetto);
    await apriLibreria(page, sito, LIBRI, { ...CIRCOLO, rotta: '#/amici/anna' });
    await apriScelta(page);
    expect(await difetti(page)).toEqual([]);
    await opzione(page, /^Libro aperto/).check();
    await expect(opzione(page, /^Libro aperto/)).toBeInViewport();
    await pulsante(page, 'Fatto').click();
    await expect(finestra(page)).toHaveCount(0);
  });
}

test('negli inviti ognuno ha il suo emblema, anche chi non è ancora entrato', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  const profili = profiliDiPrima('anna', 'bea');
  const bea = JSON.parse(profili['utenti/bea.json'] ?? '{}');
  finto.scriviAMano({
    ...profili,
    'utenti/bea.json': JSON.stringify({ ...bea, emblema: EMBLEMI.bea }),
  });
  await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'anna' }));
  await page.goto(`${sito.url}#/inviti`);
  const chiave = finto.invita({ login: 'goodlibrary-circolo' }, 'a');
  await page.locator('input[type=password]:visible').fill(chiave);
  await page.getByRole('button', { name: 'Usa questa chiave' }).click();
  await page.getByLabel('Come si chiama').fill('Marco Neri');
  await page.getByRole('button', { name: 'Prepara l’invito' }).click();
  const persone = page.locator('.persone > li');
  const sua = (nome: string) =>
    persone.filter({ has: page.getByRole('heading', { name: nome }) }).locator('.medaglione');
  await expect(sua('Marco Neri')).toHaveAttribute('data-iniziali', 'MN');
  await expect(sua('bea')).toHaveAttribute('data-tinta', 'mare');
  await expect(sua('bea').locator('.medaglione-segno')).toHaveCount(1);
});
