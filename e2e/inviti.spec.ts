import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import jsQR from 'jsqr';
import { FILE_CIRCOLO } from '../src/sync/circolo';
import { GitHubFinto } from '../src/sync/githubFinto';
import { leggiInvito, scriviInvito } from '../src/sync/invito';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

// In WebKit le richieste di una pagina con un service worker attivo sfuggono a `route`.
test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const COMPUTER = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
/** Parole che chi riceve un invito non deve mai incontrare. */
const TECNICHE = /github|token|repository|sincronizz|account|ramo|chiave/i;
const SERVIZIO = 'circolo-bot';

const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const titolo = (pagina: Page) => pagina.getByRole('heading', { level: 1 });
const copiato = (pagina: Page) =>
  pagina.evaluate(() => (window as unknown as { copiato?: string }).copiato ?? '');

/** Un altro telefono o computer, con gli appunti a portata di test. */
async function dispositivo(
  browser: Browser,
  finto: GitHubFinto,
  agente = COMPUTER,
  { installata = false, ...opzioni }: BrowserContextOptions & { installata?: boolean } = {},
) {
  const contesto = await browser.newContext({
    serviceWorkers: 'block',
    locale: 'it-IT',
    reducedMotion: 'reduce',
    userAgent: agente,
    ...opzioni,
  });
  const rete = await collegaRete(contesto, finto);
  const pagina = await contesto.newPage();
  await prepara(pagina, installata);
  const righe: string[] = [];
  pagina.on('console', (m) => righe.push(m.text()));
  pagina.on('pageerror', (e) => righe.push(`${e.message}${e.stack}`));
  return { contesto, pagina, rete, righe };
}

const prepara = (pagina: Page, installata = false) =>
  pagina.addInitScript((installata) => {
    const finestra = window as unknown as { copiato: string };
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (testo: string) => {
          finestra.copiato = testo;
        },
      },
    });
    if (installata) Object.defineProperty(navigator, 'standalone', { value: true });
  }, installata);

/** Anna, con il suo token, prepara la chiave comune. */
async function amministra(pagina: Page, sito: Sito, finto: GitHubFinto) {
  await prepara(pagina);
  await entra(pagina, sito, finto.invita({ login: 'anna', name: 'Anna' }));
  await pagina.goto(`${sito.url}#/amici`);
  await pagina.getByRole('link', { name: 'Invita una persona' }).click();
  await incollaChiave(pagina, finto.invita({ login: SERVIZIO }, 'a'), 'Usa questa chiave');
  await expect(pagina.getByLabel('Come si chiama')).toBeVisible();
}

async function incollaChiave(pagina: Page, chiave: string, azione: string) {
  await pagina.locator('input[type=password]:visible').fill(chiave);
  await pulsante(pagina, azione).click();
}

/** Prepara l'invito e restituisce il messaggio da mandare. */
async function invita(pagina: Page, nome: string): Promise<string> {
  await pagina.getByLabel('Come si chiama').fill(nome);
  await pulsante(pagina, 'Prepara l’invito').click();
  const pronto = pagina.getByRole('status').filter({ hasText: `L’invito per ${nome} è pronto` });
  await pronto.getByRole('button', { name: 'Copia il link' }).click();
  await expect(pronto.getByText('Copiato: incollalo in una chat privata.')).toBeVisible();
  return copiato(pagina);
}

const linkIn = (messaggio: string) => /https?:\/\/\S+/.exec(messaggio)?.[0] ?? '';

/** L'invito di chi c'è già, senza passare dalle schermate di chi amministra. */
const invitoDi = (finto: GitHubFinto, id: string, nome: string, segno = 'a') =>
  scriviInvito({ token: finto.invita({ login: SERVIZIO }, segno), id, nome, gestore: 'Anna' });

