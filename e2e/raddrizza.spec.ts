import type { BrowserContext, Page } from '@playwright/test';
import { creaLibro } from '../src/dominio/crea';
import { scriviJson } from '../src/dominio/formato';
import { percorsoCopertina, percorsoDi } from '../src/dominio/percorsi';
import type { Libro } from '../src/dominio/schemi';
import { GitHubFinto } from '../src/sync/githubFinto';
import { fotoStorta, guarda } from './libroStorto';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const casella = (pagina: Page, titolo: string) =>
  pagina.getByRole('checkbox', { name: new RegExp(`^${titolo}`) });
const pulsante = (pagina: Page, name: string | RegExp) => pagina.getByRole('button', { name });

/** Come i libri salvati prima che esistesse il ritaglio: non dicono nulla sulla copertina. */
const vecchio = (titolo: string, campi: Partial<Libro> = {}): Libro => ({
  ...creaLibro({ titolo, copertina: true }, 'anna', new Date('2026-12-28T10:00:00Z')),
  copertinaDa: null,
  copertinaDritta: null,
  ...campi,
});

/** Un GitHub con libri già inseriti, e l'app appena collegata. */
async function prepara(pagina: Page, contesto: BrowserContext, sito: Sito) {
  const libri = {
    faro: vecchio('Il faro'),
    vento: vecchio('Il vento'),
    mare: vecchio('Mare'),
    diBea: vecchio('Quello di Bea', { creatoDa: 'bea' }),
    dritto: vecchio('Già dritto', { copertinaDa: 'anna', copertinaDritta: true }),
  };
  await pagina.goto(sito.url);
  const storta = await fotoStorta(pagina, { larghezza: 450, exif: false });
  const unita = await pagina.evaluate(() => {
    const tela = document.createElement('canvas');
    [tela.width, tela.height] = [450, 600];
    const disegno = tela.getContext('2d');
    if (!disegno) throw new Error('canvas');
    disegno.fillStyle = '#1d5c63';
    disegno.fillRect(0, 0, 450, 600);
    return tela.toDataURL('image/jpeg', 0.9).split(',')[1] ?? '';
  });
  const finto = new GitHubFinto();
  const file: Record<string, string | Uint8Array> = {};
  for (const libro of Object.values(libri)) {
    file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
    file[percorsoCopertina(libro.id)] =
      libro === libri.mare ? new Uint8Array(Buffer.from(unita, 'base64')) : new Uint8Array(storta);
  }
  finto.scriviAMano(file);
  await collegaRete(contesto, finto);
  await entra(pagina, sito, finto.invita({ login: 'anna' }));
  const remoto = (libro: Libro) => ({
    libro: JSON.parse(finto.file[percorsoDi('libri', libro)] ?? '{}'),
    copertina: finto.byte(percorsoCopertina(libro.id)) ?? new Uint8Array(),
  });
  return { finto, libri, storta: new Uint8Array(storta), remoto };
}

