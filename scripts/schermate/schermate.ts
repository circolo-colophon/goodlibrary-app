import type { Browser, Page } from '@playwright/test';
import { fotoPagina } from '../../e2e/paginaInventata';
import { collegaRete, entraConInvito, indicatore } from '../../e2e/rete';
import { test as base, expect, type Sito } from '../../e2e/sito';
import { impronta } from '../../src/sync/chiave';
import { FILE_CIRCOLO } from '../../src/sync/circolo';
import { GitHubFinto } from '../../src/sync/githubFinto';
import { scriviInvito } from '../../src/sync/invito';
import type { Aspetto } from '../../src/ui/aspetto';
import { ALTEZZA, type Disegno, disegna, LARGHEZZA } from './copertine';
import { type FotoFinta, fotografa } from './foto';
import { finestra, portatile, salva, telefono } from './immagini';
import { fileDelCircolo, GESTORE, IO, idLibro, OGGI, OPERE, PERSONE, titoloDi } from './libri';

// Le schermate del README. L'app è quella compilata in dist/, i dati sono di `libri.ts` e GitHub è
// quello simulato dei test: nulla esce da questo computer.

type Copertine = Map<Disegno, Uint8Array>;
const test = base.extend<object, { copertine: Copertine }>({
  copertine: [
    async ({ browser }, usa) => {
      const pagina = await browser.newPage({ viewport: { width: LARGHEZZA, height: ALTEZZA } });
      const fatte: Copertine = new Map();
      for (const [quale, opera] of Object.entries(OPERE)) {
        const disegno = disegna(quale as Disegno, opera);
        await pagina.setContent(`<style>body{margin:0}svg{display:block}</style>${disegno}`);
        const jpeg = await pagina.screenshot({ type: 'jpeg', quality: 88 });
        fatte.set(quale as Disegno, new Uint8Array(jpeg));
      }
      await pagina.close();
      await usa(fatte);
    },
    { scope: 'worker' },
  ],
});

const TELEFONO = { width: 390, height: 844 };
const COMPUTER = { width: 1400, height: 900 };

interface Come {
  aspetto?: Aspetto;
  /** Senza, la prima del suo aspetto. */
  tinta?: string;
  scuro?: boolean;
  schermo?: typeof TELEFONO;
}

/** L'app di Clelia, entrata con un invito e già aggiornata. */
async function apri(
  { browser, sito, copertine }: { browser: Browser; sito: Sito; copertine: Copertine },
  { aspetto = 'vetrina', tinta = '', scuro = false, schermo = TELEFONO }: Come = {},
): Promise<Page> {
  const conDito = schermo === TELEFONO;
  const contesto = await browser.newContext({
    viewport: schermo,
    deviceScaleFactor: 2,
    isMobile: conDito,
    hasTouch: conDito,
    colorScheme: scuro ? 'dark' : 'light',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
  });
  const finto = new GitHubFinto();
  const chiave = finto.invita({ login: 'circolo-finto' });
  const circolo = {
    versione: 1,
    servizio: 'circolo-finto',
    impronta: await impronta(chiave),
    gestisce: GESTORE,
  };
  finto.scriviAMano({
    ...fileDelCircolo(copertine),
    [FILE_CIRCOLO]: `${JSON.stringify(circolo)}\n`,
  });
  await collegaRete(contesto, finto);
  const pagina = await contesto.newPage();
  if (conDito) {
    // Lo spazio per l'orologio e per la barra dei gesti, come su un telefono vero.
    const cdp = await contesto.newCDPSession(pagina);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 38, bottom: 18 } });
  }
  await pagina.clock.setFixedTime(new Date(OGGI));
  await pagina.addInitScript(
    ([scelto, colore]) => {
      localStorage.setItem('aspetto', scelto);
      if (colore) localStorage.setItem(`colore-${scelto}`, colore);
    },
    [aspetto, tinta] as const,
  );
  const invito = { token: chiave, id: IO, nome: PERSONE[IO].nome, gestore: PERSONE[GESTORE].nome };
  await pagina.goto(`${sito.url}#/invito/${scriviInvito(invito)}`);
  await entraConInvito(pagina);
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
  // Alla prima apertura alcuni libri si disegnano prima che si sappia dov'è la loro copertina.
  await pagina.reload();
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
  return pagina;
}

