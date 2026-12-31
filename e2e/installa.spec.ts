import type { Browser, Page } from '@playwright/test';
import { GitHubFinto } from '../src/sync/githubFinto';
import { scriviInvito } from '../src/sync/invito';
import { apriLibreria, LIBRI } from './libreriaInventata';
import { collegaRete, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

// In WebKit le richieste di una pagina con un service worker attivo sfuggono a `route`.
test.use({ serviceWorkers: 'block' });

const CHROMIUM = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const AGENTI = {
  computer: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROMIUM}`,
  edge: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROMIUM} Edg/140.0`,
  android:
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1',
  chromeIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 CriOS/140.0 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  firefoxWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0',
  firefoxAndroid: 'Mozilla/5.0 (Android 15; Mobile; rv:143.0) Gecko/143.0 Firefox/143.0',
  firefoxMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:143.0) Gecko/20100101 Firefox/143.0',
};
type Agente = keyof typeof AGENTI;
/** Parole che nell'app non devono comparire. */
const TECNICHE = /\bPWA\b|web app|progressive|manifest|service worker|github|token|sincronizz/i;

const sezione = (pagina: Page) => pagina.locator('section[aria-labelledby="installa"]');
const promemoria = (pagina: Page) =>
  pagina.locator('section.da-sapere').filter({ hasText: 'Metti GoodLibrary tra le tue app.' });
const pulsante = (dove: Page | ReturnType<Page['locator']>, nome: string) =>
  dove.getByRole('button', { name: nome, exact: true });
const stato = (pagina: Page) => pagina.locator('.come-installare [role="status"]');
const TRE = LIBRI.slice(0, 3);

async function apri(browser: Browser, agente: Agente) {
  const contesto = await browser.newContext({
    serviceWorkers: 'block',
    locale: 'it-IT',
    userAgent: AGENTI[agente],
    hasTouch: !['computer', 'edge', 'mac', 'firefoxWindows', 'firefoxMac'].includes(agente),
    viewport: { width: 390, height: 2000 },
  });
  return contesto.newPage();
}

/** Come si comporta Chrome quando l'app si può installare. */
const proponi = (pagina: Page, risposta: 'accepted' | 'dismissed' = 'accepted') =>
  pagina.evaluate((outcome) => {
    const evento = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome }),
    });
    window.dispatchEvent(evento);
    if (!evento.defaultPrevented) throw new Error('la proposta di Chrome non è stata fermata');
  }, risposta);

/** Dentro la stessa pagina: la proposta vale solo finché non si ricarica. */
const vai = (pagina: Page, rotta: string) =>
  pagina.evaluate((r) => {
    location.hash = r;
  }, rotta);

const comeInstallata = (pagina: Page) =>
  pagina.addInitScript(() => {
    const vera = window.matchMedia.bind(window);
    window.matchMedia = (domanda) =>
      domanda.includes('display-mode: standalone') ? vera('all') : vera(domanda);
  });

/** Se nell'archivio è scritto che l'app è installata. */
const segnata = (pagina: Page) =>
  pagina.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((fatto) => {
      const apertura = indexedDB.open('goodlibrary');
      apertura.onsuccess = () => fatto(apertura.result);
    });
    const riga = await new Promise<{ valore?: { installata?: boolean } } | undefined>((fatto) => {
      const lettura = db.transaction('meta').objectStore('meta').get('installazione');
      lettura.onsuccess = () => fatto(lettura.result);
    });
    db.close();
    return riga?.valore?.installata;
  });

