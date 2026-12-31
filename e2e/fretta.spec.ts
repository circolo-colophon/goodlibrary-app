import type { Page } from '@playwright/test';
import type { TipoFoto } from '../src/estrazione/tipi';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { foto, motoreFinto } from './libroInventato';
import { expect, test } from './sito';

// Aggiungere in fretta: un libro che c'è già, la sola copertina, e il resto dopo.

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

/** Lo stesso libro della copertina che il motore finto sa leggere. */
const DI_BEA: LibroFinto = {
  id: 'cadorin-quello-che-resta-bbbbbb',
  titolo: 'Quello che resta della neve',
  autori: ['Nives Cadorin'],
  editore: 'Carta Bianca',
  collana: 'Le nevi',
  annoEdizione: 2019,
  titoloOriginale: 'Was vom Schnee bleibt',
  ristampa: 4,
  annoStampa: 2021,
  creatoDa: 'bea',
  foto: ['#fbfaf5', '#22405e'],
};
/** La stessa edizione della copertina. Quella qui sopra è di un altro editore. */
const STESSA: LibroFinto = { ...DI_BEA, editore: 'Ponte alle Grazie' };
const NOMI: Record<TipoFoto, string> = {
  copertina: 'Copertina',
  frontespizio: 'Frontespizio',
  colophon: 'Colophon',
  finito: 'Finito di stampare',
};
const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const riquadro = (pagina: Page) =>
  pagina.getByRole('region', { name: /^(Ce l’ha|Ce l’hanno|Sembra che tu|Hai un’altra)/ });

async function scatta(pagina: Page, tipo: TipoFoto, con?: RegExp) {
  const immagine = await foto(pagina, tipo);
  const scelta = pagina.waitForEvent('filechooser');
  await pagina
    .getByRole('button', { name: con ?? new RegExp(`^(Scatta|Scegli) la prossima: ${NOMI[tipo]}`) })
    .click();
  await (await scelta).setFiles(immagine);
  await expect(pagina.getByRole('region', { name: NOMI[tipo], exact: true })).toContainText(
    'Letta in',
  );
}

const righe = (pagina: Page, tabella: string) =>
  pagina.evaluate(async (tabella) => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((risolvi, rifiuta) => {
        richiesta.onsuccess = () => risolvi(richiesta.result);
        richiesta.onerror = () => rifiuta(richiesta.error);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const tutte = await attendi(db.transaction(tabella).objectStore(tabella).getAll());
    db.close();
    return tutte as { id: string; dati: Record<string, unknown> }[];
  }, tabella);
const mieiLibri = async (pagina: Page) =>
  (await righe(pagina, 'libri')).map(({ dati }) => dati).filter((d) => d.creatoDa === 'anna');

/** Bea chiude l'amicizia, e la notizia arriva mentre si usa l'app. */
const finisceAmicizia = (pagina: Page) =>
  pagina.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((si) => {
      const richiesta = indexedDB.open('goodlibrary');
      richiesta.onsuccess = () => si(richiesta.result);
    });
    const t = db.transaction('utenti', 'readwrite');
    for (const login of ['anna', 'bea']) {
      const dati = { schema: 1, login, nome: login === 'bea' ? 'Bea' : 'Anna', copie: [] };
      const amicizie = { diPrima: false, verso: {} };
      const voce = { id: login, base: null, modificato: false, cancellato: false };
      t.objectStore('utenti').put({ ...voce, dati: { ...dati, amicizie } });
    }
    await new Promise((fatto) => {
      t.oncomplete = fatto;
    });
    db.close();
    new BroadcastChannel('goodlibrary-dati').postMessage(['utenti']);
  });

test('ce l’ha un’amica: una foto, e i suoi dati diventano i miei', async ({ page, sito }) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [STESSA], { rotta: '#/aggiungi' });
  await scatta(page, 'copertina');
  await expect(riquadro(page)).toContainText('Ce l’ha Bea');
  await expect(riquadro(page)).toContainText('Ponte alle Grazie');
  await expect(riquadro(page)).toContainText('Le nevi');
  await expect(riquadro(page)).toContainText('2019');
  // Non blocca: si può continuare a fotografare.
  await expect(page.getByRole('button', { name: /la prossima: Frontespizio/ })).toBeEnabled();

  await pulsante(page, 'Sì, è questa').click();
  await expect(page.getByRole('radio', { name: 'La tua foto' })).toBeChecked();
  await expect(pulsante(page, 'Letto')).toHaveCount(0);
  await pulsante(page, 'Salva in libreria').click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
  await pulsante(page, 'Letto').click();
  await page.getByRole('radio', { name: '4 su 5', exact: true }).check();
  expect(await mieiLibri(page)).toMatchObject([
    {
      titolo: 'Quello che resta della neve',
      collana: 'Le nevi',
      ristampa: null,
      annoStampa: null,
      copiaDi: DI_BEA.id,
      copertinaDa: 'anna',
      daCompletare: false,
    },
  ]);
  await expect
    .poll(async () => (await righe(page, 'letture')).map((r) => r.dati))
    .toMatchObject([{ stato: 'letto', voto: 4, utente: 'anna' }]);
  expect((await righe(page, 'libri')).find((r) => r.id === DI_BEA.id)?.dati).toMatchObject({
    ristampa: 4,
  });

  // Si riparte subito dalla copertina, e ora il libro è mio.
  await scatta(page, 'copertina', /^Aggiungi un altro: Copertina$/);
  await expect(riquadro(page)).toContainText('Sembra che tu ce l’abbia già');
});