async function aggiungiLibro(pagina: Page, sito: Sito, nome: string) {
  await pagina.goto(`${sito.url}#/aggiungi`);
  await pulsante(pagina, 'Scrivi i dati a mano').click();
  await pagina.getByRole('textbox', { name: /^Titolo( obbligatorio)?$/ }).fill(nome);
  await pulsante(pagina, 'Salva in libreria').click();
  await expect(pagina.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
}

test('chi amministra invita, chi riceve il link parte da una libreria vuota e tutto è suo', async ({
  browser,
  page: anna,
  sito,
}) => {
  test.setTimeout(60_000);
  const finto = new GitHubFinto();
  await collegaRete(anna.context(), finto);
  await amministra(anna, sito, finto);
  await aggiungiLibro(anna, sito, 'Il faro di carta');
  await anna.goto(`${sito.url}#/inviti`);
  const messaggio = await invita(anna, 'Marco');
  expect(messaggio).toMatch(/^Ciao Marco!/);
  expect(messaggio).not.toMatch(TECNICHE);
  await expect(anna.locator('.persone')).toContainText('Non ha ancora aperto il link.');
  await expect(pulsante(anna, 'Manda di nuovo il link a Marco')).toBeVisible();
  expect(Object.keys(finto.file)).toContain('utenti/marco.json');

  const { pagina: marco, contesto } = await dispositivo(browser, finto);
  await marco.goto(linkIn(messaggio));
  await expect(titolo(marco)).toHaveText('Ciao Marco');
  await expect(marco.getByRole('button')).toHaveText(['Entra']);
  expect(await marco.locator('body').innerText()).not.toMatch(TECNICHE);
  await pulsante(marco, 'Entra').click();
  await expect(marco.getByText('Non c’è ancora nessun libro.')).toBeVisible();
  await expect(indicatore(marco)).toHaveText('Aggiornato');

  await aggiungiLibro(marco, sito, 'La neve');
  await marco.getByRole('link', { name: 'Vai alla libreria' }).click();
  await marco.locator('.griglia a').click();
  await pulsante(marco, 'Segna a che punto sei').click();
  await marco.getByLabel('A che punto sei').selectOption('Letto');
  await pulsante(marco, 'Salva la lettura').click();
  await pulsante(marco, 'Scrivi una recensione').click();
  await marco.getByLabel('La tua recensione').fill('Mi è rimasto addosso.');
  await pulsante(marco, 'Fatto').click();
  await marco.goto(`${sito.url}#/impostazioni`);
  await pulsante(marco, 'Aggiorna ora').click();
  await expect(marco.getByText(/Modifiche da inviare/)).toHaveCount(0);
  await expect(indicatore(marco)).toHaveText('Aggiornato');

  const sue = finto.scritture.filter(({ percorso }) => /neve|letture\//.test(percorso));
  expect(sue.length).toBeGreaterThan(1);
  for (const { autore, testo } of sue) {
    expect(autore).toBe('marco');
    expect(testo).toMatch(/"(creatoDa|utente)": "marco"/);
  }
  expect(sue.some(({ testo }) => testo.includes('Mi è rimasto addosso.'))).toBe(true);
  // Il libro di Anna è tra gli amici, non nella sua libreria, e lì non si può modificare.
  await marco.goto(`${sito.url}#/amici`);
  await marco.locator('.amici a').click();
  await marco.locator('.griglia a').click();
  await expect(titolo(marco)).toHaveText('Il faro di carta');
  await expect(marco.getByRole('button', { name: /^Modifica/ })).toHaveCount(0);
  // Chi non amministra non trova gli inviti, nemmeno andandoci a mano.
  await marco.goto(`${sito.url}#/amici`);
  await expect(marco.getByRole('link', { name: 'Invita una persona' })).toHaveCount(0);
  await marco.goto(`${sito.url}#/inviti`);
  await expect(marco.getByText('Gli inviti li manda chi ha creato il circolo')).toBeVisible();

  await anna.goto(`${sito.url}#/impostazioni`);
  await pulsante(anna, 'Aggiorna ora').click();
  await anna.goto(`${sito.url}#/inviti`);
  await expect(anna.locator('.persone')).toContainText('Usa l’app su un dispositivo.');
  await contesto.close();
});

test('un nome già usato avvisa prima, e un invito mai aperto si annulla', async ({
  browser,
  page: anna,
  sito,
}) => {
  const finto = new GitHubFinto();
  await collegaRete(anna.context(), finto);
  await amministra(anna, sito, finto);
  const primo = linkIn(await invita(anna, 'Marco'));
  const profili = () => Object.keys(finto.file).filter((nome) => nome.startsWith('utenti/'));

  await anna.getByLabel('Come si chiama').fill(' marco');
  await pulsante(anna, 'Prepara l’invito').click();
  const avviso = anna.getByRole('alert').filter({ hasText: 'ha già un invito, non ancora usato' });
  await expect(avviso).toBeVisible();
  expect(profili()).toEqual(['utenti/anna.json', 'utenti/marco.json']);
  await avviso.getByRole('button', { name: 'Manda di nuovo il link' }).click();
  await avviso.getByRole('button', { name: 'Copia il link' }).click();
  await expect(avviso.getByText('Copiato')).toBeVisible();
  expect(linkIn(await copiato(anna))).toBe(primo);
  // Cambiando nome l'avviso non c'entra più.
  await anna.getByLabel('Come si chiama').fill('Marco R');
  await expect(avviso).toHaveCount(0);
  await anna.getByLabel('Come si chiama').fill('Marco');
  await pulsante(anna, 'Prepara l’invito').click();
  await pulsante(anna, 'È un’altra persona: invitala').click();
  await expect(anna.getByText('L’invito per Marco è pronto')).toBeVisible();
  expect(profili()).toContain('utenti/marco-2.json');

  const secondo = anna.locator('.persone > li').nth(1);
  await secondo.getByRole('button', { name: /^Annulla l’invito/ }).click();
  await expect(secondo.getByRole('alert')).toContainText('resta valido');
  await pulsante(anna, 'No, lascialo').click();
  await expect(anna.locator('.persone > li')).toHaveCount(2);
  await secondo.getByRole('button', { name: /^Annulla l’invito/ }).click();
  await pulsante(anna, 'Sì, annulla l’invito').click();
  await expect(anna.getByText('L’invito per Marco è annullato.')).toBeVisible();
  await expect(anna.locator('.persone > li')).toHaveCount(1);
  expect(profili()).toHaveLength(2);

  // Chi è entrato non si può più annullare.
  const { pagina: marco } = await dispositivo(browser, finto);
  await marco.goto(primo);
  await pulsante(marco, 'Entra').click();
  await expect(indicatore(marco)).toHaveText('Aggiornato');
  await anna.getByLabel('Come si chiama').fill('Marco');
  await pulsante(anna, 'Prepara l’invito').click();
  await expect(anna.getByRole('alert').filter({ hasText: /Marco/ })).toBeVisible();
  await expect(anna.getByRole('button', { name: /^Annulla l’invito/ })).toHaveCount(0);
});

test('su iPhone: il link guida alla schermata Home, e nell’app si incolla il codice', async ({
  browser,
  sito,
}) => {
  const finto = new GitHubFinto();
  const codice = invitoDi(finto, 'marco', 'Marco');
  const safari = await dispositivo(browser, finto, IPHONE);
  await safari.pagina.goto(`${sito.url}#/invito/${codice}`);
  await expect(titolo(safari.pagina)).toHaveText('Ciao Marco');
  const passi = safari.pagina.locator('.passi li');
  await expect(passi).toHaveText([
    /^Copia il tuo codice/,
    /Aggiungi alla schermata Home/,
    /^Vai alla schermata Home e apri GoodLibrary/,
    /^Incolla il codice/,
  ]);
  expect(await safari.pagina.locator('body').innerText()).not.toMatch(TECNICHE);
  await pulsante(safari.pagina, 'Copia il codice').click();
  expect(await copiato(safari.pagina)).toBe(codice);
  expect(safari.rete.richieste).toEqual([]);

  // L'app installata ha un archivio tutto suo: non sa nulla di Safari.
  const { pagina: app } = await dispositivo(browser, finto, IPHONE, { installata: true });
  await app.goto(sito.url);
  await expect(titolo(app)).toHaveText('Incolla il tuo invito');
  expect(await app.locator('body').innerText()).not.toMatch(TECNICHE);
  const campo = app.getByLabel('Il tuo invito');
  await campo.fill(codice.slice(0, -5));
  await pulsante(app, 'Continua').click();
  await expect(app.getByRole('alert')).toContainText('Chiedine uno nuovo a chi ti ha invitato');
  // Va bene anche tutto il messaggio.
  await campo.fill(`Ciao Marco!\n\n${sito.url}#/invito/${codice}\n\nÈ solo per te.`);
  await pulsante(app, 'Continua').click();
  await expect(titolo(app)).toHaveText('Ciao Marco');
  await pulsante(app, 'Entra').click();
  await expect(app.getByText('Non c’è ancora nessun libro.')).toBeVisible();
  await expect(indicatore(app)).toHaveText('Aggiornato');
  await app.goto('about:blank');
  await app.goto(sito.url);
  await expect(titolo(app)).toHaveText('Libreria');
  await expect(indicatore(app)).toHaveText('Aggiornato');

  // Chi non ha ancora l'invito può andare avanti lo stesso, senza essere riportato indietro.
  const { pagina: altra } = await dispositivo(browser, finto, IPHONE, { installata: true });
  await altra.goto(sito.url);
  await altra.getByRole('link', { name: 'Continua senza invito' }).click();
  await expect(titolo(altra)).toHaveText('Libreria');
});

test('su Android si propone l’installazione dopo, e da una chat si passa a Chrome', async ({
  browser,
  sito,
}) => {
  const finto = new GitHubFinto();
  const link = `${sito.url}#/invito/${invitoDi(finto, 'marco', 'Marco')}`;
  const chat = await dispositivo(browser, finto, `${ANDROID} WhatsApp/2.25`);
  await chat.pagina.goto(link);
  await expect(titolo(chat.pagina)).toHaveText('Passa a Chrome');
  await pulsante(chat.pagina, 'Copia il link').click();
  expect(await copiato(chat.pagina)).toBe(link);

  const { pagina: marco } = await dispositivo(browser, finto, ANDROID);
  await marco.goto(link);
  await marco.evaluate(() => {
    const evento = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {
        document.title = 'installazione chiesta';
      },
    });
    window.dispatchEvent(evento);
  });
  await pulsante(marco, 'Entra').click();
  await expect(titolo(marco)).toHaveText('Fatto, eccoti dentro');
  await pulsante(marco, 'Installa l’app').click();
  await expect(marco).toHaveTitle('installazione chiesta');
  // La richiesta di Chrome vale una volta sola: poi restano le istruzioni.
  await expect(marco.getByText('Aggiungi a schermata Home')).toBeVisible();
  await marco.getByRole('link', { name: 'Vai alla tua libreria' }).click();
  await expect(marco.getByText('Non c’è ancora nessun libro.')).toBeVisible();
});