for (const agente of ['computer', 'android'] as const) {
  test(`${agente}: un pulsante solo, e una volta installata la sezione sparisce`, async ({
    browser,
    sito,
  }) => {
    const pagina = await apri(browser, agente);
    await apriLibreria(pagina, sito, TRE, { rotta: '#/impostazioni' });
    await proponi(pagina);
    await expect(sezione(pagina).getByRole('button')).toHaveText(['Installa']);
    await expect(sezione(pagina)).toContainText('ritrovi subito i tuoi libri');
    await expect(sezione(pagina)).not.toContainText('invito');
    await pulsante(sezione(pagina), 'Installa').click();
    await expect(sezione(pagina).getByRole('status')).toContainText('tra le tue app');
    await pagina.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await expect(sezione(pagina).getByRole('status')).toContainText('tra le tue app');
    await expect(sezione(pagina).getByRole('button')).toHaveCount(0);

    // Anche riaprendo il browser si sa che l'app c'è già.
    await vai(pagina, '#/diario');
    // Senza aspettarla la pagina potrebbe non cambiare mai: due spostamenti insieme ne fanno uno.
    await expect(pagina.getByRole('heading', { level: 1, name: 'Diario' })).toBeVisible();
    await vai(pagina, '#/impostazioni');
    await expect(pagina.getByRole('heading', { name: 'Aspetto' })).toBeVisible();
    await expect(sezione(pagina)).toHaveCount(0);
    // L'archivio si scrive un attimo dopo: ricaricando prima si perderebbe.
    await expect.poll(() => segnata(pagina)).toBe(true);
    await pagina.reload();
    await expect(pagina.getByRole('heading', { name: 'Aspetto' })).toBeVisible();
    await expect(sezione(pagina)).toHaveCount(0);

    // Tolta l'app, Chrome la propone di nuovo.
    await proponi(pagina);
    await expect(pulsante(sezione(pagina), 'Installa')).toBeVisible();
    await pagina.context().close();
  });
}

test('rifiutata: restano i passi, e se la proposta torna torna anche il pulsante', async ({
  browser,
  sito,
}) => {
  const pagina = await apri(browser, 'computer');
  await apriLibreria(pagina, sito, TRE, { rotta: '#/impostazioni' });
  await proponi(pagina, 'dismissed');
  await pulsante(sezione(pagina), 'Installa').click();
  await expect(sezione(pagina).getByRole('status')).toContainText('resta tutto com’è');
  await expect(sezione(pagina)).toContainText('Installa questa pagina come app');
  await expect(sezione(pagina).getByRole('button')).toHaveCount(0);
  await proponi(pagina);
  await expect(sezione(pagina).getByRole('button')).toHaveText(['Installa']);
  await pagina.context().close();
});

test('senza proposta: i passi giusti per ogni dispositivo', async ({ browser, sito }) => {
  test.setTimeout(90_000);
  // Qui si entra con un token e senza la chiave del circolo: un invito da copiare non c'è.
  const INVITO = 'Per ritrovarli ti servirà di nuovo il tuo token';
  const attesi: [Agente, si: string[], no: string[]][] = [
    ['computer', ['Installa questa pagina come app'], [INVITO]],
    ['edge', ['Installa questo sito come app'], [INVITO]],
    ['android', ['Installa e crea scorciatoia'], [INVITO]],
    ['firefoxWindows', ['Aggiungi scheda alla barra delle applicazioni'], [INVITO]],
    ['firefoxAndroid', ['Aggiungi app alla schermata principale'], [INVITO]],
    ['iphone', [INVITO, 'Condividi', 'Aggiungi alla schermata Home'], ['Dock']],
    ['mac', [INVITO, 'Aggiungi al Dock', 'usa Chrome'], ['schermata Home']],
    ['chromeIphone', [INVITO, 'conviene usare Safari'], ['Dock', 'schermata Home']],
    ['firefoxMac', [INVITO, 'non si può installare: usa Chrome'], ['Dock']],
  ];
  for (const [agente, si, no] of attesi) {
    const pagina = await apri(browser, agente);
    await apriLibreria(pagina, sito, TRE, { rotta: '#/impostazioni' });
    await expect(sezione(pagina), agente).toBeVisible();
    for (const testo of si) await expect(sezione(pagina), agente).toContainText(testo);
    for (const testo of no) await expect(sezione(pagina), agente).not.toContainText(testo);
    await expect(pulsante(sezione(pagina), 'Installa'), agente).toHaveCount(0);
    await pagina.context().close();
  }
});