const vai = async (pagina: Page, rotta: string) => {
  await pagina.evaluate((r) => {
    window.location.hash = r;
  }, rotta);
  await pagina.waitForTimeout(300);
};

/** In Scaffale: solo i libri letti, che riempiono le mensole, e in grande quello scelto. */
async function mensole(pagina: Page) {
  await pagina.getByRole('button', { name: /^Letti/ }).click();
  await pagina.getByRole('button', { name: new RegExp(`^${titoloDi('guardiafili')}`) }).click();
}
/** Porta un punto della pagina appena sotto il bordo dello schermo. */
const scorri = (pagina: Page, titolo: string | RegExp, sopra = 60) =>
  pagina
    .getByRole('heading', { name: titolo })
    .first()
    .evaluate(
      (e, sopra) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - sopra),
      sopra,
    );

/** La schermata, quando copertine, caratteri e colori non cambiano più. */
async function scatta(pagina: Page): Promise<Buffer> {
  await pagina.evaluate(() => document.fonts.ready);
  let prima = await pagina.screenshot();
  for (let giro = 0; giro < 30; giro++) {
    await pagina.waitForTimeout(350);
    const dopo = await pagina.screenshot();
    if (dopo.equals(prima)) return dopo;
    prima = dopo;
  }
  throw new Error('La pagina non si ferma.');
}

const suTelefono = async (browser: Browser, nome: string, pagina: Page) =>
  salva(browser, nome, telefono(await scatta(pagina)), 1.7);
const suComputer = async (browser: Browser, nome: string, pagina: Page) =>
  salva(browser, nome, finestra(await scatta(pagina), 1400), 1.25);

for (const aspetto of ['scaffale', 'vetrina'] as const) {
  test(`${aspetto} su computer`, async ({ browser, sito, copertine }) => {
    const pagina = await apri({ browser, sito, copertine }, { aspetto, schermo: COMPUTER });
    if (aspetto === 'scaffale') await mensole(pagina);
    await suComputer(browser, `${aspetto}-computer`, pagina);
  });
}

test('telefono e computer insieme', async ({ browser, sito, copertine }) => {
  const [grande, piccola] = await Promise.all([
    apri({ browser, sito, copertine }, { aspetto: 'scaffale', schermo: COMPUTER }),
    apri({ browser, sito, copertine }, { aspetto: 'vetrina' }),
  ]);
  await mensole(grande);
  const [computer, cellulare] = [await scatta(grande), await scatta(piccola)];
  await salva(
    browser,
    'insieme',
    `<div style="position:relative;width:1180px;height:724px">
      <div style="position:absolute;left:0;top:0">${portatile(computer, 1080)}</div>
      <div style="position:absolute;right:0;bottom:0">${telefono(cellulare, 0.66)}</div></div>`,
    1.6,
  );
});

test('la scheda di un libro', async ({ browser, sito, copertine }) => {
  const pagina = await apri({ browser, sito, copertine }, { schermo: COMPUTER });
  await vai(pagina, `#/libri/${idLibro('guardiafili')}`);
  await suComputer(browser, 'libro', pagina);
});