test('link troncati, manomessi, malevoli o con la chiave scaduta', async ({ browser, sito }) => {
  const finto = new GitHubFinto();
  const codice = invitoDi(finto, 'marco', 'Marco');
  const { token } = leggiInvito(codice) ?? { token: '' };
  const { pagina, rete } = await dispositivo(browser, finto);
  const rotti = [
    codice.slice(0, 60),
    `${codice.slice(0, 50)}${codice[50] === 'A' ? 'B' : 'A'}${codice.slice(51)}`,
    scriviInvito({ token, id: '../libri/x', nome: 'Marco', gestore: null }),
    scriviInvito({ token, id: 'marco', nome: '', gestore: null }),
    '%E0%A4%A',
    '<img src=x onerror=alert(1)>',
  ];
  for (const rotto of rotti) {
    await pagina.goto('about:blank');
    await pagina.goto(`${sito.url}#/invito/${rotto}`);
    await expect(pagina.getByRole('alert')).toContainText(
      'Chiedine uno nuovo a chi ti ha invitato',
    );
    expect(pagina.url()).toBe(`${sito.url}#/invito`);
  }
  expect(rete.richieste).toEqual([]);

  finto.persone.delete(token);
  await pagina.goto('about:blank');
  await pagina.goto(`${sito.url}#/invito/${codice}`);
  await pulsante(pagina, 'Entra').click();
  await expect(pagina.getByRole('alert')).toContainText('Il tuo invito non vale più');
  expect(await pagina.locator('body').innerText()).not.toMatch(TECNICHE);
});