test('già installata: niente sezione né promemoria, anche guardandola poi dal browser', async ({
  browser,
  sito,
}) => {
  const pagina = await apri(browser, 'computer');
  const app = await pagina.context().newPage();
  await comeInstallata(app);
  await apriLibreria(app, sito, TRE, { promemoria: true });
  await expect(app.getByText('Il faro di carta').first()).toBeVisible();
  await expect(promemoria(app)).toHaveCount(0);
  await vai(app, '#/impostazioni');
  await expect(app.getByRole('heading', { name: 'Aspetto' })).toBeVisible();
  await expect(sezione(app)).toHaveCount(0);
  await app.close();

  await pagina.goto(`${sito.url}#/impostazioni`);
  await expect(pagina.getByRole('heading', { name: 'Aspetto' })).toBeVisible();
  await expect(sezione(pagina)).toHaveCount(0);
  await pagina.context().close();
});

test('promemoria: dal terzo libro, e un tocco lo chiude per sempre', async ({ browser, sito }) => {
  const pagina = await apri(browser, 'computer');
  await apriLibreria(pagina, sito, LIBRI.slice(0, 2), { promemoria: true });
  await proponi(pagina);
  const tornaInLibreria = async () => {
    await vai(pagina, '#/diario');
    await expect(pagina.getByRole('heading', { level: 1 })).toHaveText('Diario');
    await vai(pagina, '#/libri');
    await expect(pagina.getByText('Il faro di carta').first()).toBeVisible();
  };
  await tornaInLibreria();
  await expect(promemoria(pagina)).toHaveCount(0);

  await apriLibreria(pagina, sito, TRE, { promemoria: true });
  // Senza la proposta non si sa se è già installata: si tace.
  await expect(pagina.getByText('Il faro di carta').first()).toBeVisible();
  await expect(promemoria(pagina)).toHaveCount(0);
  await proponi(pagina);
  // E non compare mentre si guarda la pagina: sposterebbe i libri.
  await expect(promemoria(pagina)).toHaveCount(0);
  await tornaInLibreria();
  await expect(promemoria(pagina).getByRole('button')).toHaveText(['Installa', 'No, grazie']);
  expect(await promemoria(pagina).innerText()).not.toMatch(TECNICHE);
  await pulsante(promemoria(pagina), 'No, grazie').click();
  await expect(promemoria(pagina)).toHaveCount(0);
  await pagina.reload();
  await proponi(pagina);
  await tornaInLibreria();
  await expect(promemoria(pagina)).toHaveCount(0);
  // In Impostazioni si può ancora.
  await vai(pagina, '#/impostazioni');
  await expect(pulsante(sezione(pagina), 'Installa')).toBeVisible();
  await pagina.context().close();
});

test('promemoria: mai con un altro avviso, mai su iPhone, e su Mac porta ai passi', async ({
  browser,
  sito,
}) => {
  test.setTimeout(60_000);
  const mac = await apri(browser, 'mac');
  // Bea gestisce il circolo: va letto prima quello.
  await apriLibreria(mac, sito, TRE, { promemoria: true, gestisce: 'bea' });
  const altro = mac.getByRole('region', { name: 'Da sapere' });
  await expect(altro).toBeVisible();
  await expect(promemoria(mac)).toHaveCount(0);
  await altro.getByRole('button', { name: 'Ho capito' }).click();
  await expect(promemoria(mac)).toBeVisible();
  await expect(altro).toHaveCount(0);
  await pulsante(promemoria(mac), 'Come si fa').click();
  await expect(sezione(mac)).toContainText('Aggiungi al Dock');
  await vai(mac, '#/libri');
  await expect(mac.getByText('Il faro di carta').first()).toBeVisible();
  await expect(promemoria(mac)).toHaveCount(0);
  await mac.context().close();

  // Con l'invito a guardare il proprio anno: prima l'uno, poi l'altro.
  const anno = await apri(browser, 'mac');
  await anno.clock.setFixedTime(new Date('2026-12-20T10:00:00'));
  const letti = LIBRI.map((libro, i) => ({
    ...libro,
    lettura: { stato: 'letto' as const, fine: `2026-0${i + 1}-10` },
  }));
  await apriLibreria(anno, sito, letti, { promemoria: true, invitoAnno: true });
  const invito = anno.getByRole('region', { name: 'Il tuo 2026 in libri' });
  await expect(promemoria(anno)).toBeVisible();
  await expect(invito).toHaveCount(0);
  await pulsante(promemoria(anno), 'No, grazie').click();
  await expect(invito).toBeVisible();
  await expect(promemoria(anno)).toHaveCount(0);
  await anno.context().close();

  for (const agente of ['iphone', 'firefoxMac'] as const) {
    const pagina = await apri(browser, agente);
    await apriLibreria(pagina, sito, TRE, { promemoria: true });
    await expect(pagina.getByText('Il faro di carta').first()).toBeVisible();
    await expect(promemoria(pagina)).toHaveCount(0);
    await pagina.context().close();
  }
});

