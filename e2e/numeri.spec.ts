import type { BrowserContext, Page } from '@playwright/test';
import { creaLibro, creaUtente, modificaLibro } from '../src/dominio/crea';
import { scriviJson } from '../src/dominio/formato';
import { percorsoDi } from '../src/dominio/percorsi';
import type { Libro } from '../src/dominio/schemi';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, LIBRI } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const pulsante = (pagina: Page, name: string | RegExp) =>
  pagina.getByRole('button', { name, exact: typeof name === 'string' });
const casella = (pagina: Page, titolo: string) =>
  pagina.getByRole('checkbox', { name: new RegExp(`^${titolo}`) });
const numero = (pagina: Page, titolo: string) =>
  pagina.getByRole('textbox', { name: `Pagine di ${titolo}`, exact: true });

const crea = (titolo: string, chi = 'anna', campi: Partial<Libro> = {}) =>
  creaLibro({ titolo, autori: ['Ada Moro'], ...campi }, chi, new Date('2026-12-28T10:00:00Z'));

const voce = ({ id, titolo, modificatoIl }: Libro, pagine: number, altro: object = {}) => ({
  id,
  titolo,
  modificatoIl,
  pagine,
  sicuro: true,
  alternative: [],
  nota: null,
  ...altro,
});
const file = (libri: object[], altro: object = {}) => ({
  name: 'da-caricare.json',
  mimeType: 'application/json',
  buffer: Buffer.from(
    JSON.stringify({
      formato: 'goodlibrary-numeri-di-pagina',
      versione: 1,
      di: 'anna',
      copiaDel: new Date().toISOString(),
      libri,
      ...altro,
    }),
  ),
});
const scegli = (pagina: Page, quale: ReturnType<typeof file>) =>
  pagina.getByLabel('File dei numeri di pagina').setInputFiles(quale);

/** Un GitHub in cui Anna gestisce il circolo, e l'app appena collegata. */
async function prepara(pagina: Page, contesto: BrowserContext, sito: Sito) {
  const libri = {
    faro: crea('Il faro'),
    vento: crea('Il vento'),
    mare: crea('Mare'),
    neve: crea('Neve'),
    pieno: crea('Già contato', 'anna', { pagine: 80 }),
    diBea: crea('Quello di Bea', 'bea'),
  };
  const finto = new GitHubFinto();
  const file: Record<string, string> = {
    'circolo.json': JSON.stringify({
      versione: 1,
      servizio: 'circolo-bot',
      impronta: '0'.repeat(16),
      gestisce: 'anna',
    }),
    'utenti/anna.json': scriviJson('utenti', creaUtente('anna', 'Anna')),
    'utenti/bea.json': scriviJson('utenti', creaUtente('bea', 'Bea')),
  };
  for (const libro of Object.values(libri)) {
    file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
  }
  finto.scriviAMano(file);
  await collegaRete(contesto, finto);
  await entra(pagina, sito, finto.invita({ login: 'anna' }));
  const remoto = (libro: Libro): unknown =>
    JSON.parse(finto.file[percorsoDi('libri', libro)] ?? 'null');
  return { finto, libri, remoto };
}

const ORA = expect.stringMatching(/^\d{4}-/);