test('la chiave non resta in indirizzo, cronologia, pagina, console o memoria del browser', async ({
  browser,
  sito,
}) => {
  const finto = new GitHubFinto();
  const codice = invitoDi(finto, 'marco', 'Marco');
  const { token } = leggiInvito(codice) ?? { token: '' };
  const { pagina, righe, rete } = await dispositivo(browser, finto);
  const indirizzi: string[] = [];
  pagina.on('framenavigated', (f) => indirizzi.push(f.url()));
  // Con l'app già aperta su un'altra pagina, come quando si incolla il link nella barra.
  await pagina.goto(`${sito.url}#/diario`);
  await expect(titolo(pagina)).toHaveText('Diario');
  await pagina.evaluate((c) => {
    location.hash = `#/invito/${c}`;
  }, codice);
  await expect(titolo(pagina)).toHaveText('Ciao Marco');
  expect(pagina.url()).toBe(`${sito.url}#/invito`);
  const dentro = await pagina.content();
  await pagina.goBack();
  await expect(titolo(pagina)).toHaveText('Diario');
  expect(pagina.url()).not.toContain(codice);
  await pagina.goForward();
  // Uscendo dalla pagina l'invito si dimentica del tutto.
  await expect(titolo(pagina)).toHaveText('Incolla il tuo invito');
  expect(pagina.url()).toBe(`${sito.url}#/invito`);

  await pagina.goto('about:blank');
  await pagina.goto(`${sito.url}#/invito/${codice}`);
  await expect(titolo(pagina)).toHaveText('Ciao Marco');
  expect(pagina.url()).toBe(`${sito.url}#/invito`);
  await pulsante(pagina, 'Entra').click();
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
  await pagina.goto(`${sito.url}#/impostazioni`);
  await expect(pagina.getByText('Sei nel circolo degli amici.')).toBeVisible();
  const memoria = await pagina.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state, document.cookie]),
  );
  const tracce = [
    dentro,
    await pagina.content(),
    memoria,
    ...righe,
    ...finto.traffico,
    ...rete.richieste.map(({ url }) => url),
    ...Object.values(finto.file),
    pagina.url(),
  ];
  for (const testo of tracce) {
    expect(testo).not.toContain(token);
    expect(testo).not.toContain(codice);
  }
});