test.describe('dopo l’invito', () => {
  const titolo = (pagina: Page) => pagina.getByRole('heading', { level: 1 });
  async function entra(browser: Browser, sito: Sito, agente: Agente) {
    const finto = new GitHubFinto();
    const token = finto.invita({ login: 'circolo-bot' }, 'a');
    const pagina = await apri(browser, agente);
    const rete = await collegaRete(pagina.context(), finto);
    await pagina.addInitScript(() => {
      const finestra = window as unknown as { copiato: string };
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (testo: string) => {
            finestra.copiato = testo;
          },
        },
      });
    });
    const codice = scriviInvito({ token, id: 'marco', nome: 'Marco', gestore: 'Anna' });
    await pagina.goto(`${sito.url}#/invito/${codice}`);
    return { pagina, rete, entra: () => pulsante(pagina, 'Entra').click() };
  }

  test('sul computer si propone, e la proposta può arrivare anche dopo', async ({
    browser,
    sito,
  }) => {
    const { pagina, entra: vaiDentro } = await entra(browser, sito, 'computer');
    await vaiDentro();
    await expect(titolo(pagina)).toHaveText('Fatto, eccoti dentro');
    await expect(pagina.getByText('Installa questa pagina come app')).toBeVisible();
    await expect(pagina.getByRole('link', { name: 'Continua senza installare' })).toBeVisible();
    await proponi(pagina);
    expect(await pagina.locator('main').innerText()).not.toMatch(TECNICHE);
    await pulsante(pagina, 'Installa').click();
    await expect(stato(pagina)).toContainText('tra le tue app');
    await pagina.getByRole('link', { name: 'Vai alla tua libreria' }).click();
    await expect(pagina.getByText('Non c’è ancora nessun libro.')).toBeVisible();
    await pagina.context().close();
  });

  test('rifiutando si continua lo stesso', async ({ browser, sito }) => {
    const { pagina, entra: vaiDentro } = await entra(browser, sito, 'computer');
    await proponi(pagina, 'dismissed');
    await vaiDentro();
    await pulsante(pagina, 'Installa').click();
    await expect(stato(pagina)).toContainText('resta tutto com’è');
    await pagina.getByRole('link', { name: 'Continua senza installare' }).click();
    await expect(pagina.getByText('Non c’è ancora nessun libro.')).toBeVisible();
    await pagina.context().close();
  });

  test('Firefox su Mac: non si può, quindi si va dritti alla libreria', async ({
    browser,
    sito,
  }) => {
    const { pagina, entra: vaiDentro } = await entra(browser, sito, 'firefoxMac');
    await vaiDentro();
    await expect(pagina.getByText('Non c’è ancora nessun libro.')).toBeVisible();
    await pagina.context().close();
  });

  test('Safari sul Mac: si copia di nuovo l’invito, e ciò che non è partito si dice', async ({
    browser,
    sito,
  }) => {
    test.setTimeout(60_000);
    const { pagina, rete, entra: vaiDentro } = await entra(browser, sito, 'mac');
    await vaiDentro();
    await expect(pagina.getByText('Aggiungi al Dock', { exact: true })).toBeVisible();
    await expect(
      pagina.getByText('Per ritrovarli ti servirà di nuovo il tuo invito'),
    ).toBeVisible();
    expect(await pagina.locator('main').innerText()).not.toMatch(TECNICHE);
    await pulsante(pagina, 'Copia il mio invito').click();
    const link = await pagina.evaluate(() => (window as unknown as { copiato: string }).copiato);
    expect(link).toContain(`${sito.url}#/invito/`);
    await pagina.getByRole('link', { name: 'Continua senza installare' }).click();
    await expect(indicatore(pagina)).toHaveText('Aggiornato');
    await vai(pagina, '#/impostazioni');
    await expect(sezione(pagina)).toBeVisible();
    await expect(sezione(pagina).locator('.errore')).toHaveCount(0);

    rete.attiva = false;
    await vai(pagina, '#/aggiungi');
    await pulsante(pagina, 'Scrivi i dati a mano').click();
    await pagina
      .getByRole('textbox', { name: /^Titolo( obbligatorio)?$/ })
      .fill('Scritto in treno');
    await pulsante(pagina, 'Salva in libreria').click();
    await expect(pagina.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
    await vai(pagina, '#/impostazioni');
    await expect(sezione(pagina).locator('.errore')).toContainText('partit');
    rete.attiva = true;
    await pulsante(sezione(pagina), 'Inviale ora')
      .click({ timeout: 2_000 })
      .catch(() => {});
    await expect(sezione(pagina).locator('.errore')).toHaveCount(0, { timeout: 15_000 });

    // L'app nel Dock non vede nulla di tutto questo, e chiede l'invito.
    const app = await apri(browser, 'mac');
    await comeInstallata(app);
    await app.goto(sito.url);
    await expect(titolo(app)).toHaveText('Incolla il tuo invito');
    await app.context().close();
    await pagina.context().close();
  });
});

