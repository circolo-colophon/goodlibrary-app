import type { Locator, Page } from '@playwright/test';
import type { TipoFoto } from '../src/estrazione/tipi';
import { GitHubFinto } from '../src/sync/githubFinto';
import type { CampoScheda } from '../src/ui/aggiungi/scheda';
import { foto, motoreFinto, PAGINE } from './libroInventato';
import { copertinaLocale, fotoStorta, guarda } from './libroStorto';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

// Il motore è finto e arriva con `route`: in WebKit un service worker attivo lo scavalcherebbe.
// Con il motore vero e senza rete c'è il test in ocr.spec.ts.
test.use({ serviceWorkers: 'block' });

const NOMI: Record<TipoFoto, string> = {
  copertina: 'Copertina',
  frontespizio: 'Frontespizio',
  colophon: 'Colophon',
  finito: 'Finito di stampare',
};
const riquadro = (pagina: Page, tipo: TipoFoto) =>
  pagina.getByRole('region', { name: NOMI[tipo], exact: true });
const lette = (pagina: Page) => pagina.getByText(/^Letta in \d+,\d s/);
const campo = (pagina: Page, nome: CampoScheda) => pagina.locator(`.campo[data-campo="${nome}"]`);
/** Il campo con quelli che vengono dalle stesse righe, e il loro ritaglio. */
const riga = (pagina: Page, nome: CampoScheda) => pagina.locator(`.riga[data-campi~="${nome}"]`);
/** La casella in cui si scrive; il ritaglio accanto porta lo stesso nome. */
const casella = (pagina: Page, nome: RegExp | string) =>
  pagina.getByRole('textbox', { name: nome });

const apri = (pagina: Page, sito: Sito) => pagina.goto(`${sito.url}#/aggiungi`);

async function scatta(pagina: Page, tipo: TipoFoto, opzioni: Parameters<typeof foto>[2] = {}) {
  const immagine = await foto(pagina, tipo, opzioni);
  const suo = riquadro(pagina, tipo);
  await expect(suo).toBeVisible();
  const rifai = suo.getByRole('button', { name: /^Rifai: / });
  const passa = suo.getByRole('button', { name: /^Passa a questa: / });
  if (await passa.isVisible()) await passa.click();
  const scelta = pagina.waitForEvent('filechooser');
  await ((await rifai.isVisible()) ? rifai : prossima(pagina, tipo)).click();
  await (await scelta).setFiles(immagine);
}

/** Il pulsante unico, quando propone questa pagina. */
const prossima = (pagina: Page, tipo: TipoFoto) =>
  pagina.getByRole('button', {
    name: new RegExp(`^(Scatta|Scegli) la prossima: ${NOMI[tipo]}$`),
  });