test('chi ha già una libreria qui decide prima, e non perde ciò che non è partito', async ({
  browser,
  sito,
}) => {
  const finto = new GitHubFinto();
  const { pagina, rete } = await dispositivo(browser, finto);
  await pagina.goto(`${sito.url}#/invito/${invitoDi(finto, 'bea', 'Bea')}`);
  await pulsante(pagina, 'Entra').click();
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
  rete.attiva = false;
  await aggiungiLibro(pagina, sito, 'Scritto in treno');

  const apri = () =>
    pagina.evaluate(
      (c) => {
        location.hash = `#/invito/${c}`;
      },
      invitoDi(finto, 'marco', 'Marco'),
    );
  await apri();
  await expect(titolo(pagina)).toHaveText('Entrare come Marco?');
  await expect(pagina.getByText('c’è già la libreria di Bea')).toBeVisible();
  await expect(pagina.getByRole('alert')).toContainText('modific');
  await expect(pulsante(pagina, 'Entra')).toBeDisabled();
  await pagina.getByRole('link', { name: 'No, resto Bea' }).click();
  await expect(titolo(pagina)).toHaveText('Libreria');

  // Salvata una copia si può proseguire anche senza rete... ma per entrare la rete serve.
  await apri();
  const scaricato = pagina.waitForEvent('download');
  await pulsante(pagina, 'Salva una copia').click();
  expect((await scaricato).suggestedFilename()).toMatch(/^goodlibrary-bea-.*\.zip$/);
  await pulsante(pagina, 'Entra').click();
  // Prima di arrendersi riprova qualche volta.
  await expect(pagina.getByText('Non c’è rete.')).toBeVisible({ timeout: 20_000 });

  rete.attiva = true;
  // Può partire anche da sola, appena torna la rete: allora il pulsante sparisce.
  await pulsante(pagina, 'Inviale ora')
    .click({ timeout: 2_000 })
    .catch(() => {});
  await expect(pagina.getByText(/ancora arrivat/)).toHaveCount(0, { timeout: 15_000 });
  await pulsante(pagina, 'Entra').click();
  await expect(titolo(pagina)).toHaveText('Libreria');
  await expect(pagina.getByText('Non c’è ancora nessun libro.')).toBeVisible();
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
  const suo = Object.entries(finto.file).find(([nome]) => nome.includes('scritto-in-treno'));
  expect(suo?.[1]).toContain('"creatoDa": "bea"');
});

