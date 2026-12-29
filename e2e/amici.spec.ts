import type { Page } from '@playwright/test';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const FARO = 'verdi-il-faro-di-carta-aaaaaa';
const LIBRI: LibroFinto[] = [
  {
    id: FARO,
    titolo: 'Il faro di carta',
    autori: ['Anna Verdi'],
    creatoDa: 'bea',
    foto: ['#b3281e', '#f1e0b0'],
    diBea: {
      stato: 'letto',
      inizio: '2026-02-01',
      fine: '2026-03-10',
      voto: 4.5,
      recensione: 'Resiste al vento.',
    },
  },
  {
    id: 'moro-la-neve-bbbbbb',
    titolo: 'La neve',
    autori: ['Ada Moro'],
    creatoDa: 'anna',
    lettura: { stato: 'letto' },
    diBea: { stato: 'in-lettura', inizio: '2026-04-02' },
    di: {
      carlo: { stato: 'abbandonato', fine: '2025', recensione: 'Muore Ivo.', spoiler: true },
    },
  },
  { id: 'nowak-il-treno-cccccc', titolo: 'Il treno', creatoDa: 'anna' },
];
const AMICI = { bea: 'Bea', carlo: 'Carlo', dino: 'Dino' };

const attivita = (pagina: Page) => pagina.locator('.diario > li');
const pulsante = (pagina: Page, nome: string) =>
  pagina.getByRole('button', { name: nome, exact: true });

/** Le letture di chi usa l'app, come sono nell'archivio. */
const mie = (pagina: Page) =>
  pagina.evaluate(async () => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((fatto) => {
        richiesta.onsuccess = () => fatto(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const righe = await attendi(db.transaction('letture').objectStore('letture').getAll());
    db.close();
    return righe
      .filter((r) => !r.cancellato && r.dati.utente === 'anna')
      .map((r) => `${r.dati.libroId} ${r.dati.stato}`);
  });

test('chi è solo trova come invitare qualcuno', async ({ context, page, sito, browserName }) => {
  const finto = new GitHubFinto();
  await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'anna' }));
  await page.goto(`${sito.url}#/amici`);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Per ora ci sei solo tu',
    'Come invitare qualcuno',
  ]);
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(5);
  await expect(page.getByRole('link', { name: 'i membri di circolo-colophon' })).toHaveAttribute(
    'href',
    'https://github.com/orgs/circolo-colophon/people',
  );
  await expect(page.locator('.indirizzo')).toHaveText(sito.url);
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-write']);
  await pulsante(page, 'Copia l’indirizzo').click();
  await expect(page.getByText('Copiato.')).toBeVisible();
});

test('senza account, o prima di scaricare la libreria, non sembra rotta', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [], { rotta: '#/amici', amici: {} });
  await expect(page.getByRole('heading', { name: 'Ancora nessun amico' })).toBeVisible();
  await expect(page.getByText('comparirà dopo la prima sincronizzazione')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Come invitare qualcuno' })).toBeVisible();
});

test('senza account si spiega come cominciare', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici', collegato: false });
  await expect(page.getByRole('link', { name: 'collega prima GitHub' })).toBeVisible();
  await expect(attivita(page)).toHaveCount(0);
});

test('un amico che non ha ancora fatto nulla', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI.slice(2), { rotta: '#/amici' });
  await expect(page.locator('.amici li')).toHaveText(['BeaAncora nessun libro']);
  await expect(page.getByText('Ancora nulla: qui compare quando')).toBeVisible();
  await page.locator('.amici a').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('I libri di Bea');
  await expect(page.getByText('Ancora nessun libro')).toBeVisible();
});

test('gli amici e le loro ultime attività, con gli spoiler nascosti', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici', amici: AMICI });
  await expect(page.locator('.amici li')).toHaveText([
    'Bea2 libri, 1 in comune con te',
    'Carlo1 libro, 1 in comune con te',
    'DinoAncora nessun libro',
  ]);
  const voci = attivita(page);
  await expect(voci).toHaveCount(4);
  await expect(voci.nth(0)).toContainText(/Bea ha iniziatoLa neve.*2 aprile 2026/);
  await expect(voci.nth(0)).toContainText('Nei tuoi libri: letto');
  await expect(voci.nth(1)).toContainText(/Bea ha finito e recensitoIl faro di carta/);
  await expect(voci.nth(1)).toContainText(/4,5 su 5Resiste al vento\./);
  await expect(voci.nth(2)).toContainText('Bea ha iniziatoIl faro di carta');
  await expect(voci.nth(3)).toContainText('Carlo ha lasciato e recensitoLa neve');
  await expect(voci.nth(3)).toContainText('contiene spoiler');
  await expect(page.getByText('Muore Ivo')).toHaveCount(0);
});