test('è un’altra edizione: si riprende solo l’opera e si continua', async ({ page, sito }) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [DI_BEA], { rotta: '#/aggiungi' });
  await scatta(page, 'copertina');
  // L'editore si legge già in copertina, e non è quello di Bea.
  await expect(riquadro(page)).toContainText('È un’altra edizione?');
  await pulsante(page, 'È un’altra edizione').click();
  await expect(riquadro(page)).toHaveCount(0);
  await scatta(page, 'frontespizio');
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(page.locator('.campo[data-campo="titolo"]')).toContainText('Dall’altra edizione');
  await expect(page.getByRole('textbox', { name: 'Editore' })).not.toHaveValue('Carta Bianca');
  await expect(riquadro(page)).toHaveCount(0);
});

test('ho un’altra edizione: lo dicono editore e anno, appena letti', async ({ page, sito }) => {
  await motoreFinto(page);
  const mia = { ...DI_BEA, creatoDa: 'anna' };
  await apriLibreria(page, sito, [mia], { rotta: '#/aggiungi' });
  await scatta(page, 'copertina');
  await expect(riquadro(page)).toBeVisible();
  await scatta(page, 'frontespizio');
  await scatta(page, 'colophon');
  await expect(riquadro(page)).toContainText('Hai un’altra edizione');
  await expect(pulsante(page, 'È la stessa, apri la mia scheda')).toBeVisible();
  await pulsante(page, 'È un’altra edizione').click();
  await expect(riquadro(page)).toHaveCount(0);
});

test('l’amicizia finisce durante l’aggiunta: il libro sparisce e non si copia', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [STESSA], { rotta: '#/aggiungi' });
  await scatta(page, 'copertina');
  await expect(riquadro(page)).toBeVisible();
  await pulsante(page, 'Sì, è questa').click();
  await expect(page.getByText('Le nevi')).toBeVisible();
  await finisceAmicizia(page);
  await expect(page.getByText('Questo libro non si può più copiare.')).toBeVisible();
  await expect(page.getByText('Le nevi')).toHaveCount(0);
  await pulsante(page, 'Torna alle foto').click();
  await expect(page.getByRole('button', { name: /la prossima: Frontespizio/ })).toBeVisible();
  await expect(riquadro(page)).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('Bea');
});

test('di chi non è un amico non si propone nulla', async ({ page, sito }) => {
  await motoreFinto(page);
  const nessuna = { diPrima: false, verso: {} };
  await apriLibreria(page, sito, [DI_BEA], {
    rotta: '#/aggiungi',
    amicizie: { anna: nessuna, bea: nessuna },
  });
  await scatta(page, 'copertina');
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(page.getByRole('textbox', { name: 'Titolo' })).toHaveValue(DI_BEA.titolo);
  await expect(riquadro(page)).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('Bea');
});