test('un altro dispositivo entra inquadrando il codice QR', async ({ browser, sito }) => {
  const finto = new GitHubFinto();
  const { pagina } = await dispositivo(browser, finto, COMPUTER, { colorScheme: 'dark' });
  await pagina.goto(`${sito.url}#/invito/${invitoDi(finto, 'marco', 'Marco')}`);
  await pulsante(pagina, 'Entra').click();
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
  await pagina.goto(`${sito.url}#/impostazioni`);
  await expect(pagina.getByRole('img', { name: /^Codice QR/ })).toHaveCount(0);
  await pulsante(pagina, 'Mostra il mio invito').click();
  const qr = pagina.getByRole('img', { name: /^Codice QR/ });
  await expect(qr).toBeVisible();
  // Come lo vede una fotocamera: i colori veri, anche con il tema scuro.
  const { lato, punti } = await qr.evaluate((svg) => {
    const scala = 4;
    const lato = Number(svg.getAttribute('viewBox')?.split(' ')[2]) * scala;
    const tela = document.createElement('canvas');
    tela.width = tela.height = lato;
    const disegno = tela.getContext('2d');
    if (!disegno) throw new Error('canvas');
    const stile = getComputedStyle(svg);
    disegno.fillStyle = stile.backgroundColor;
    disegno.fillRect(0, 0, lato, lato);
    disegno.scale(scala, scala);
    disegno.fillStyle = stile.fill;
    disegno.fill(new Path2D(svg.querySelector('path')?.getAttribute('d') ?? ''));
    return { lato, punti: [...disegno.getImageData(0, 0, lato, lato).data] };
  });
  const letto = jsQR(new Uint8ClampedArray(punti), lato, lato, { inversionAttempts: 'dontInvert' });
  expect(letto?.data).toContain(`${sito.url}#/invito/`);

  const { pagina: tablet } = await dispositivo(browser, finto);
  await tablet.goto(letto?.data ?? '');
  await pulsante(tablet, 'Entra').click();
  await expect(indicatore(tablet)).toHaveText('Aggiornato');
  expect(JSON.parse(finto.file['utenti/marco.json'] ?? '{}').dispositivi).toHaveLength(2);
});