test('«Anch’io» dalle attività, con annulla e da tastiera', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici', amici: AMICI });
  const voce = attivita(page).nth(1);
  const anchIo = voce.getByRole('button', { name: 'Anch’io: Il faro di carta' });
  await anchIo.press('Enter');
  await voce.getByRole('button', { name: 'Voglio leggerlo' }).press('Enter');
  await expect(voce).toContainText('Aggiunto ai tuoi libri: da leggere.');
  await expect(voce.locator('.anch-io')).toBeFocused();
  // Nelle altre attività sullo stesso libro il pulsante non serve più.
  await expect(attivita(page).nth(2)).toContainText('Nei tuoi libri: da leggere');
  await expect.poll(() => mie(page)).toContain(`${FARO} da-leggere`);
  await voce.getByRole('button', { name: 'Annulla' }).click();
  await expect(anchIo).toBeVisible();
  await expect.poll(() => mie(page)).toEqual(['moro-la-neve-bbbbbb letto']);
});

test('«Anch’io» dalla scheda del libro di un amico', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  await page.getByRole('button', { name: /^Anch’io/ }).click();
  await pulsante(page, 'Lo sto leggendo').click();
  await expect(page.locator('.mia-lettura')).toContainText(/In lettura, iniziato: /);
  await expect(page.getByRole('heading', { name: 'La tua lettura' })).toBeFocused();
  await expect.poll(() => mie(page)).toContain(`${FARO} in-lettura`);
});

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`la pagina di un amico, in ${aspetto}`, async ({ page, sito }) => {
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await apriLibreria(page, sito, LIBRI, { rotta: '#/amici', amici: AMICI });
    await page.locator('.amici a').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('I libri di Bea');
    await expect(page).toHaveTitle('Bea - GoodLibrary');
    await expect(page.getByText('2 libri, 1 in comune con te.')).toBeVisible();
    // Gli stati sono i suoi, e non si possono cambiare da qui.
    await expect(pulsante(page, 'L’ho finito')).toHaveCount(0);
    const voci = page.getByRole('navigation', { name: 'Pagine' }).locator('[aria-current]');
    await expect(voci).toHaveText('Amici');
    await pulsante(page, 'Letti').click();
    if (aspetto === 'vetrina') {
      await expect(page.locator('.griglia li')).toHaveCount(1);
      await page.locator('.griglia a').click();
    } else {
      await expect(page.locator('.dorso')).toHaveCount(1);
      await page.getByRole('link', { name: 'Apri la scheda' }).click();
    }
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Il faro di carta');
    await page.goBack();
    await expect(pulsante(page, 'Letti')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Torna agli amici' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Amici');
  });
}

test('la pagina di chi non c’è', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/amici/zoe' });
  await expect(page.getByText('Questa persona non c’è')).toBeVisible();
});

test('nome e «Anch’io» arrivano all’amico, su GitHub', async ({ browser, context, page, sito }) => {
  const finto = new GitHubFinto();
  await collegaRete(context, finto);
  const altro = await browser.newContext({ serviceWorkers: 'block' });
  await collegaRete(altro, finto);
  const bruno = await altro.newPage();
  await entra(bruno, sito, finto.invita({ login: 'bruno' }));
  await bruno.goto(`${sito.url}#/prova-sync`);
  await bruno.locator('summary').getByText('Aggiungi un libro').click();
  await bruno.locator('details[open] form').getByLabel('Titolo').fill('Il faro di carta');
  await bruno.locator('details[open] form').getByRole('button', { name: 'Salva' }).click();
  await bruno.goto(`${sito.url}#/impostazioni`);
  const nome = bruno.getByLabel('Il tuo nome per gli amici');
  await expect(nome).toHaveValue('bruno');
  await expect(pulsante(bruno, 'Salva il nome')).toBeDisabled();
  await nome.fill('  Bruno il Vecchio ');
  await pulsante(bruno, 'Salva il nome').click();
  await expect(bruno.getByText('per gli amici sei Bruno il Vecchio')).toBeVisible();
  await pulsante(bruno, 'Sincronizza ora').click();
  await expect(bruno.getByText(/Modifiche da inviare/)).toHaveCount(0);
  await expect(indicatore(bruno)).toHaveText('Aggiornato');

  await entra(page, sito, finto.invita({ login: 'anna' }));
  await page.goto(`${sito.url}#/amici`);
  await expect(page.locator('.amici li')).toHaveText([
    'Bruno il Vecchio1 libro, 0 in comune con te',
  ]);
  await page.locator('.amici a').click();
  await page.locator('.griglia a').click();
  await page.getByRole('button', { name: /^Anch’io/ }).click();
  await pulsante(page, 'L’ho letto').click();
  await expect(page.locator('.mia-lettura')).toContainText('Letto');
  await page.goto(`${sito.url}#/impostazioni`);
  await pulsante(page, 'Sincronizza ora').click();
  await expect(page.getByText(/Modifiche da inviare/)).toHaveCount(0);
  await expect(indicatore(page)).toHaveText('Aggiornato');

  await pulsante(bruno, 'Sincronizza ora').click();
  await bruno.goto(`${sito.url}#/amici`);
  await expect(bruno.locator('.amici li')).toHaveText(['anna1 libro, 1 in comune con te']);
  await expect(attivita(bruno)).toContainText('anna ha finitoIl faro di carta');
  await altro.close();
});