/** Tutto ciò che c'è nell'archivio, con il conto delle immagini tabella per tabella. */
const archivio = (pagina: Page) =>
  pagina.evaluate(async () => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((risolvi, rifiuta) => {
        richiesta.onsuccess = () => risolvi(richiesta.result);
        richiesta.onerror = () => rifiuta(richiesta.error);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const tabelle: Record<string, { righe: unknown[]; immagini: number }> = {};
    const immagini = (v: unknown): number => {
      if (v instanceof Uint8Array || v instanceof Blob || v instanceof ArrayBuffer) return 1;
      if (typeof v === 'string') return v.startsWith('data:') ? 1 : 0;
      return v && typeof v === 'object'
        ? Object.values(v).reduce((t: number, x) => t + immagini(x), 0)
        : 0;
    };
    for (const nome of db.objectStoreNames) {
      const righe: unknown[] = await attendi(db.transaction(nome).objectStore(nome).getAll());
      tabelle[nome] = { righe, immagini: immagini(righe) };
    }
    db.close();
    return tabelle;
  });

/** Ogni ritaglio visibile deve contenere per intero le righe attese della sua foto. */
async function controllaRitaglio(pagina: Page, nome: CampoScheda, tipo: TipoFoto, righe: number[]) {
  const zone = riga(pagina, nome).locator('> .ritaglio .zona');
  await expect(zone.first()).toBeVisible();
  await expect
    .poll(() =>
      zone
        .locator('img')
        .evaluateAll((e) => e.map((i) => (i as HTMLImageElement).naturalWidth > 0)),
    )
    .not.toContain(false);
  const viste = await zone.evaluateAll((elenco) =>
    elenco.map((zona) => {
      const [z, i] = [zona, zona.querySelector('img') as Element].map((e) =>
        e.getBoundingClientRect(),
      ) as [DOMRect, DOMRect];
      return {
        sinistra: (z.left - i.left) / i.width,
        destra: (z.right - i.left) / i.width,
        sopra: (z.top - i.top) / i.height,
        sotto: (z.bottom - i.top) / i.height,
        largo: z.width,
      };
    }),
  );
  for (const n of righe) {
    const [, x, y, corpo] = PAGINE[tipo].righe[n] ?? ['', 0, 0, 0];
    const vista = viste.find((v) => v.sopra <= y && v.sotto >= y + corpo && v.sinistra <= x);
    expect(vista, `${nome}: riga ${n} fuori dal ritaglio`).toBeDefined();
    expect(vista?.largo).toBeGreaterThan(60);
  }
}

for (const larghezza of [375, 1280]) {
  test(`un tocco vale anche se intanto finisce una lettura, larghezza ${larghezza}`, async ({
    page,
    sito,
  }) => {
    await page.setViewportSize({ width: larghezza, height: 800 });
    await motoreFinto(page, { ms: 2_000 });
    await apri(page, sito);
    /** Dove sta il pulsante, e quanto è lunga la pagina. */
    const posto = async (pulsante: Locator) => [
      await pulsante.boundingBox(),
      await page.evaluate(() => document.documentElement.scrollHeight),
    ];
    const lettura = (tipo: TipoFoto) => riquadro(page, tipo).getByText(/^Lettura in corso/);
    await scatta(page, 'copertina');
    await expect(lettura('copertina')).toBeVisible();
    await expect(page.locator('.copertina-pronta:not([width="0"])')).toBeVisible();
    const pulsante = prossima(page, 'frontespizio');
    await pulsante.hover();
    await page.mouse.down();
    const prima = await posto(pulsante);
    await page.waitForTimeout(2_500);
    // Il motore ha finito, ma finché il dito è giù non si vede.
    await expect(lettura('copertina')).toBeVisible();
    expect(await posto(pulsante)).toEqual(prima);
    const scelta = page.waitForEvent('filechooser');
    await page.mouse.up();
    await (await scelta).setFiles(await foto(page, 'frontespizio'));
    await expect(lette(page)).toHaveCount(1);
    // Chi preme e poi sposta il dito non ha toccato nulla, e la pagina non resta ferma.
    await expect(lettura('frontespizio')).toBeVisible();
    await prossima(page, 'colophon').hover();
    await page.mouse.down();
    await page.mouse.move(5, 5);
    await page.mouse.up();
    await expect(lette(page)).toHaveCount(2);
  });
}

test('un tocco dato al riquadro sbagliato torna al pulsante che c’è sotto', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  await apri(page, sito);
  const pulsante = prossima(page, 'copertina');
  await expect(pulsante).toBeVisible();
  // Come fa Safari appena la pagina è scorsa: gli eventi vanno a chi contiene il pulsante.
  const tocca = (fine: 'dentro' | 'fuori') =>
    pulsante.evaluate((nodo, dove) => {
      const { x, y, width, height } = nodo.getBoundingClientRect();
      const manda = (tipo: string, clientX: number, clientY: number) =>
        nodo.closest('.comandi')?.dispatchEvent(
          new (tipo === 'click' ? MouseEvent : PointerEvent)(tipo, {
            bubbles: true,
            detail: 1,
            clientX,
            clientY,
          }),
        );
      let tocchi = 0;
      const conta = () => tocchi++;
      nodo.addEventListener('click', conta);
      const [cx, cy] = [x + width / 2, y + height / 2];
      manda('pointerdown', cx, cy);
      manda('pointerup', cx, dove === 'dentro' ? cy : 1);
      manda('click', cx, dove === 'dentro' ? cy : 1);
      nodo.removeEventListener('click', conta);
      return tocchi;
    }, fine);
  expect(await tocca('dentro')).toBe(1);
  expect(await tocca('fuori')).toBe(0);
});

test('l’anteprima della copertina ha il suo posto prima di essere disegnata', async ({
  page,
  sito,
}) => {
  await motoreFinto(page);
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const tela = document.querySelector('.copertina-pronta');
      if (tela) document.body.dataset.alta ??= String(tela.getBoundingClientRect().height);
    }).observe(document, { childList: true, subtree: true });
  });
  await apri(page, sito);
  await scatta(page, 'copertina');
  const tela = page.locator('.copertina-pronta:not([width="0"])');
  await expect(tela).toBeVisible();
  const alta = await tela.evaluate((nodo) => nodo.getBoundingClientRect().height);
  expect(Number(await page.locator('body').getAttribute('data-alta'))).toBeCloseTo(alta, 0);
});

