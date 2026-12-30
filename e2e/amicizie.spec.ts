import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import { amicoDi } from '../src/dominio/amicizie';
import { creaLettura, creaLibro, creaUtente } from '../src/dominio/crea';
import { scriviJson } from '../src/dominio/formato';
import { percorsoDi } from '../src/dominio/percorsi';
import { sha1 } from '../src/dominio/sha';
import { impronta } from '../src/sync/chiave';
import { GitHubFinto } from '../src/sync/githubFinto';
import { inBase64url, scriviInvito } from '../src/sync/invito';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const COMPUTER = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/140.0 Mobile';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/18.6 Mobile/15E148 Safari/604.1';
const FRASE =
  'Anna, che gestisce il circolo, vede la libreria di tutti. Gli altri la vedono solo se diventate amici.';

const DI_BEA = 'verdi-il-faro-di-carta-aaaaaa';
const DI_CARLO = 'moro-la-neve-bbbbbb';
const LIBRI: LibroFinto[] = [
  {
    id: DI_BEA,
    titolo: 'Il faro di carta',
    autori: ['Anna Verdi'],
    creatoDa: 'bea',
    foto: ['#b3281e', '#f1e0b0'],
    diBea: { stato: 'letto', fine: '2026-03-10', recensione: 'Resiste al vento.' },
  },
  {
    id: DI_CARLO,
    titolo: 'La neve',
    autori: ['Ada Moro'],
    creatoDa: 'carlo',
    foto: ['#1d5c63'],
    di: { carlo: { stato: 'letto', fine: '2026-04', recensione: 'Fredda.' } },
  },
  {
    id: 'moro-mio-cccccc',
    titolo: 'La neve',
    autori: ['Ada Moro'],
    creatoDa: 'anna',
    lettura: { stato: 'letto' },
  },
];
const PERSONE = { bea: 'Bea', carlo: 'Carlo', dora: 'Dora' };
const si = { detto: 'si', volta: 1, chiuse: 0 } as const;
/** Anna è amica di Bea, ha ricevuto una richiesta da Carlo e non sa nulla di Dora. */
const AMICIZIE = {
  anna: { diPrima: false, verso: { bea: si } },
  bea: { diPrima: false, verso: { anna: si } },
  carlo: { diPrima: false, verso: { anna: si } },
  dora: { diPrima: false, verso: {} },
};

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const principale = (pagina: Page) => pagina.getByRole('main');
const vai = async (pagina: Page, sito: Sito, rotta: string) => {
  await pagina.goto(`${sito.url}${rotta}`);
  await expect(pagina.locator('h1')).toBeVisible();
};

test('richieste ricevute: si vedono sull’icona, si accettano e si rifiutano', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { amici: PERSONE, amicizie: AMICIZIE });
  const voce = page.getByRole('navigation', { name: 'Pagine' }).getByRole('link', {
    name: /^Amici/,
  });
  await expect(voce).toHaveAccessibleName(/^Amici ?1 richiesta di amicizia$/);
  await voce.click();
  const richieste = page.getByRole('region', { name: 'Una richiesta di amicizia' });
  await expect(richieste).toContainText('Se accetti, vi vedete a vicenda');
  await expect(richieste.getByRole('listitem')).toContainText('Carlo');
  // Di Carlo per ora c'è solo il nome.
  await expect(principale(page)).not.toContainText('La neve');
  await expect(page.locator('.amici li')).toHaveText(['Bea1 libro, 0 in comune con te']);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'Una richiesta di amicizia',
    'Chi ce l’ha?',
    'I tuoi amici',
    'Ultime attività',
    'Altre persone',
  ]);

  await pulsante(page, 'Accetta la richiesta di Carlo').press('Enter');
  await expect(page.getByText('Ora tu e Carlo siete amici')).toBeVisible();
  await expect(page.locator('.esito')).toBeFocused();
  await expect(richieste).toHaveCount(0);
  await expect(voce).toHaveAccessibleName('Amici');
  await expect(page.locator('.amici li')).toHaveText([
    'Bea1 libro, 0 in comune con te',
    'Carlo1 libro, 1 in comune con te',
  ]);
  await expect(page.locator('.diario')).toContainText('Carlo ha finito');

  await apriLibreria(page, sito, LIBRI, {
    rotta: '#/amici',
    amici: PERSONE,
    amicizie: AMICIZIE,
  });
  await pulsante(page, 'Rifiuta la richiesta di Carlo').click();
  await expect(page.getByText('Hai rifiutato la richiesta di Carlo')).toBeVisible();
  await expect(richieste).toHaveCount(0);
  await expect(voce).toHaveAccessibleName('Amici');
  const altre = page.getByRole('region', { name: 'Altre persone' });
  await expect(altre.getByRole('listitem')).toHaveCount(2);
  await expect(pulsante(page, 'Chiedi l’amicizia a Carlo')).toBeVisible();
});