test('carica i numeri con un invio solo, tocca solo quel campo, e si annulla', async ({
  page,
  context,
  sito,
}) => {
  const { finto, libri, remoto } = await prepara(page, context, sito);
  await page.getByRole('link', { name: 'Carica i numeri di pagina' }).click();
  await scegli(
    page,
    file([
      voce(libri.faro, 120),
      voce(libri.vento, 200),
      voce(libri.mare, 550, { sicuro: false, alternative: [300, 250], nota: 'In 2 volumi.' }),
      voce(libri.neve, 90, { sicuro: false, alternative: [95] }),
      voce(libri.pieno, 81),
      voce(libri.diBea, 60),
      voce(crea('Sparito'), 70),
    ]),
  );

  // I sicuri sono scelti, i dubbi no e mostrano le alternative.
  await expect(casella(page, 'Il faro')).toBeChecked();
  await expect(casella(page, 'Mare')).not.toBeChecked();
  await expect(casella(page, 'Neve')).not.toBeChecked();
  await expect(page.getByText('In 2 volumi.')).toBeVisible();
  await expect(pulsante(page, 'Salva 2 numeri')).toBeEnabled();
  await page.getByText('3 libri saltati').click();
  await expect(page.getByText('Sparito')).toBeVisible();
  await expect(page.getByText('Già contato')).toBeVisible();
  await expect(casella(page, 'Quello di Bea')).toHaveCount(0);

  // Un libro per riga, con il titolo che ha spazio e il numero accanto.
  const [riga, elenco, testo] = await Promise.all(
    [
      page.getByRole('listitem').filter({ has: numero(page, 'Il faro') }),
      page.getByRole('region', { name: 'Sicuri' }),
      page.getByText('Il faro', { exact: true }),
    ].map((elemento) => elemento.boundingBox()),
  );
  expect(riga?.width).toBeCloseTo(elenco?.width ?? 0, 0);
  expect(testo?.height).toBeLessThan(40);

  // Un numero si corregge, uno vuoto non parte, un'alternativa scelta seleziona il libro.
  await numero(page, 'Il vento').fill('');
  await expect(casella(page, 'Il vento')).toBeDisabled();
  await expect(pulsante(page, 'Salva 1 numero')).toBeEnabled();
  await numero(page, 'Il vento').fill('201');
  await pulsante(page, 'Usa 300 per Mare').click();
  await expect(numero(page, 'Mare')).toHaveValue('300');
  await expect(casella(page, 'Mare')).toBeChecked();
  await pulsante(page, 'Usa 550 per Mare').click();

  const prima = { ...finto.file };
  const commit = finto.cronologia.length;
  await pulsante(page, 'Salva 3 numeri').click();
  await expect(page.getByText('3 numeri di pagina salvati.')).toBeVisible();
  await expect(page.getByText('3 libri saltati')).toBeVisible();
  await expect.poll(() => finto.cronologia[0], { timeout: 15_000 }).toBe('aggiorna 3 libri');
  await expect(indicatore(page)).toHaveText('Aggiornato');
  expect(finto.cronologia.length - commit).toBe(1);

  const dopo = { modificatoDa: 'anna', modificatoIl: ORA };
  expect(remoto(libri.faro)).toEqual({ ...libri.faro, ...dopo, pagine: 120 });
  expect(remoto(libri.vento)).toEqual({ ...libri.vento, ...dopo, pagine: 201 });
  expect(remoto(libri.mare)).toEqual({ ...libri.mare, ...dopo, pagine: 550 });
  const cambiati = Object.keys(finto.file).filter((nome) => finto.file[nome] !== prima[nome]);
  expect(cambiati.sort()).toEqual(
    [libri.faro, libri.vento, libri.mare].map((libro) => percorsoDi('libri', libro)).sort(),
  );

  // Si annulla anche dopo aver girato per l'app, e dopo che è tutto partito.
  await page.getByRole('link', { name: 'Torna alle impostazioni' }).click();
  await page.getByRole('link', { name: 'Carica i numeri di pagina' }).click();
  await pulsante(page, 'Annulla').click();
  await expect(page.getByText('Annullato: 3 libri di nuovo senza numero.')).toBeVisible();
  await expect.poll(() => finto.cronologia.length - commit, { timeout: 15_000 }).toBe(2);
  expect(finto.file).toEqual(prima);

  // Il libro è tornato quello della copia: lo stesso file vale ancora.
  await scegli(page, file([voce(libri.faro, 120)]));
  await expect(pulsante(page, 'Salva 1 numero')).toBeEnabled();
});