test('dalle foto ai dati', async ({ browser, sito, copertine }) => {
  test.setTimeout(120_000);
  const pagina = await apri({ browser, sito, copertine });
  await vai(pagina, '#/aggiungi');
  const pagine: [FotoFinta, string][] = [
    ['copertina', 'Copertina'],
    ['frontespizio', 'Frontespizio'],
    ['colophon', 'Colophon'],
  ];
  for (const [tipo, nome] of pagine) {
    const immagine = await fotografa(browser, tipo);
    const scelta = pagina.waitForEvent('filechooser');
    await pagina
      .getByRole('button', { name: new RegExp(`^(Scatta|Scegli) la prossima: ${nome}$`) })
      .click();
    await (await scelta).setFiles(immagine);
  }
  await expect(pagina.getByText(/^Letta in \d+,\d s/)).toHaveCount(3, { timeout: 90_000 });
  await pagina.evaluate(() => window.scrollTo(0, 0));
  await suTelefono(browser, 'foto', pagina);
  await pagina.getByRole('button', { name: 'Continua', exact: true }).click();
  await expect(pagina.getByRole('textbox', { name: /^Titolo/ }).first()).toHaveValue(
    titoloDi('balene'),
  );
  await suTelefono(browser, 'controllo', pagina);
  await pagina.getByRole('button', { name: 'Salva in libreria' }).click();
  await pagina.getByRole('button', { name: 'Da leggere' }).click();
  await pagina.getByRole('button', { name: 'Romanzo', exact: true }).click();
  // L'orologio è fermo: l'invio, che aspetterebbe una pausa, si chiede come tornando nell'app.
  await expect(async () => {
    await pagina.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(indicatore(pagina)).toHaveText('Aggiornato', { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await pagina.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  await suTelefono(browser, 'salvato', pagina);
});

test('un’altra tinta per ogni aspetto', async ({ browser, sito, copertine }) => {
  const [chiara, scura] = await Promise.all([
    apri({ browser, sito, copertine }, { aspetto: 'vetrina', tinta: 'salvia' }),
    apri({ browser, sito, copertine }, { aspetto: 'scaffale', tinta: 'notte' }),
  ]);
  await mensole(scura);
  const due = [await scatta(chiara), await scatta(scura)].map((foto) => telefono(foto, 0.8));
  await salva(browser, 'tinte', `<div style="display:flex;gap:28px">${due.join('')}</div>`, 1.6);
});

test('la pagina di un’amica e il proprio ex libris', async ({ browser, sito, copertine }) => {
  const pagina = await apri(
    { browser, sito, copertine },
    { aspetto: 'scaffale', schermo: COMPUTER },
  );
  await vai(pagina, '#/amici/ottavia');
  await expect(pagina.locator('.exlibris')).toBeVisible();
  await suComputer(browser, 'pagina', pagina);
  const mia = await apri({ browser, sito, copertine });
  await vai(mia, `#/amici/${IO}`);
  await mia.getByRole('button', { name: 'Ex libris' }).click();
  await expect(mia.getByRole('button', { name: 'Scarica', exact: true })).toBeEnabled();
  await suTelefono(browser, 'exlibris', mia);
});

test('una citazione dalla pagina', async ({ browser, sito, copertine }) => {
  test.setTimeout(90_000);
  const pagina = await apri({ browser, sito, copertine });
  await vai(pagina, `#/libri/${idLibro('guardiafili')}/citazione`);
  const immagine = await fotoPagina(pagina);
  const scelta = pagina.waitForEvent('filechooser');
  await pagina.getByRole('button', { name: /^(Fotografa la pagina|Scegli la foto)/ }).click();
  await (await scelta).setFiles(immagine);
  const righe = pagina.locator('.riga-pagina');
  await expect(righe.first()).toBeAttached({ timeout: 60_000 });
  // «Non è il mare che fa rumore…», due righe a metà pagina.
  await righe.nth(12).press('Enter');
  await pagina.evaluate(() => window.scrollTo(0, 0));
  await suTelefono(browser, 'citazione-righe', pagina);
  await righe.nth(13).press('Enter');
  await expect(pagina.getByLabel('Testo della citazione')).toHaveValue(/^Non è il mare/);
  await pagina.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  await suTelefono(browser, 'citazione-testo', pagina);
});

test('gli amici', async ({ browser, sito, copertine }) => {
  const pagina = await apri({ browser, sito, copertine });
  await vai(pagina, '#/amici');
  await suTelefono(browser, 'amici', pagina);
  await scorri(pagina, 'Ultime attività');
  await suTelefono(browser, 'attivita', pagina);
});

test('la scelta dell’emblema', async ({ browser, sito, copertine }) => {
  const pagina = await apri({ browser, sito, copertine }, { aspetto: 'scaffale' });
  await vai(pagina, `#/amici/${IO}`);
  await pagina.getByRole('button', { name: 'Emblema', exact: true }).click();
  await suTelefono(browser, 'emblema', pagina);
});

test('diario e statistiche', async ({ browser, sito, copertine }) => {
  const pagina = await apri({ browser, sito, copertine }, { aspetto: 'scaffale' });
  await vai(pagina, '#/statistiche');
  await suTelefono(browser, 'statistiche', pagina);
  await vai(pagina, '#/diario');
  await suTelefono(browser, 'diario', pagina);
});

test('il tuo anno in libri', async ({ browser, sito, copertine }) => {
  const pagina = await apri({ browser, sito, copertine }, { aspetto: 'scaffale' });
  await vai(pagina, '#/anno/2026');
  await pagina
    .getByRole('button', { name: `Metti in grande «${titoloDi('guardiafili')}»` })
    .click();
  await expect(pagina.getByRole('button', { name: 'Scarica', exact: true })).toBeEnabled();
  await pagina.evaluate(() => window.scrollTo(0, 0));
  await suTelefono(browser, 'anno', pagina);
});

const AGENTE_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1';
const AGENTE_ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';

/** Il telefono di chi non è mai entrato, e il suo invito. Anche la chiave è finta. */
async function chiEntra(browser: Browser, agente: string) {
  const contesto = await browser.newContext({
    viewport: TELEFONO,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: agente,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    locale: 'it-IT',
  });
  const finto = new GitHubFinto();
  const token = finto.invita({ login: 'circolo-finto' });
  await collegaRete(contesto, finto);
  const pagina = await contesto.newPage();
  const cdp = await contesto.newCDPSession(pagina);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 38, bottom: 18 } });
  await pagina.clock.setFixedTime(new Date(OGGI));
  const gestore = PERSONE[GESTORE].nome;
  const invito = scriviInvito({ token, id: IO, nome: PERSONE[IO].nome, gestore });
  return { pagina, invito };
}

/** Il titolo prende il fuoco a ogni passo: nell'immagine il contorno non serve. */
const senzaFuoco = (pagina: Page) =>
  pagina.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

test('dal link all’icona, su Android', async ({ browser, sito }) => {
  const { pagina, invito } = await chiEntra(browser, AGENTE_ANDROID);
  await pagina.goto(`${sito.url}#/invito/${invito}`);
  await expect(pagina.getByRole('button', { name: 'Entra', exact: true })).toBeVisible();
  await senzaFuoco(pagina);
  await suTelefono(browser, 'invito-android', pagina);
  // La proposta di Chrome, che nei test non arriva mai da sola.
  await pagina.evaluate(() => {
    const evento = new Event('beforeinstallprompt', { cancelable: true });
    window.dispatchEvent(Object.assign(evento, { prompt: async () => {} }));
  });
  await pagina.getByRole('button', { name: 'Entra', exact: true }).click();
  await expect(pagina.getByRole('button', { name: 'Installa', exact: true })).toBeVisible();
  await senzaFuoco(pagina);
  await suTelefono(browser, 'installa-android', pagina);
});

test('dal link all’icona, su iPhone', async ({ browser, sito }) => {
  const { pagina: safari, invito } = await chiEntra(browser, AGENTE_IPHONE);
  await safari.goto(`${sito.url}#/invito/${invito}`);
  await expect(safari.getByRole('button', { name: 'Copia il codice' })).toBeVisible();
  await senzaFuoco(safari);
  await suTelefono(browser, 'invito-iphone', safari);
  // L'app aperta dalla schermata Home, che di Safari non sa nulla.
  const { pagina: app } = await chiEntra(browser, AGENTE_IPHONE);
  await app.addInitScript(() => Object.assign(navigator, { standalone: true }));
  await app.goto(sito.url);
  await expect(app.getByLabel('Il tuo invito')).toBeVisible();
  await senzaFuoco(app);
  await suTelefono(browser, 'incolla-iphone', app);
});