test('si chiede l’amicizia, si annulla, e resta scritto che è stata chiesta', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, {
    rotta: '#/amici',
    amici: PERSONE,
    amicizie: AMICIZIE,
  });
  const dora = page.getByRole('listitem').filter({ hasText: 'Dora' });
  await pulsante(page, 'Chiedi l’amicizia a Dora').click();
  await expect(dora).toContainText('Hai chiesto l’amicizia');
  await page.reload();
  await expect(dora).toContainText('Hai chiesto l’amicizia');
  await pulsante(page, 'Annulla la richiesta a Dora').click();
  await expect(pulsante(page, 'Chiedi l’amicizia a Dora')).toBeVisible();
});

test('l’indirizzo di chi non è un amico mostra solo il nome, quello di un suo libro nulla', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, {
    rotta: '#/amici/carlo',
    amici: PERSONE,
    amicizie: AMICIZIE,
  });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Carlo');
  await expect(principale(page).getByRole('button')).toHaveText([/^Accetta/, /^Rifiuta/]);
  await expect(principale(page)).not.toContainText(/neve|\d/i);
  await vai(page, sito, '#/amici/dora');
  await expect(pulsante(page, 'Chiedi l’amicizia a Dora')).toBeVisible();

  const testo = async (rotta: string) => {
    await vai(page, sito, rotta);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Libro non trovato');
    return {
      pagina: await page.locator('body').innerText(),
      titolo: await page.title(),
      accesa: await page.locator('.navigazione [aria-current]').innerText(),
    };
  };
  const inesistente = await testo('#/libri/libro-che-non-esiste-ffffff');
  expect(await testo(`#/libri/${DI_CARLO}`)).toEqual(inesistente);
  // «Chi altro ce l'ha» non parla di Carlo, che ha lo stesso libro.
  await vai(page, sito, '#/libri/moro-mio-cccccc');
  await expect(page.getByRole('heading', { name: 'La tua lettura' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chi altro ce l’ha' })).toHaveCount(0);
});

test('«Chi ce l’ha?» trova i libri degli amici, e degli altri non lascia capire nulla', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, {
    rotta: '#/amici',
    amici: PERSONE,
    amicizie: AMICIZIE,
  });
  const cerca = page.getByRole('region', { name: 'Chi ce l’ha?' });
  const campo = cerca.getByRole('searchbox', { name: 'Cerca un libro tra quelli degli amici' });
  await campo.fill('carta VERDI');
  await expect(cerca.getByRole('status')).toHaveText('1 libro.');
  await expect(cerca.getByRole('link')).toHaveText(['Bea']);

  /** Tutta la pagina, con le parole cercate tolte: ogni altra differenza direbbe qualcosa. */
  const conRicerca = async (cercato: string) => {
    await campo.fill(cercato);
    await expect(cerca.getByRole('status')).toContainText(`«${cercato}»`);
    const testo = await page.locator('body').innerText();
    const nodi = await principale(page).locator('*').count();
    return { testo: testo.replaceAll(cercato, '…'), nodi };
  };
  const inesistente = await conRicerca('zzzzzz');
  expect(inesistente.testo).toContain('Nessuno dei tuoi amici ha un libro');
  // Di Carlo, che non è un amico: titolo, un errore di battitura, l'autore, la recensione. Ce l'ho
  // anch'io, ma i miei non sono «degli amici».
  for (const cercato of ['neve', 'La neve', 'moreo neve', 'Ada Moro', 'fredda', 'carlo']) {
    expect(await conRicerca(cercato), cercato).toEqual(inesistente);
  }

  // Accettata l'amicizia il libro compare da solo; tolta, sparisce.
  await campo.fill('neve');
  await pulsante(page, /^Accetta/).click();
  await expect(cerca.getByRole('link')).toHaveText(['Carlo']);
  await cerca.getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('La neve');
  await vai(page, sito, '#/amici/carlo');
  await pulsante(page, 'Togli l’amicizia').click();
  await pulsante(page, 'Sì, togli l’amicizia').click();
  await expect(principale(page)).toContainText('Non siete amici');
  await vai(page, sito, '#/amici');
  await expect(campo).toHaveValue('neve');
  await expect(cerca.getByRole('status')).toContainText('Nessuno dei tuoi amici');
  await expect(cerca.getByRole('link')).toHaveCount(0);
});

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`togliere un’amicizia, in ${aspetto}: sparisce subito tutto, tranne la copia`, async ({
    page,
    sito,
  }) => {
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await apriLibreria(page, sito, LIBRI, {
      rotta: `#/libri/${DI_BEA}`,
      amici: PERSONE,
      amicizie: AMICIZIE,
    });
    await page.getByRole('button', { name: /^Anch’io/ }).click();
    await pulsante(page, 'L’ho letto').click();
    await expect(page.getByText('Aggiunto ai tuoi libri: letto.')).toBeVisible();
    await vai(page, sito, '#/amici/bea');
    await pulsante(page, 'Togli l’amicizia').click();
    await expect(page.getByRole('alert')).toContainText('Non parte nessun avviso');
    await pulsante(page, 'No, resta').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('I libri di Bea');
    await pulsante(page, 'Togli l’amicizia').click();
    await pulsante(page, 'Sì, togli l’amicizia').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bea');
    await expect(page.getByText('Tu e Bea non siete più amici.')).toBeVisible();
    await expect(principale(page)).not.toContainText('faro');

    await vai(page, sito, '#/amici');
    await expect(page.getByRole('heading', { name: 'Ancora nessun amico' })).toBeVisible();
    await expect(page.locator('.diario')).toHaveCount(0);
    await vai(page, sito, `#/libri/${DI_BEA}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Libro non trovato');
    // La copia fatta con «Anch'io» è mia.
    await vai(page, sito, '#/diario');
    await expect(principale(page)).toContainText('Il faro di carta');
  });
}

test('chi gestisce è amico per forza, e lo si legge una volta e dove serve', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, {
    amici: PERSONE,
    amicizie: { ...AMICIZIE, anna: { diPrima: false, verso: {} } },
    gestisce: 'bea',
  });
  const frase = FRASE.replace('Anna', 'Bea');
  const avviso = page.getByRole('region', { name: 'Da sapere' });
  await expect(avviso).toContainText(frase);
  await page.reload();
  await expect(avviso).toContainText(frase);
  await pulsante(page, 'Ho capito').click();
  await expect(avviso).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Libreria');
  await expect(avviso).toHaveCount(0);
  for (const rotta of ['#/amici', '#/impostazioni']) {
    await vai(page, sito, rotta);
    await expect(principale(page)).toContainText(frase);
  }
  await vai(page, sito, '#/amici/bea');
  await expect(page.getByText('Gestisce il circolo, quindi vede tutte le librerie')).toBeVisible();
  await expect(pulsante(page, 'Togli l’amicizia')).toHaveCount(0);
});

test('chi gestisce vede tutti, e lo legge anche lui', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, {
    rotta: '#/amici',
    amici: PERSONE,
    amicizie: AMICIZIE,
    gestisce: 'anna',
  });
  await expect(page.locator('.amici li')).toHaveCount(3);
  await expect(page.getByRole('region', { name: 'Da sapere' })).toHaveCount(0);
  await expect(page.getByText('Gestisci tu il circolo')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Altre persone' })).toHaveCount(0);
});

test('le parole usate nelle Impostazioni sono oneste', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/impostazioni' });
  const testo = page.getByRole('region', { name: 'Chi vede che cosa' });
  await expect(testo).toContainText('non vedono la tua libreria');
  await expect(testo).toContainText('chi sa come fare potrebbe leggere anche gli altri');
  expect(await testo.innerText()).not.toMatch(/privat|segret|protett/i);
});

// Con il GitHub simulato, ognuno sul suo telefono

const SERVIZIO = 'circolo-bot';

async function telefono(browser: Browser, finto: GitHubFinto, opzioni: BrowserContextOptions = {}) {
  const contesto = await browser.newContext({
    serviceWorkers: 'block',
    locale: 'it-IT',
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 2400 },
    userAgent: COMPUTER,
    ...opzioni,
  });
  await collegaRete(contesto, finto);
  return contesto.newPage();
}

/** Un circolo già avviato, gestito da Anna. */
async function circolo(finto: GitHubFinto, gestisce: string | null = 'anna') {
  const chiave = finto.invita({ login: SERVIZIO }, 'a');
  const dati = {
    versione: 1,
    servizio: SERVIZIO,
    impronta: await impronta(chiave),
    ...(gestisce && { gestisce }),
  };
  finto.scriviAMano({ 'circolo.json': JSON.stringify(dati) });
  return chiave;
}

test('la frase su chi gestisce viene prima di «Entra», per ogni strada', async ({
  browser,
  sito,
}) => {
  const finto = new GitHubFinto();
  const token = await circolo(finto);
  finto.scriviAMano({ 'utenti/anna.json': scriviJson('utenti', creaUtente('anna', 'Anna')) });
  const codice = scriviInvito({ token, id: 'marco', nome: 'Marco', gestore: 'Anna' });
  /** La frase c'è, e nella pagina viene prima del pulsante. */
  const primaDiEntrare = async (pagina: Page, frase = FRASE) => {
    await expect(pagina.locator('main p', { hasText: frase })).toBeVisible();
    await expect(pulsante(pagina, 'Entra')).toBeVisible();
    const testo = await pagina.locator('main').innerText();
    expect(testo.indexOf(frase)).toBeGreaterThan(-1);
    expect(testo.indexOf(frase)).toBeLessThan(testo.lastIndexOf('Entra'));
  };

  const android = await telefono(browser, finto, { userAgent: ANDROID });
  await android.goto(`${sito.url}#/invito/${codice}`);
  await primaDiEntrare(android);

  const iphone = await telefono(browser, finto, { userAgent: IPHONE });
  await iphone.goto(`${sito.url}#/invito/${codice}`);
  await expect(iphone.getByText(FRASE)).toBeVisible();
  await iphone.getByText('Non riesci ad aggiungerla?').click();
  await pulsante(iphone, 'Continua qui').click();
  await primaDiEntrare(iphone);

  const app = await telefono(browser, finto);
  await app.goto(`${sito.url}#/invito`);
  await app.getByLabel('Il tuo invito').fill(codice);
  await pulsante(app, 'Continua').click();
  await primaDiEntrare(app);
  await pulsante(app, 'Entra').click();
  await expect(indicatore(app)).toHaveText('Aggiornato');
  // Lo ha appena letto: non serve ripeterglielo.
  await expect(app.getByRole('region', { name: 'Da sapere' })).toHaveCount(0);

  // Un link mandato prima delle amicizie non dice come si chiama chi gestisce.
  const parti = [1, token, 'nina', 'Nina'];
  const somma = sha1(new TextEncoder().encode(JSON.stringify(parti))).slice(0, 8);
  const vecchio = inBase64url(new TextEncoder().encode(JSON.stringify([...parti, somma])));
  const nina = await telefono(browser, finto);
  await nina.goto(`${sito.url}#/invito/${vecchio}`);
  await primaDiEntrare(nina, 'Chi gestisce il circolo vede la libreria di tutti.');
  await pulsante(nina, 'Entra').click();
  await expect(nina.getByRole('region', { name: 'Da sapere' })).toContainText(FRASE);
});