test('raddrizza le copertine vecchie con un commit solo, e si annulla', async ({
  page,
  context,
  sito,
}) => {
  const { finto, libri, storta, remoto } = await prepara(page, context, sito);
  const commit = finto.cronologia.length;
  await page.getByRole('link', { name: 'Raddrizza le copertine' }).click();

  // Le affidabili sono già scelte. Quella senza bordi e già dritta non si toccano; quella di Bea non c'è.
  await expect(pulsante(page, 'Applica a 2 copertine')).toBeEnabled();
  await expect(casella(page, 'Il faro')).toBeChecked();
  await expect(casella(page, 'Il vento')).toBeChecked();
  await expect(casella(page, 'Mare')).toBeDisabled();
  await expect(page.getByText('Bordi non trovati')).toBeVisible();
  await expect(casella(page, 'Quello di Bea')).toHaveCount(0);
  await expect(casella(page, 'Già dritto')).toHaveCount(0);
  // Il libro occupa meno di 300 dei 450 px della foto.
  await expect(page.getByText(/^Resta larga solo \d+ px: conviene rifare la foto/)).toHaveCount(2);

  // Una si esclude, a un'altra si indicano gli angoli.
  await pulsante(page, 'Sistema gli angoli: Il vento').click();
  await pulsante(page, 'Escludi').click();
  await expect(casella(page, 'Il vento')).not.toBeChecked();
  await pulsante(page, 'Sistema gli angoli: Mare').click();
  await expect(page.getByText('Non ho trovato i bordi')).toBeVisible();
  await pulsante(page, 'Usa questa').click();
  await expect(casella(page, 'Mare')).toBeChecked();
  await page.getByText('1 copertina da parte').click();
  await expect(pulsante(page, 'Includi: Già dritto')).toBeVisible();
  await expect(page.getByText('Quello di Bea')).toHaveCount(0);

  await pulsante(page, 'Applica a 2 copertine').click();
  await expect(page.getByText('2 copertine raddrizzate.')).toBeVisible();
  // Di quelle rimaste piccole resta l'elenco, per rifare la foto.
  await expect(page.getByRole('link', { name: 'Il faro' })).toBeVisible();
  await expect.poll(() => finto.cronologia[0], { timeout: 15_000 }).toBe('aggiorna 2 libri');
  await expect(indicatore(page)).toHaveText('Aggiornato');
  const nuovi = finto.cronologia.length - commit;
  expect(finto.cronologia.slice(0, nuovi).filter((m) => m.includes('libri'))).toHaveLength(1);

  const { libro: dati, copertina } = remoto(libri.faro);
  expect(dati).toMatchObject({ copertinaDritta: true, copertinaDa: 'anna' });
  expect(await guarda(page, copertina)).toMatchObject({ dritta: true, exif: false });
  for (const libro of [libri.vento, libri.dritto, libri.diBea]) {
    expect(Buffer.compare(remoto(libro).copertina, storta)).toBe(0);
  }

  await pulsante(page, 'Annulla').click();
  await expect(page.getByText('2 copertine raddrizzate.')).toHaveCount(0);
  await expect(pulsante(page, 'Applica a 2 copertine')).toBeEnabled();
  await expect.poll(() => finto.cronologia.length - commit - nuovi, { timeout: 15_000 }).toBe(1);
  const rimessa = remoto(libri.faro);
  expect(rimessa.libro).toMatchObject({ copertinaDritta: null, copertinaDa: null });
  expect(Buffer.compare(rimessa.copertina, storta)).toBe(0);
});

test('se un altro mio dispositivo cambia la copertina mentre la guardo, resta quella', async ({
  page,
  context,
  sito,
}) => {
  const { finto, libri } = await prepara(page, context, sito);
  await page.goto(`${sito.url}#/raddrizza`);
  await expect(pulsante(page, 'Applica a 2 copertine')).toBeEnabled();
  const sua = new Uint8Array(await fotoStorta(page, { larghezza: 480, exif: false }));
  const percorso = percorsoCopertina(libri.faro.id);
  finto.scriviAMano({ [percorso]: sua });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(indicatore(page)).toHaveText('Aggiornato');
  // La nuova versione arriva sul dispositivo solo quando serve: qui basta che non sia più la mia.
  await expect
    .poll(() =>
      page.evaluate(async (id) => {
        const db = await new Promise<IDBDatabase>((f) => {
          const apertura = indexedDB.open('goodlibrary');
          apertura.onsuccess = () => f(apertura.result);
        });
        const voce = await new Promise<{ dati: unknown }>((f) => {
          const letta = db.transaction('copertine').objectStore('copertine').get(id);
          letta.onsuccess = () => f(letta.result);
        });
        db.close();
        return voce.dati === null;
      }, libri.faro.id),
    )
    .toBe(true);

  await pulsante(page, 'Applica a 2 copertine').click();
  await expect(page.getByText('1 copertina raddrizzata.')).toBeVisible();
  await expect(page.getByText(/nel frattempo era cambiata/)).toBeVisible();
  await expect.poll(() => finto.cronologia[0], { timeout: 15_000 }).toBe('aggiorna "Il vento"');
  expect(Buffer.compare(finto.byte(percorso) ?? new Uint8Array(), sua)).toBe(0);
});