test('Safari sul Mac senza invito: i libri sono solo qui, e prima se ne salva una copia', async ({
  browser,
  sito,
}) => {
  const pagina = await apri(browser, 'mac');
  await apriLibreria(pagina, sito, TRE, { rotta: '#/impostazioni', collegato: false, amici: {} });
  await expect(sezione(pagina).locator('.errore')).toContainText('non sono da nessun’altra parte');
  const scaricato = pagina.waitForEvent('download');
  await pulsante(sezione(pagina), 'Salva una copia (.zip)').click();
  expect((await scaricato).suggestedFilename()).toMatch(/\.zip$/);
  await pagina.context().close();
});

test('aprendo Impostazioni i pulsanti più in basso non si spostano sotto il dito', async ({
  browser,
  sito,
}) => {
  const pagina = await apri(browser, 'iphone');
  await apriLibreria(pagina, sito, TRE);
  await expect(pagina.getByText('Il faro di carta').first()).toBeVisible();
  // Modifiche non inviate: c'è anche l'avviso.
  await pagina.evaluate(async () => {
    await new Promise<void>((fatto) => {
      const apertura = indexedDB.open('goodlibrary');
      apertura.onsuccess = () => {
        const t = apertura.result.transaction('libri', 'readwrite');
        const libri = t.objectStore('libri');
        const tutti = libri.getAll();
        tutti.onsuccess = () => {
          for (const voce of tutti.result) libri.put({ ...voce, modificato: true });
        };
        t.oncomplete = () => fatto();
      };
    });
  });
  await pagina.reload();
  await expect(indicatore(pagina)).toContainText('3 modifiche da inviare', { timeout: 20_000 });
  const posti = await pagina.evaluate(
    () =>
      new Promise<number[]>((fatto) => {
        const visti = new Set<number>();
        const inizio = performance.now();
        location.hash = '#/impostazioni';
        const guarda = () => {
          const pulsante = [...document.querySelectorAll('button')].find(
            (uno) => uno.textContent === 'Cancella la mia libreria',
          );
          if (pulsante) visti.add(Math.round(pulsante.getBoundingClientRect().top + scrollY));
          if (performance.now() - inizio < 1000) requestAnimationFrame(guarda);
          else fatto([...visti]);
        };
        requestAnimationFrame(guarda);
      }),
  );
  await expect(sezione(pagina)).toContainText('non sono ancora partite da qui');
  expect(posti).toHaveLength(1);
  await pagina.context().close();
});