test('chi entra vede i nomi, chiede un’amicizia e la ottiene; rifiutare non si nota', async ({
  browser,
  sito,
}) => {
  test.setTimeout(90_000);
  const finto = new GitHubFinto();
  const token = await circolo(finto);
  const file: Record<string, string> = {};
  for (const [login, nome] of Object.entries({ anna: 'Anna', bea: 'Bea', carlo: 'Carlo' })) {
    const utente = creaUtente(login, nome, [], amicoDi([]));
    const libro = creaLibro({ titolo: `Libro di ${nome}` }, login);
    file[percorsoDi('utenti', utente)] = scriviJson('utenti', utente);
    file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
  }
  finto.scriviAMano(file);
  const conInvito = async (id: string, nome: string) => {
    const pagina = await telefono(browser, finto);
    await pagina.goto(`${sito.url}#/invito/${scriviInvito({ token, id, nome, gestore: 'Anna' })}`);
    await pulsante(pagina, 'Entra').click();
    await expect(indicatore(pagina)).toHaveText('Aggiornato');
    return pagina;
  };
  const aggiorna = async (pagina: Page) => {
    await vai(pagina, sito, '#/impostazioni');
    await pulsante(pagina, 'Aggiorna ora').click();
    await expect(pagina.getByText(/Modifiche da inviare/)).toHaveCount(0);
    await expect(indicatore(pagina)).toHaveText('Aggiornato');
    await vai(pagina, sito, '#/amici');
  };
  const nina = await conInvito('nina', 'Nina');
  await vai(nina, sito, '#/amici');
  await expect(nina.locator('.amici li')).toHaveText(['Anna1 libro, 0 in comune con te']);
  await expect(nina.locator('.legami strong')).toHaveText(['Bea', 'Carlo']);
  await expect(principale(nina)).not.toContainText('Libro di');
  await pulsante(nina, 'Chiedi l’amicizia a Bea').click();
  await pulsante(nina, 'Chiedi l’amicizia a Carlo').click();
  await aggiorna(nina);

  const [bea, carlo] = [await conInvito('bea', 'Bea'), await conInvito('carlo', 'Carlo')];
  await vai(bea, sito, '#/amici');
  await pulsante(bea, 'Accetta la richiesta di Nina').click();
  await aggiorna(bea);
  await vai(carlo, sito, '#/amici');
  await pulsante(carlo, 'Rifiuta la richiesta di Nina').click();
  await aggiorna(carlo);

  await aggiorna(nina);
  await expect(nina.locator('.amici strong')).toHaveText(['Anna', 'Bea']);
  await expect(nina.locator('.legami li')).toHaveText([/^CarloHai chiesto l’amicizia/]);
  await vai(nina, sito, '#/amici/bea');
  await expect(nina.locator('.griglia li strong')).toHaveText(['Libro di Bea']);

  // Bea ci ripensa: da Nina sparisce tutto, e nessuno glielo dice.
  await vai(bea, sito, '#/amici/nina');
  await pulsante(bea, 'Togli l’amicizia').click();
  await pulsante(bea, 'Sì, togli l’amicizia').click();
  await aggiorna(bea);
  await aggiorna(nina);
  await expect(nina.locator('.amici strong')).toHaveText(['Anna']);
  await expect(pulsante(nina, 'Chiedi l’amicizia a Bea')).toBeVisible();
});