test('rinnovo e rimozione: chi amministra è guidato, gli altri vedono il messaggio giusto', async ({
  browser,
  page: anna,
  sito,
}) => {
  test.setTimeout(60_000);
  const finto = new GitHubFinto();
  await collegaRete(anna.context(), finto);
  await amministra(anna, sito, finto);
  const telefoni: Record<string, Page> = {};
  for (const nome of ['Marco', 'Bea']) {
    const { pagina } = await dispositivo(browser, finto);
    await pagina.goto(linkIn(await invita(anna, nome)));
    await pulsante(pagina, 'Entra').click();
    await expect(indicatore(pagina)).toHaveText('Aggiornato');
    telefoni[nome] = pagina;
  }
  const { Marco: marco, Bea: bea } = telefoni as { Marco: Page; Bea: Page };
  const aggiorna = async (pagina: Page) => {
    await pagina.goto(`${sito.url}#/impostazioni`);
    await pulsante(pagina, 'Aggiorna ora').click();
    await expect(pulsante(pagina, 'Aggiorna ora')).toBeEnabled();
  };

  // Rinnovo.
  const [prima, seconda, terza] = ['a', 'b', 'c'].map((segno) =>
    finto.invita({ login: SERVIZIO }, segno),
  ) as [string, string, string];
  await aggiorna(anna);
  await anna.goto(`${sito.url}#/inviti`);
  await anna.getByText('Rinnova la chiave').click();
  await incollaChiave(anna, prima, 'Rinnova');
  await expect(anna.getByRole('alert')).toContainText('Questa è la chiave già in uso');
  await incollaChiave(anna, seconda, 'Rinnova');
  const dopo = anna.getByRole('region', { name: 'La chiave è cambiata' });
  await expect(dopo.getByRole('heading', { name: 'La chiave è cambiata' })).toBeFocused();
  await expect(dopo).toContainText('Non sono ancora passati alla chiave nuova: Bea, Marco.');
  expect(finto.file[FILE_CIRCOLO]).not.toContain('github_pat_');
  await aggiorna(marco);
  await aggiorna(bea);
  await aggiorna(anna);
  await anna.goto(`${sito.url}#/inviti`);
  await expect(dopo).toContainText('Puoi eliminare la chiave vecchia.');
  await pulsante(anna, 'Ho eliminato la chiave vecchia').click();
  await expect(dopo).toHaveCount(0);
  finto.persone.delete(prima);
  await aggiorna(marco);
  await expect(indicatore(marco)).toHaveText('Aggiornato');

  // Rimozione.
  await anna.goto(`${sito.url}#/inviti`);
  await pulsante(anna, 'Rimuovi dal circolo (Marco)').click();
  await incollaChiave(anna, terza, 'Rimuovi Marco');
  await expect(dopo).toContainText('Elimina subito la chiave vecchia');
  await expect(anna.getByRole('region', { name: 'Non più nel circolo' })).toContainText('Marco');
  await dopo.getByRole('button', { name: 'Copia il link' }).click();
  await expect(dopo.getByText('Copiato')).toBeVisible();
  const nuovo = linkIn(await copiato(anna));
  finto.persone.delete(seconda);
  await aggiorna(marco);
  await expect(marco.getByRole('alert')).toContainText('Il tuo invito non vale più');
  await expect(indicatore(marco)).toHaveText('Non riesco ad aggiornare');

  await bea.goto(`${sito.url}#/impostazioni`);
  await pulsante(bea, 'Aggiorna ora').click();
  await bea.getByRole('link', { name: /^Hai ricevuto un invito nuovo/ }).click();
  await bea.getByLabel('Il tuo invito').fill(nuovo);
  await pulsante(bea, 'Continua').click();
  await pulsante(bea, 'Entra').click();
  await expect(indicatore(bea)).toHaveText('Aggiornato');
  // Chi gestisce lo vede ancora tra gli amici, segnato; a chi non lo era non si propone più.
  await anna.goto(`${sito.url}#/amici`);
  await expect(anna.locator('.amici li', { hasText: 'Marco' })).toContainText(
    'Non è più nel circolo',
  );
  await bea.goto(`${sito.url}#/amici`);
  await expect(bea.locator('.amici li')).toHaveCount(1);
  await expect(bea.getByRole('main')).not.toContainText('Marco');
});

test('se il browser non lascia copiare, il testo si seleziona a mano', async ({
  browser,
  sito,
}) => {
  const finto = new GitHubFinto();
  const codice = invitoDi(finto, 'marco', 'Marco');
  const { pagina } = await dispositivo(browser, finto, IPHONE);
  await pagina.goto(`${sito.url}#/invito/${codice}`);
  await pagina.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new Error('vietato');
    };
  });
  await pulsante(pagina, 'Copia il codice').click();
  await expect(pagina.getByLabel(/selezionalo e copialo a mano/)).toHaveValue(codice);
});