for (const larghezza of [375, 1280]) {
  test(`dalle foto alla libreria, larghezza ${larghezza}`, async ({ page, context, sito }) => {
    const errori: string[] = [];
    page.on('pageerror', (e) => errori.push(e.message));
    page.on('console', (m) => {
      // Il service worker lo blocca questo file di test, apposta.
      const atteso = m.text().startsWith('Service worker non registrato');
      if (m.type() === 'error' && !atteso) errori.push(m.text());
    });
    await page.setViewportSize({ width: larghezza, height: 800 });
    const finto = new GitHubFinto();
    await collegaRete(context, finto);
    await motoreFinto(page, { ms: 150 });
    await entra(page, sito, finto.invita({ login: 'Anna' }));
    await apri(page, sito);

    // In ordine sparso, e il colophon di traverso.
    await scatta(page, 'colophon', { gradi: 90 });
    await scatta(page, 'copertina');
    await scatta(page, 'frontespizio');
    await expect(lette(page)).toHaveCount(3);
    await page.getByRole('button', { name: 'Continua' }).click();
    // I secondi di ogni foto si vedono anche qui.
    await expect(lette(page)).toHaveCount(3);

    await expect(casella(page, /^Titolo( obbligatorio)?$/)).toHaveValue(
      'Quello che resta della neve',
    );
    await expect(casella(page, /^Autori/)).toHaveValue('Nives Cadorin');
    await expect(casella(page, 'Editore')).toHaveValue('Ponte alle Grazie');
    await expect(casella(page, 'Anno di questa edizione')).toHaveValue('2018');
    await expect(casella(page, 'Anno della prima edizione')).toHaveValue('2018');
    await expect(casella(page, 'Anno di stampa')).toHaveValue('2025');

    // Una correzione: l'ordinale sbagliato è solo un suggerimento.
    await page.getByRole('button', { name: 'Modifica gli altri dettagli' }).click();
    await expect(campo(page, 'ristampa')).toContainText('Vuoto, 1 suggerimento');
    await casella(page, 'Numero di ristampa').click();
    await page.getByRole('button', { name: 'Usa «13» per Numero di ristampa' }).click();
    await expect(campo(page, 'ristampa')).toContainText('Inserito da te');

    // Dove metterlo non si chiede qui, ma a libro già salvato.
    await expect(page.getByRole('group', { name: 'Dove lo metto?' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Salva in libreria' }).click();
    await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
    expect((await archivio(page)).letture?.righe).toEqual([]);
    await page.getByRole('button', { name: 'Letto', exact: true }).click();
    await page.getByRole('radio', { name: '4,5 su 5' }).check();
    await expect
      .poll(async () => (await archivio(page)).letture?.righe)
      .toMatchObject([{ dati: { stato: 'letto', voto: 4.5, utente: 'anna' } }]);
    await expect(page.locator('.tempi')).toBeHidden();
    await page.getByText('Tempi di lettura').click();
    await expect(page.locator('.tempi')).toBeVisible();
    await expect(page.locator('.tempi')).toContainText(/di cui per le foto\d+ s/);
    await expect(page.locator('.tempi')).toContainText(/di cui per il controllo\d+ s/);
    await expect(page.locator('.tempi')).toContainText(/Lettura del colophon\d+,\d s/);
    await expect(page.locator('.tempi')).toContainText(/Campi corretti a mano1$/);

    const { libri, copertine, bozze, meta } = await archivio(page);
    expect(libri?.righe).toMatchObject([
      {
        dati: {
          titolo: 'Quello che resta della neve',
          traduttori: ['Livia Pasini'],
          ristampa: 13,
          isbn: '978-88-99999-01-8',
          copertina: true,
          creatoDa: 'anna',
        },
      },
    ]);
    // Delle pagine interne non resta nulla: né le foto né i ritagli.
    expect(copertine?.immagini).toBe(1);
    expect(bozze?.righe).toEqual([]);
    expect(meta?.immagini).toBe(0);
    await expect(indicatore(page)).toHaveText('Aggiornato', { timeout: 15_000 });
    expect(errori).toEqual([]);
  });

  test(`ogni valore ha accanto la sua prova, larghezza ${larghezza}`, async ({ page, sito }) => {
    await page.setViewportSize({ width: larghezza, height: 800 });
    await motoreFinto(page);
    await apri(page, sito);
    await scatta(page, 'frontespizio');
    await scatta(page, 'colophon', { gradi: 90 });
    await expect(lette(page)).toHaveCount(2);
    await page.getByRole('button', { name: 'Continua' }).click();

    await controllaRitaglio(page, 'titolo', 'frontespizio', [1, 2, 3]);
    await controllaRitaglio(page, 'autori', 'frontespizio', [0]);
    await controllaRitaglio(page, 'annoEdizione', 'colophon', [3, 4]);
    // La stessa riga dà tre valori: si mostra una volta, anche se la collana è un dettaglio.
    await expect(riga(page, 'annoEdizione')).toHaveAttribute(
      'data-campi',
      'annoEdizione annoPrimaEdizione collana',
    );
    await expect(riga(page, 'annoEdizione').locator('.zona')).toHaveCount(1);
    await expect(casella(page, 'Collana')).toHaveValue('Scrittori');
    const nomi = await page
      .locator('.scheda-libro .riga')
      .getByRole('button', { name: /^Ingrandisci/ })
      .evaluateAll((e) => e.map((b) => b.getAttribute('aria-label')?.split('Vi si legge')[1]));
    expect(new Set(nomi).size).toBe(nomi.length);
    // "Altri dettagli" è chiuso, ma i valori e i ritagli si vedono.
    await expect(casella(page, 'ISBN')).toHaveCount(0);
    await expect(campo(page, 'isbn')).toContainText('978-88-99999-01-8');
    await controllaRitaglio(page, 'isbn', 'colophon', [6]);
    await controllaRitaglio(page, 'traduttori', 'colophon', [1]);
    await expect(page.locator('.vuoti')).toContainText('Curatori');

    // Anche le alternative hanno il proprio ritaglio.
    await casella(page, /^Autori/).click();
    await expect(page.getByRole('button', { name: 'Usa «Quello Che» per Autori' })).toBeVisible();
    await expect(riga(page, 'autori').locator('.zona')).toHaveCount(2);

    const campi = page.locator('.campo:not([data-stato="vuoto"])');
    expect(await campi.count()).toBeGreaterThan(8);
    for (const c of await campi.all()) {
      const sua = riga(page, (await c.getAttribute('data-campo')) as CampoScheda);
      await expect(
        sua.locator('> .ritaglio').and(page.getByRole('button', { name: /^Ingrandisci/ })),
      ).toBeVisible();
      await expect(c.locator('.stato-campo')).toHaveText(/^(Letto|Da controllare)$/);
    }
    const testo = await page.locator('main').innerText();
    expect(testo).not.toMatch(/sicur|verificat|corrett[oi]\b|✓|✔|✅/i);

    await riga(page, 'titolo')
      .getByRole('button', { name: /^Ingrandisci/ })
      .click();
    const finestra = page.getByRole('dialog');
    await expect(finestra).toContainText('Titolo, dalla foto del frontespizio');
    await page.keyboard.press('Escape');
    await expect(finestra).toHaveCount(0);

    // Scegliendo un'altra possibilità il campo resta dov'è, ma con la prova giusta accanto.
    await page.getByRole('button', { name: 'Usa «Quello Che» per Autori' }).click();
    await page.getByRole('button', { name: 'Chiudi i suggerimenti' }).click();
    await expect(
      campo(page, 'autori').getByRole('button', { name: /Vi si legge: QUELLO CHE$/ }),
    ).toBeVisible();
    // Svuotandolo per riscriverlo, il ritaglio della riga non sparisce.
    await casella(page, /^Titolo( obbligatorio)?$/).fill('');
    await expect(casella(page, /^Titolo( obbligatorio)?$/)).toBeFocused();
    await controllaRitaglio(page, 'titolo', 'frontespizio', [1, 2, 3]);
  });
}

test('un solo pulsante, sempre a portata di dito, propone la pagina successiva', async ({
  page,
  sito,
}) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await motoreFinto(page);
  await apri(page, sito);
  const scattaCon = async (tipo: TipoFoto) => {
    await expect(prossima(page, tipo)).toBeInViewport({ ratio: 1 });
    const immagine = await foto(page, tipo);
    const scelta = page.waitForEvent('filechooser');
    await prossima(page, tipo).click();
    await (await scelta).setFiles(immagine);
    await expect(riquadro(page, tipo)).toContainText('Letta in');
    await page.evaluate(() => window.scrollTo(0, 0));
  };
  await scattaCon('copertina');
  await scattaCon('frontespizio');
  // Si può cambiare ordine, e poi si torna a ciò che manca.
  await page.getByRole('button', { name: 'Passa a questa: Finito di stampare' }).click();
  await scattaCon('finito');
  await expect(prossima(page, 'colophon')).toBeInViewport({ ratio: 1 });

  // La foto è della pagina chiesta al tocco, anche se intanto il pulsante è passato oltre.
  const immagine = await foto(page, 'colophon');
  const scelta = page.waitForEvent('filechooser');
  await prossima(page, 'colophon').click();
  const aperta = await scelta;
  await page.getByRole('button', { name: 'Togli: Copertina' }).click();
  await expect(prossima(page, 'copertina')).toBeVisible();
  await aperta.setFiles(immagine);
  await expect(riquadro(page, 'colophon')).toContainText('Letta in');
  await expect(riquadro(page, 'copertina')).not.toContainText('Letta in');

  await scattaCon('copertina');
  await expect(page.getByRole('button', { name: /la prossima/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continua' })).toBeInViewport({ ratio: 1 });
});

test('chiudendo l’app a metà si riprende da dove si era', async ({ page, context, sito }) => {
  await motoreFinto(page);
  await apri(page, sito);
  await scatta(page, 'frontespizio');
  await expect(lette(page)).toHaveCount(1);
  // La seconda foto è ancora in lettura quando l'app si chiude.
  await page.evaluate(() => {
    window.ocrFinto.ms = 60_000;
  });
  await scatta(page, 'colophon');
  await expect(page.getByText('Lettura in corso')).toBeVisible();
  await page.getByRole('button', { name: 'Continua' }).click();
  await casella(page, /^Titolo( obbligatorio)?$/).fill('Un altro titolo');
  await expect
    .poll(async () => JSON.stringify((await archivio(page)).bozze?.righe))
    .toContain('Un altro titolo');
  await page.close();

  const riaperta = await context.newPage();
  await motoreFinto(riaperta);
  await apri(riaperta, sito);
  await expect(riaperta.getByText('Riprendi da dove eri rimasto.')).toBeVisible();
  await expect(casella(riaperta, /^Titolo( obbligatorio)?$/)).toHaveValue('Un altro titolo');
  await expect(campo(riaperta, 'titolo')).toContainText('Inserito da te');
  await expect(casella(riaperta, /^Autori/)).toHaveValue('Nives Cadorin');
  await expect(lette(riaperta)).toHaveCount(2);
  await controllaRitaglio(riaperta, 'annoStampa', 'colophon', [5]);

  await riaperta.getByRole('button', { name: 'Ricomincia da capo' }).click();
  await riaperta.getByRole('button', { name: 'Sì, ricomincia' }).click();
  await expect(riquadro(riaperta, 'colophon')).toBeVisible();
  await expect.poll(async () => (await archivio(riaperta)).bozze?.righe).toEqual([]);
});

test('mentre legge si può aspettare, annullare o rifare', async ({ page, sito }) => {
  await motoreFinto(page, { ms: 60_000 });
  await apri(page, sito);
  await scatta(page, 'frontespizio');
  await expect(riquadro(page, 'frontespizio')).toContainText('Lettura in corso');
  await page.getByRole('button', { name: 'Continua' }).click();
  const salva = page.getByRole('button', { name: 'Salva in libreria' });
  await expect(salva).toBeDisabled();
  await page.getByRole('button', { name: 'Non aspettare la lettura' }).click();
  await expect(salva).toBeEnabled();
  await expect(page.getByText('Lettura annullata')).toBeVisible();
});

test('se l’OCR non funziona la scheda è vuota, con le foto accanto', async ({ page, sito }) => {
  await motoreFinto(page, { rotto: true });
  await apri(page, sito);
  await scatta(page, 'frontespizio');
  await expect(page.getByText(/^Lettura non riuscita/)).toBeVisible();
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(casella(page, /^Titolo( obbligatorio)?$/)).toHaveValue('');
  await page.getByRole('button', { name: 'Ingrandisci la foto del frontespizio' }).click();
  await expect(page.getByRole('dialog').getByAltText('Foto intera del frontespizio')).toBeVisible();
  await page.getByRole('button', { name: 'Chiudi', exact: true }).click();

  await page.evaluate(() => {
    window.ocrFinto.rotto = false;
  });
  await page.getByRole('button', { name: 'Leggi di nuovo: Frontespizio' }).click();
  await expect(casella(page, /^Titolo( obbligatorio)?$/)).toHaveValue(
    'Quello che resta della neve',
  );
});

test('a mano, senza foto: solo il titolo è obbligatorio, e i doppioni si segnalano', async ({
  page,
  sito,
}) => {
  await apri(page, sito);
  const salva = page.getByRole('button', { name: 'Salva in libreria' });
  await page.getByRole('button', { name: 'Scrivi i dati a mano' }).click();
  await salva.click();
  await expect(casella(page, /^Titolo( obbligatorio)?$/)).toBeFocused();
  await expect(casella(page, /^Titolo( obbligatorio)?$/)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Il titolo è obbligatorio.')).toBeVisible();
  await casella(page, /^Titolo( obbligatorio)?$/).fill('Il faro di carta');
  await casella(page, /^Autori/).fill('Anna Verdi');
  await casella(page, 'Anno di stampa').fill('98');
  await salva.click();
  await expect(casella(page, 'Anno di stampa')).toBeFocused();
  await casella(page, 'Anno di stampa').fill('1998');
  await salva.click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();

  await page.getByRole('button', { name: 'Dalla galleria o a mano' }).click();
  await page.getByRole('button', { name: 'Scrivi i dati a mano' }).click();
  await casella(page, /^Titolo( obbligatorio)?$/).fill('IL FARO DI CARTA!');
  await casella(page, /^Autori/).fill('Elio Bruni, ver');
  await page.getByRole('button', { name: 'Elio Bruni, Anna Verdi' }).click();
  await expect(casella(page, /^Autori/)).toHaveValue('Elio Bruni, Anna Verdi');
  // Ora il titolo è lo stesso e un autore pure: lo si dice, senza impedire nulla.
  const avviso = page.getByRole('region', { name: 'Sembra che tu ce l’abbia già' });
  await expect(avviso).toContainText('Il faro di carta');
  await avviso.getByRole('button', { name: 'No, è un altro libro' }).click();
  await expect(avviso).toHaveCount(0);
  await casella(page, /^Autori/).fill('Anna Verdi');
  await expect(avviso).toHaveCount(0);
  await casella(page, /^Autori/).fill('Elio Bruni, Anna Verdi');
  await salva.click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
  expect((await archivio(page)).libri?.righe).toHaveLength(2);

  // La libreria elenca ciò che si è salvato, anche dopo aver ricaricato la pagina.
  await page.getByRole('link', { name: 'Vai alla libreria' }).click();
  const elencati = page.getByRole('main').getByRole('listitem');
  await page.getByLabel('Ordina per').selectOption('Titolo');
  await expect(elencati).toHaveText([/Il faro di carta\s*Anna Verdi/, /IL FARO DI CARTA!/]);
  await page.reload();
  await expect(elencati).toHaveCount(2);
});

test('il testo incollato vale come la foto, e mostra la riga usata', async ({ page, sito }) => {
  await apri(page, sito);
  await page.getByText('Incolla il testo del colophon').click();
  await page
    .getByRole('textbox', { name: /^Copia il testo/ })
    .fill(PAGINE.colophon.righe.map(([testo]) => testo).join('\n'));
  await expect(riquadro(page, 'colophon')).toContainText('Vale il testo incollato');
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(casella(page, 'Anno di questa edizione')).toHaveValue('2018');
  await expect(riga(page, 'annoEdizione').locator('blockquote')).toHaveText(
    /Prima edizione nella collana Scrittori\s*febbraio 2018/,
  );
  await expect(riga(page, 'traduttori').locator('blockquote')).toBeVisible();

  // Una riga si può assegnare a un campo con un tocco.
  await casella(page, 'Editore').click();
  await page.getByRole('button', { name: 'Prendi dal testo' }).click();
  await page.getByRole('button', { name: 'febbraio 2018', exact: true }).click();
  await expect(casella(page, 'Editore')).toHaveValue('febbraio 2018');
});

test('foto trascinate, incollate, girate, ritagliate e sfocate', async ({ page, sito }) => {
  await motoreFinto(page);
  await apri(page, sito);
  const portata = async (tipo: TipoFoto, evento: 'drop' | 'paste') => {
    // `evaluate` non aspetta che la pagina sia disegnata.
    await expect(riquadro(page, tipo)).toBeVisible();
    const { buffer } = await foto(page, tipo);
    await page.evaluate(
      ({ base64, evento, nome }) => {
        const byte = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const dati = new DataTransfer();
        dati.items.add(new File([byte], 'foto.jpg', { type: 'image/jpeg' }));
        const opzioni = { bubbles: true, cancelable: true };
        if (evento === 'drop') {
          const dove = document.querySelector(`section[aria-label="${nome}"]`);
          dove?.dispatchEvent(new DragEvent('drop', { ...opzioni, dataTransfer: dati }));
        } else {
          document.dispatchEvent(new ClipboardEvent('paste', { ...opzioni, clipboardData: dati }));
        }
      },
      { base64: buffer.toString('base64'), evento, nome: NOMI[tipo] },
    );
  };
  await portata('frontespizio', 'drop');
  await expect(riquadro(page, 'frontespizio')).toContainText('Letta in');
  await portata('copertina', 'paste'); // il primo riquadro libero
  await expect(riquadro(page, 'copertina')).toContainText('Letta in');

  // Girata a mano: si rilegge solo in quel verso, e il motore finto lì non trova nulla.
  await page.getByRole('button', { name: 'Ruota: Frontespizio' }).click();
  await expect(riquadro(page, 'frontespizio')).toContainText('nessun testo');

  const primaDelRitaglio = await page.evaluate(() => window.ocrFinto.letture);
  await page.getByRole('button', { name: 'Ritaglia: Copertina' }).click();
  const angolo = page.getByRole('button', { name: 'Angolo in alto a sinistra' });
  const da = await angolo.boundingBox();
  if (!da) throw new Error('angolo');
  await page.mouse.move(da.x + da.width / 2, da.y + da.height / 2);
  await page.mouse.down();
  await page.mouse.move(da.x + da.width / 2 + 40, da.y + da.height / 2 + 60, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('checkbox', { name: 'Colori originali' }).check();
  const forma = (nodo: Locator) =>
    nodo.evaluate((tela) => (tela as HTMLCanvasElement).width / (tela as HTMLCanvasElement).height);
  const risultato = page.getByRole('dialog').getByRole('img', { name: /come sarà salvata/ });
  const scelta = await forma(risultato);
  await page.getByRole('button', { name: 'Usa questa copertina' }).click();
  const anteprima = riquadro(page, 'copertina').getByRole('img', { name: /come sarà salvata/ });
  await expect.poll(() => forma(anteprima)).toBeCloseTo(scelta, 1);
  expect(await page.evaluate(() => window.ocrFinto.letture)).toBe(primaDelRitaglio);

  await scatta(page, 'colophon', { buia: true });
  await expect(riquadro(page, 'colophon')).toContainText('troppo scura');
  // Il riquadro può essere fuori dallo schermo: lo dice anche la barra con il pulsante.
  await expect(page.getByText(/^Foto da rivedere: .*Colophon$/)).toBeInViewport();
  await scatta(page, 'colophon');
  await expect(riquadro(page, 'colophon')).not.toContainText('troppo scura');
  await expect(page.getByText(/^Foto da rivedere: .*Colophon/)).toHaveCount(0);
});

test('si usa con la sola tastiera e con il testo al 200%', async ({ page, sito, browserName }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await motoreFinto(page);
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = '200%';
    });
  });
  await apri(page, sito);
  const larga = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  // In Safari Tab salta i pulsanti, se non lo si chiede nelle preferenze: serve Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const raggiungi = async (nome: RegExp) => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press(tab);
      const attuale = await page.evaluate(() => {
        const e = document.activeElement as HTMLInputElement | null;
        return e?.getAttribute('aria-label') ?? e?.labels?.[0]?.textContent ?? e?.textContent ?? '';
      });
      if (nome.test(attuale)) return;
    }
    throw new Error(`Con la tastiera non si arriva a ${nome}`);
  };

  const immagine = await foto(page, 'frontespizio');
  const scelta = page.waitForEvent('filechooser');
  await raggiungi(/^Passa a questa: Frontespizio/);
  await page.keyboard.press('Enter');
  await expect(prossima(page, 'frontespizio')).toBeFocused();
  await page.keyboard.press('Enter');
  await (await scelta).setFiles(immagine);
  await expect(lette(page)).toHaveCount(1);
  expect(await larga()).toBeLessThanOrEqual(0);

  await raggiungi(/^Ritaglia: Frontespizio/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await larga()).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');

  await raggiungi(/^Continua/);
  await page.keyboard.press('Enter');
  await raggiungi(/^Titolo/);
  await page.keyboard.type('Ecco ');
  await raggiungi(/^Modifica gli altri dettagli/);
  await page.keyboard.press('Enter');
  await expect(casella(page, /^Curatori/)).toBeVisible();
  expect(await larga()).toBeLessThanOrEqual(0);

  // Ogni comando visibile ha un nome per lo screen reader.
  const senzaNome = await page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLInputElement>(
        'main button, main input, main textarea, main select, main a',
      ),
    ]
      .filter((e) => !e.hidden)
      .filter((e) => !(e.getAttribute('aria-label') || e.labels?.length || e.textContent?.trim()))
      .map((e) => e.outerHTML),
  );
  expect(senzaNome).toEqual([]);

  await raggiungi(/^Salva in libreria/);
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: /^«Ecco Quello che resta della neve»/ }),
  ).toBeVisible();
});