test('due compagnie e chi gestisce: in ogni pagina ognuno vede solo i propri amici', async ({
  browser,
  sito,
}) => {
  test.setTimeout(90_000);
  const finto = new GitHubFinto();
  await circolo(finto, 'elsa');
  // Anna e Bea da una parte, Carlo e Dino dall'altra. Elsa gestisce, e non è scritta da nessuna parte.
  const AMICI = { anna: ['bea'], bea: ['anna'], carlo: ['dino'], dino: ['carlo'], elsa: [] };
  type Login = keyof typeof AMICI;
  const tutti = Object.keys(AMICI) as Login[];
  const nome = (login: string) => `${login[0]?.toUpperCase()}${login.slice(1)}`;
  const file: Record<string, string> = {};
  const comuni = new Map<Login, string>();
  const propri = new Map<Login, string>();
  for (const login of tutti) {
    const utente = creaUtente(login, nome(login), [], amicoDi(AMICI[login]));
    file[percorsoDi('utenti', utente)] = scriviJson('utenti', utente);
    // Ognuno ha finito e recensito due libri. Uno lo hanno tutti: serve per «chi altro ce l'ha» e «in comune».
    for (const [dove, titolo] of [
      [propri, `Solo di ${nome(login)}`],
      [comuni, 'Mare per tutti'],
    ] as const) {
      const libro = creaLibro({ titolo, autori: [`Autore ${nome(login)}`, 'Ada Moro'] }, login);
      const lettura = creaLettura({
        libroId: libro.id,
        utente: login,
        stato: 'letto',
        fine: '2026-05',
        recensione: `Parere di ${nome(login)}`,
      });
      dove.set(login, libro.id);
      file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
      file[percorsoDi('letture', lettura)] = scriviJson('letture', lettura);
    }
  }
  finto.scriviAMano(file);

  const guarda = async (io: Login) => {
    const pagina = await telefono(browser, finto);
    await entra(pagina, sito, finto.invita({ login: io }));
    const amici = tutti.filter(
      (altro) =>
        altro !== io && (io === 'elsa' || altro === 'elsa' || AMICI[io].includes(altro as never)),
    );
    const estranei = tutti.filter((altro) => altro !== io && !amici.includes(altro));
    /** Nulla degli estranei: né titoli, né autori, né pareri. */
    const nienteDi = async (dove: string) => {
      const testo = await principale(pagina).innerText();
      for (const altro of estranei) {
        expect(testo, `${io} in ${dove}`).not.toMatch(
          new RegExp(`(Solo di|Parere di|Autore) ${nome(altro)}`),
        );
      }
    };

    await vai(pagina, sito, '#/amici');
    await expect(pagina.locator('.amici li')).toHaveText(
      amici.map((altro) => `${nome(altro)}2 libri, 1 in comune con te`),
    );
    await expect(pagina.locator('.legami strong')).toHaveText(estranei.map(nome));
    await expect(pagina.locator('.diario > li')).toHaveCount(amici.length * 4);
    await nienteDi('Amici');
    for (const altro of amici) {
      await vai(pagina, sito, `#/amici/${altro}`);
      await expect(pagina.locator('.griglia li')).toHaveCount(2);
      await vai(pagina, sito, `#/libri/${propri.get(altro)}`);
      await expect(pagina.getByRole('heading', { level: 1 })).toHaveText(`Solo di ${nome(altro)}`);
    }
    for (const altro of estranei) {
      await vai(pagina, sito, `#/amici/${altro}`);
      await expect(pagina.getByRole('heading', { level: 1 })).toHaveText(nome(altro));
      await nienteDi(`pagina di ${altro}`);
      for (const id of [propri.get(altro), comuni.get(altro)]) {
        await vai(pagina, sito, `#/libri/${id}`);
        await expect(pagina.getByRole('heading', { level: 1 })).toHaveText('Libro non trovato');
      }
    }
    await vai(pagina, sito, `#/libri/${comuni.get(io)}`);
    const altri = pagina.getByRole('region', { name: 'Chi altro ce l’ha' });
    await expect(altri.getByRole('heading', { level: 3 })).toHaveText(amici.map(nome));
    await nienteDi('scheda del libro');
    for (const rotta of ['#/libri', '#/diario', '#/statistiche', '#/prova-sync', '#/inviti']) {
      await vai(pagina, sito, rotta);
      await nienteDi(rotta);
    }
    // Il completamento in Aggiungi propone gli autori degli amici, non quelli degli altri.
    await vai(pagina, sito, '#/aggiungi');
    await pulsante(pagina, 'Scrivi i dati a mano').click();
    await pagina.getByRole('textbox', { name: /^Autori/ }).fill('Autore');
    const proposte = await pagina
      .locator('datalist option, [role=option]')
      .evaluateAll((voci) =>
        voci.map((voce) => (voce as HTMLOptionElement).value || (voce.textContent ?? '')),
      );
    for (const altro of estranei) expect(proposte.join()).not.toContain(nome(altro));
    await pagina.context().close();
  };
  for (const io of tutti) await guarda(io);
});