test('il libro ce l’ho già: lo dice l’immagine, anche se il titolo letto non ha senso', async ({
  page,
  sito,
}) => {
  await motoreFinto(page, { illeggibile: true });
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await scatta(page, 'copertina');
  await page.getByRole('button', { name: 'Continua' }).click();
  await page.getByRole('textbox', { name: 'Titolo' }).fill('Quello che resta della neve');
  await page.getByRole('textbox', { name: /^Autori/ }).fill('Nives Cadorin');
  await pulsante(page, 'Salva in libreria').click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();

  await scatta(page, 'copertina', /^Aggiungi un altro: Copertina$/);
  await expect(riquadro(page)).toContainText('Sembra che tu ce l’abbia già');
  await expect(riquadro(page)).toContainText('Quello che resta della neve');
  // Dopo il «No» non torna, nemmeno riaprendo l'app.
  await pulsante(page, 'No, è un altro libro').click();
  await expect(riquadro(page)).toHaveCount(0);
  await expect
    .poll(async () => JSON.stringify(await righe(page, 'bozze')))
    .toContain('"risposto":true');
  await page.reload();
  await expect(page.getByText('Riprendi da dove eri rimasto.')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(riquadro(page)).toHaveCount(0);

  // Ricominciando sì; e la bozza si butta solo se lo si conferma.
  await pulsante(page, 'Ricomincia da capo').click();
  await pulsante(page, 'Sì, ricomincia').click();
  await scatta(page, 'copertina');
  await pulsante(page, 'Sì, apri la mia scheda').click();
  await expect(page.getByText(/^Buttare via le foto/)).toBeVisible();
  await pulsante(page, 'Sì, butta e apri la scheda').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quello che resta della neve');
  expect(await righe(page, 'bozze')).toEqual([]);
  expect(await mieiLibri(page)).toHaveLength(1);
});

test('in fretta dalla copertina, e il resto dopo con le altre foto', async ({ page, sito }) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await expect(pulsante(page, 'Salva e completa dopo')).toHaveCount(0);
  await scatta(page, 'copertina');
  await pulsante(page, 'Salva e completa dopo').click();
  await expect(page.getByRole('textbox')).toHaveCount(2);
  await page.getByRole('textbox', { name: 'Titolo' }).fill('Quel che resta della neve');
  await expect(pulsante(page, 'Da leggere')).toHaveCount(0);
  await pulsante(page, 'Salva in libreria').click();
  await pulsante(page, 'Da leggere').click();
  await expect(page.getByText('È tra i libri da completare')).toBeVisible();

  await page.getByRole('link', { name: 'Vai alla libreria' }).click();
  await pulsante(page, 'Filtri').click();
  await page.getByRole('checkbox', { name: 'Solo i libri da completare' }).check();
  await pulsante(page, 'Mostra i libri').click();
  await page.getByRole('main').getByRole('listitem').getByRole('link').click();
  await pulsante(page, 'Va bene così').click();
  await expect(page.getByText('Non è più tra i libri da completare.')).toBeVisible();
  await pulsante(page, 'Annulla').click();
  await page.getByRole('link', { name: 'Completa con le foto' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Completa con le foto');
  await expect(page.getByRole('region', { name: 'Copertina', exact: true })).toHaveCount(0);
  await scatta(page, 'frontespizio');
  await scatta(page, 'colophon');
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(page.getByRole('textbox', { name: 'Editore' })).toHaveValue('Ponte alle Grazie');

  // Il titolo scritto a mano è diverso da quello del frontespizio: si sceglie, prima di salvare.
  await pulsante(page, 'Salva in libreria').click();
  await expect(page.getByText('Prima di salvare scegli quali valori tenere.')).toBeVisible();
  await pulsante(page, 'Usa «Quello che resta della neve»').click();
  await pulsante(page, 'Salva in libreria').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quello che resta della neve');
  await expect(page.getByRole('link', { name: 'Completa con le foto' })).toHaveCount(0);
  expect(await mieiLibri(page)).toMatchObject([
    {
      titolo: 'Quello che resta della neve',
      editore: 'Ponte alle Grazie',
      annoEdizione: 2018,
      isbn: '978-88-99999-01-8',
      daCompletare: false,
    },
  ]);
  expect(await righe(page, 'bozze')).toEqual([]);
});

test('i dati principali in una schermata, e un tocco porta a ciò che è da controllare', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  await apriLibreria(page, sito, [], { rotta: '#/aggiungi' });
  await scatta(page, 'copertina');
  await scatta(page, 'frontespizio');
  await scatta(page, 'colophon');
  await page.getByRole('button', { name: 'Continua' }).click();
  const salva = pulsante(page, 'Salva in libreria');
  await expect(salva).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.principali .zona img').first()).toBeVisible();
  const spazio = await page.evaluate(() => {
    const fondo = document.querySelector('.principali')?.getBoundingClientRect().bottom ?? 1e4;
    return (document.querySelector('.comandi')?.getBoundingClientRect().top ?? 0) - fondo;
  });
  await expect(page.locator('.principali [data-stato="da-controllare"]')).toHaveCount(0);
  expect(spazio).toBeGreaterThanOrEqual(0);

  // Con la sola copertina qualcosa resta incerto.
  await pulsante(page, 'Torna alle foto').click();
  await page.getByRole('button', { name: 'Togli: Frontespizio' }).click();
  await page.getByRole('button', { name: 'Togli: Colophon' }).click();
  await page.getByRole('button', { name: 'Continua' }).click();
  const daControllare = page.getByRole('button', { name: /^\d+ da controllare$/ });
  const quanti = Number.parseInt((await daControllare.textContent()) ?? '0', 10);
  expect(quanti).toBeGreaterThan(0);
  for (let restano = quanti; restano > 0; restano--) {
    await expect(daControllare).toHaveText(`${restano} da controllare`);
    await daControllare.click();
    const campo = page.locator('.campo:focus');
    await expect(campo).toBeInViewport();
    await expect(campo).toHaveAttribute('data-stato', 'da-controllare');
  }
  await expect(daControllare).toHaveCount(0);
});