test('un libro cambiato o cancellato altrove mentre guardo l’elenco si salta', async ({
  page,
  context,
  sito,
}) => {
  const { finto, libri, remoto } = await prepara(page, context, sito);
  await page.goto(`${sito.url}#/numeri`);
  await scegli(page, file([voce(libri.faro, 120), voce(libri.vento, 200), voce(libri.mare, 300)]));
  await expect(pulsante(page, 'Salva 3 numeri')).toBeEnabled();

  const nuovo = modificaLibro(libri.vento, { titolo: 'Il vento del nord' }, 'anna');
  finto.scriviAMano({
    [percorsoDi('libri', nuovo)]: scriviJson('libri', nuovo),
    [percorsoDi('libri', libri.mare)]: null,
  });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByText('2 libri saltati').click();
  await expect(page.getByText('Modificati dopo la copia')).toBeVisible();
  await expect(page.getByText('Cancellati, o non tra i tuoi libri')).toBeVisible();

  await pulsante(page, 'Salva 1 numero').click();
  await expect(page.getByText('1 numero di pagine salvato.')).toBeVisible();
  await expect(page.getByText('2 libri saltati')).toBeVisible();
  await expect.poll(() => remoto(libri.faro), { timeout: 15_000 }).toMatchObject({ pagine: 120 });
  expect(remoto(nuovo)).toEqual(nuovo);
  expect(remoto(libri.mare)).toBeNull();
});

test('un file sbagliato, vecchio o di un’altra persona non cambia nulla', async ({
  page,
  context,
  sito,
}) => {
  const { finto, libri } = await prepara(page, context, sito);
  const prima = { ...finto.file };
  await page.goto(`${sito.url}#/numeri`);
  const buone = [voce(libri.faro, 120)];
  const vecchio = new Date(Date.now() - 40 * 86_400_000).toISOString();
  const casi: [ReturnType<typeof file>, string][] = [
    [{ ...file([]), buffer: Buffer.from('ciao') }, 'non è un file di numeri di pagina'],
    [file([voce(libri.faro, -1)]), 'non è un file di numeri di pagina'],
    [file(buone, { di: 'bea' }), 'è di un’altra persona'],
    [file(buone, { copiaDel: vecchio }), 'ha più di 30 giorni'],
  ];
  for (const [scelto, motivo] of casi) {
    await scegli(page, scelto);
    await expect(page.getByRole('alert')).toContainText(motivo);
    await expect(page.getByRole('alert')).toContainText('Non è cambiato nulla.');
    await expect(page.getByRole('checkbox')).toHaveCount(0);
  }
  // Dopo un errore si può sceglierne uno giusto.
  await scegli(page, file(buone));
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(pulsante(page, 'Salva 1 numero')).toBeEnabled();
  expect(finto.file).toEqual(prima);
});

test('la vede solo chi gestisce il circolo', async ({ browser, sito }) => {
  for (const gestisce of ['bea', 'anna']) {
    const contesto = await browser.newContext();
    const pagina = await contesto.newPage();
    await apriLibreria(pagina, sito, LIBRI, { rotta: '#/impostazioni', gestisce });
    await expect(pagina.getByRole('heading', { name: 'La tua libreria' })).toBeVisible();
    const mia = gestisce === 'anna';
    const link = pagina.getByRole('link', { name: 'Carica i numeri di pagina' });
    await expect(link).toHaveCount(mia ? 1 : 0);
    await pagina.goto(`${sito.url}#/numeri`);
    await expect(pulsante(pagina, 'Scegli il file')).toHaveCount(mia ? 1 : 0);
    await expect(pagina.getByText('Questa pagina serve a chi gestisce')).toHaveCount(mia ? 0 : 1);
    await contesto.close();
  }
});

test('trecento libri si scorrono e si salvano insieme', async ({ page, sito }) => {
  const libri = Array.from({ length: 300 }, (_, i) => crea(`Libro inventato ${i}`));
  await apriLibreria(page, sito, libri, { rotta: '#/numeri', gestisce: 'anna' });
  await scegli(page, file(libri.map((libro, i) => voce(libro, 100 + i))));
  await numero(page, 'Libro inventato 7').fill('1234');
  await pulsante(page, 'Salva 300 numeri').click();
  await expect(page.getByText('300 numeri di pagina salvati.')).toBeVisible();
  await page.goto(`${sito.url}#/libri/${libri[7]?.id}`);
  await expect(page.getByText('1234')).toBeVisible();
});