test('Impostazioni riassume ed esporta gli errori di lettura', async ({ page, sito }) => {
  await motoreFinto(page);
  await apri(page, sito);
  await scatta(page, 'frontespizio');
  await expect(lette(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Continua' }).click();
  await casella(page, 'Editore').fill('Edizioni Inventate');
  await page.getByRole('button', { name: 'Salva in libreria' }).click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();
  await page.goto(`${sito.url}#/impostazioni`);
  await page.getByText('Informazioni tecniche').click();
  await expect(page.getByRole('region', { name: 'Errori di lettura' })).toContainText(
    /Libri aggiunti dalle foto\s*1/,
  );
  const attesa = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Esporta errori di lettura' }).click();
  const file = await attesa;
  expect(file.suggestedFilename()).toMatch(/^errori-lettura-\d{4}-\d\d-\d\d\.json$/);
  const parti: Buffer[] = [];
  for await (const parte of await file.createReadStream()) parti.push(parte as Buffer);
  expect(JSON.parse(Buffer.concat(parti).toString())).toMatchObject([
    {
      titolo: 'Quello che resta della neve',
      correzioni: [
        {
          campo: 'editore',
          proposto: 'Ponte alle Grazie',
          confermato: 'Edizioni Inventate',
          righe: ['Ponte alle Grazie'],
        },
      ],
    },
  ]);
});

test('di un libro nuovo si salva la copertina raddrizzata, non la foto intera', async ({
  page,
  context,
  sito,
}) => {
  const finto = new GitHubFinto();
  await collegaRete(context, finto);
  await motoreFinto(page);
  await entra(page, sito, finto.invita({ login: 'Anna' }));
  await apri(page, sito);
  const storta = await fotoStorta(page);
  const intera = await guarda(page, storta);
  expect(intera).toMatchObject({ dritta: false, exif: true });
  const scelta = page.waitForEvent('filechooser');
  await prossima(page, 'copertina').click();
  const file = { name: 'foto.jpg', mimeType: 'image/jpeg', buffer: storta };
  await (await scelta).setFiles(file);
  await expect(riquadro(page, 'copertina')).toContainText('Letta in');
  await page.getByRole('button', { name: 'Continua' }).click();
  await casella(page, /^Titolo( obbligatorio)?$/).fill('Il libro storto');
  await page.getByRole('button', { name: 'Salva in libreria' }).click();
  await expect(page.getByRole('heading', { name: /è in libreria$/ })).toBeVisible();

  // Su GitHub.
  const percorso = () =>
    Object.keys(finto.file).find((nome) => nome.startsWith('copertine/')) ?? '';
  await expect.poll(percorso, { timeout: 15_000 }).toContain('storto');
  const remota = finto.byte(percorso()) ?? new Uint8Array();
  const vista = await guarda(page, remota);
  expect(vista).toMatchObject({ dritta: true, exif: false, altezza: 600 });
  const libro = Object.entries(finto.file).find(([nome]) => nome.startsWith('libri/'))?.[1] ?? '';
  expect(JSON.parse(libro)).toMatchObject({ copertinaDritta: true, copertinaDa: 'anna' });

  // Su questo dispositivo, e nell'immagine che la Libreria mostra davvero.
  const id = percorso().replace(/^copertine\/|\.jpg$/g, '');
  const locale = (await copertinaLocale(page, id)) ?? new Uint8Array();
  expect(Buffer.compare(locale, remota)).toBe(0);
  await page.goto(`${sito.url}#/libri`);
  const immagine = page.locator('.faccia img').first();
  await expect(immagine).toBeVisible();
  const mostrata = await immagine.evaluate((nodo) => {
    const { naturalWidth: larghezza, naturalHeight: altezza } = nodo as HTMLImageElement;
    return { larghezza, altezza };
  });
  expect(mostrata).toEqual({ larghezza: vista.larghezza, altezza: vista.altezza });
});
