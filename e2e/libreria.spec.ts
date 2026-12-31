import type { Page } from '@playwright/test';
import { apriLibreria, LIBRI, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

// Le richieste a GitHub si bloccano con `route`: in WebKit un service worker attivo lo scavalcherebbe.
// Senza movimento il cambio d'aspetto è immediato: durante la dissolvenza la pagina non si tocca.
/** Il primo libro, che ha un nome anche quando sulla mensola c'è solo il suo vuoto. */
const prima = (pagina: Page) => pagina.locator('.dorso, .tessera').first();

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const tessere = (pagina: Page) => pagina.locator('.tessera .didascalia strong');
const dorsi = (pagina: Page) => pagina.locator('.dorso');
const filtro = (pagina: Page, nome: RegExp | string) =>
  pagina.getByRole('group', { name: 'Filtra per stato' }).getByRole('button', { name: nome });
const evidenza = (pagina: Page) => pagina.getByRole('region', { name: 'Libro scelto' });
const aspetto = (pagina: Page) => pagina.locator('html').getAttribute('data-aspetto');

async function passaA(pagina: Page, nome: 'Vetrina' | 'Scaffale') {
  await pagina.getByRole('button', { name: `Passa a ${nome}` }).click();
  await expect(pagina.locator(nome === 'Vetrina' ? '.griglia' : '.scaffale')).toBeVisible();
}

test('l’aspetto cambia subito, resta dopo la riapertura e vale già al primo disegno', async ({
  page,
  context,
  sito,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Alto quanto basta per vedere tutti i libri: quelli lontani non si disegnano.
  await page.setViewportSize({ width: 390, height: 1800 });
  await apriLibreria(page, sito, LIBRI);
  await expect(tessere(page)).toHaveCount(5);
  await page.evaluate(() => {
    document.body.dataset.segno = 'mai ricaricata';
  });
  await passaA(page, 'Scaffale');
  await expect(dorsi(page)).toHaveCount(5);
  await expect(page.locator('body')).toHaveAttribute('data-segno', 'mai ricaricata');
  await page.close();

  // L'app non arriva mai: resta solo ciò che si vede prima che parta.
  const riaperta = await context.newPage();
  await riaperta.route('**/assets/index-*.js', (rotta) => rotta.abort());
  await riaperta.goto(sito.url);
  expect(await aspetto(riaperta)).toBe('scaffale');
  const fondo = () =>
    riaperta.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(await fondo()).toBe('rgb(23, 57, 47)');
  const barra = riaperta.locator('meta[name="theme-color"]').first();
  await expect(barra).toHaveAttribute('content', '#17392f');

  await riaperta.unroute('**/assets/index-*.js');
  await riaperta.goto(`${sito.url}#/impostazioni`);
  await riaperta.reload();
  await expect(riaperta.getByRole('radio', { name: /Scaffale/ })).toBeChecked();
  await riaperta.getByRole('radio', { name: /Vetrina/ }).check();
  await expect.poll(() => aspetto(riaperta)).toBe('vetrina');
  await riaperta.reload();
  await expect(riaperta.getByRole('radio', { name: /Vetrina/ })).toBeChecked();
});

for (const [vista, voci] of [
  ['Vetrina', tessere],
  ['Scaffale', dorsi],
] as const) {
  test(`${vista}: filtri, ordine e ricerca`, async ({ page, sito }) => {
    // Alto quanto basta per vedere tutti i libri: quelli lontani non si disegnano.
    await page.setViewportSize({ width: 390, height: 1800 });
    await apriLibreria(page, sito, LIBRI);
    if (vista === 'Scaffale') await passaA(page, 'Scaffale');
    await expect(voci(page)).toHaveCount(5);
    // Nessun libro è abbandonato: quel filtro non c'è.
    await expect(filtro(page, /./)).toHaveText(['Tutti', 'In lettura', 'Da leggere', 'Letti']);
    await filtro(page, 'Letti').click();
    await expect(filtro(page, 'Letti')).toHaveAttribute('aria-pressed', 'true');
    await expect(voci(page)).toHaveCount(2);
    await page.getByLabel('Ordina per').selectOption('Titolo');
    // Il nome, non il testo: in Scaffale il primo è in cornice, e sulla mensola c'è il suo vuoto.
    await expect(prima(page)).toHaveAccessibleName(/Precipitevolissimevolmente/);
    await page.getByLabel('Ordina per').selectOption('Voto');
    await expect(prima(page)).toHaveAccessibleName(/Quello che/);

    await filtro(page, 'Tutti').click();
    await page.getByRole('button', { name: 'Cerca nella libreria' }).click();
    const campo = page.getByRole('searchbox', { name: 'Cerca nella libreria' });
    await expect(campo).toBeFocused();
    await campo.fill('dvorak');
    await expect(voci(page)).toHaveCount(1);
    await campo.fill('MOLO faro');
    await expect(voci(page)).toHaveCount(1);
    await expect(page.getByRole('status').filter({ hasText: /^1 libro$/ })).toBeVisible();
    // Un errore di battitura si perdona solo se la parola giusta non c'è, e lo si dice.
    await campo.fill('nevw resta');
    await expect(voci(page)).toHaveCount(0);
    await campo.fill('cadroin');
    await expect(voci(page)).toHaveCount(1);
    await expect(page.getByRole('status').filter({ hasText: 'Non c’è «cadroin»' })).toBeVisible();
    await campo.fill('xyz');
    await expect(page.getByText('Nessun libro corrisponde a «xyz».')).toBeVisible();
    await page.getByRole('button', { name: 'Mostra tutti i libri' }).click();
    await expect(voci(page)).toHaveCount(5);
  });
}

test('Vetrina: il libro in lettura si finisce con un tocco, e si può annullare', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI);
  const riquadro = page.getByRole('region', { name: 'In lettura' });
  await expect(riquadro.getByRole('heading', { name: 'Il faro di carta' })).toBeVisible();
  const lettura = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((fatto) => {
        const apertura = indexedDB.open('goodlibrary');
        apertura.onsuccess = () => fatto(apertura.result);
      });
      const righe = await new Promise<{ dati: { libroId: string; stato: string; fine: string } }[]>(
        (fatto) => {
          const lettura = db.transaction('letture').objectStore('letture').getAll();
          lettura.onsuccess = () => fatto(lettura.result);
        },
      );
      db.close();
      const { stato, fine } = righe.find((r) => r.dati.libroId.startsWith('verdi'))?.dati ?? {};
      return { stato, fine };
    });

  await riquadro.getByRole('button', { name: 'L’ho finito' }).click();
  await expect(page.getByText('«Il faro di carta» è tra i libri letti.')).toBeVisible();
  await expect(riquadro).toBeHidden();
  const tessera = page.getByRole('link', { name: /Il faro di carta/ });
  await expect(tessera).toContainText('Letto');
  const oggi = await page.evaluate(() => new Date().toLocaleDateString('sv'));
  expect(await lettura()).toEqual({ stato: 'letto', fine: oggi });

  await page.getByRole('button', { name: 'Annulla' }).click();
  await expect(riquadro).toBeVisible();
  await expect(tessera.filter({ hasText: 'Letto' })).toHaveCount(0);
  expect(await lettura()).toEqual({ stato: 'in-lettura', fine: null });

  await riquadro.getByRole('link', { name: 'Apri la scheda' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Il faro di carta' })).toBeVisible();
  await expect(page.getByText('Edizioni del Molo')).toBeVisible();
});

for (const [larghezza, altezza] of [
  [360, 640],
  [1280, 800],
] as const) {
  test(`Scaffale: più pagine, dorso più spesso, e tutto resta al suo posto: ${larghezza} px`, async ({
    page,
    sito,
  }, info) => {
    await page.setViewportSize({ width: larghezza, height: altezza });
    await page.addInitScript(() => localStorage.setItem('aspetto', 'scaffale'));
    const pagine = [40, 80, 230, 530, 755, 980, 1600];
    const titoli = [
      'Il faro',
      'Storia vera e verosimile di un faro costruito interamente con la carta',
      'Precipitevolissimevolmente',
    ];
    const libri = Array.from({ length: 42 }, (_, i) => ({
      id: `moro-libro-${i}-${String(i).padStart(6, 'a')}`,
      titolo: `${titoli[i % 3]} ${i}`,
      autori: ['Ada Moro'],
      pagine: pagine[i % 7] ?? null,
      lettura: { stato: 'letto' } as const,
    }));
    await apriLibreria(page, sito, libri);
    await expect(dorsi(page).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await info.attach('mensole', { body: await page.screenshot(), contentType: 'image/png' });

    // Le frecce passano da tutti, uno per uno, nell'ordine in cui si vedono.
    const visti: { x: number; y: number; largo: number; titolo: string }[] = [];
    await dorsi(page).first().press('Home');
    for (let i = 0; i < libri.length; i++) {
      const uno = await page.evaluate(() => {
        const dorso = document.activeElement as HTMLElement;
        const mensola = dorso.closest('.mensola')?.getBoundingClientRect();
        const { left, right, top, bottom, width } = dorso.getBoundingClientRect();
        const fuori = [...dorso.querySelectorAll('.dorso-riga')].filter((riga) => {
          // La riga è alta quanto il dorso: conta il testo, che non deve toccare la fascetta.
          const testo = document.createRange();
          testo.selectNodeContents(riga);
          const r = testo.getBoundingClientRect();
          return r.left < left - 1 || r.right > right + 1 || r.top < top || r.bottom > bottom - 23;
        });
        return {
          x: left,
          y: mensola?.top ?? 0,
          largo: width,
          titolo: dorso.getAttribute('aria-label') ?? '',
          fuori: fuori.length,
          dentro: !!mensola && left >= mensola.left - 1 && right <= mensola.right + 1,
        };
      });
      expect(uno, uno.titolo).toMatchObject({ fuori: 0, dentro: true });
      visti.push({ ...uno, y: uno.y + (await page.evaluate(() => window.scrollY)) });
      if (i < libri.length - 1) await page.keyboard.press('ArrowRight');
    }
    expect(new Set(visti.map((v) => v.titolo)).size).toBe(libri.length);
    const attese = [32, 32, 42, 62, 77, 92, 92];
    for (const { titolo, largo } of visti) {
      expect(largo, titolo).toBeCloseTo(attese[Number(/ (\d+),/.exec(titolo)?.[1]) % 7] ?? 0, 0);
    }
    for (const [i, dopo] of visti.slice(1).entries()) {
      const prima = visti[i];
      if (!prima) continue;
      if (Math.abs(prima.y - dopo.y) < 2) expect(dopo.x).toBeCloseTo(prima.x + prima.largo + 2, 0);
      else expect(dopo.y).toBeGreaterThan(prima.y);
    }
    // Su e giù si va al dorso più vicino, qualunque sia lo spessore.
    const centro = (v: { x: number; largo: number }) => v.x + v.largo / 2;
    const ultimo = visti.at(-1);
    const sopra = visti.filter(
      (v) => v.y === Math.max(...visti.map((w) => w.y).filter((y) => y < (ultimo?.y ?? 0) - 2)),
    );
    await page.keyboard.press('ArrowUp');
    const arrivo = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    const distanza = (v: { x: number; largo: number }) =>
      Math.abs(centro(v) - centro(ultimo ?? { x: 0, largo: 0 }));
    const vicino = Math.min(...sopra.map(distanza));
    expect(distanza(sopra.find((v) => v.titolo === arrivo) ?? { x: 9e9, largo: 0 })).toBeCloseTo(
      vicino,
      0,
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(larghezza);
  });
}

test('Scaffale: un dorso si sceglie con il tocco e con la tastiera', async ({ page, sito }) => {
  await page.setViewportSize({ width: 390, height: 1800 });
  await apriLibreria(page, sito, LIBRI);
  await passaA(page, 'Scaffale');
  await expect(page.locator('.scaffale h2')).toHaveText([
    'In lettura',
    'Da leggere',
    'Letti',
    'Senza stato',
  ]);
  const dorso = (nome: RegExp) => page.locator('.scaffale').getByRole('button', { name: nome });
  const neve = dorso(/^Quello che resta della neve, Nives Cadorin$/);
  await expect(neve).toHaveAttribute('aria-pressed', 'false');
  const fermo = await neve.evaluate((n) => (n as HTMLElement).offsetTop);
  await neve.tap();
  await expect(neve).toHaveAttribute('aria-pressed', 'true');
  await expect(evidenza(page).getByRole('heading')).toHaveText('Quello che resta della neve');
  // Il libro non è più qui: resta il suo vuoto, che è ancora il suo pulsante.
  await expect(neve).toHaveAttribute('data-via');
  await expect(neve.locator('.dorso-titolo')).toHaveCount(0);
  await expect(page.locator('.dorso[data-via]')).toHaveCount(1);
  expect(await neve.evaluate((n) => (n as HTMLElement).offsetTop)).toBe(fermo);

  // Un solo dorso per volta si raggiunge con Tab; dentro ci si muove con le frecce.
  await expect(page.locator('.dorso[tabindex="0"]')).toHaveCount(1);
  await neve.focus();
  await page.keyboard.press('ArrowRight');
  await expect(dorso(/^Precipite/)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(dorso(/^Il faro/)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(dorso(/^Storia vera/)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await expect(dorso(/^Il faro/)).toBeFocused();
  await page.keyboard.press('End');
  await expect(dorso(/^Mare/)).toBeFocused();
  await expect(evidenza(page).getByRole('heading')).toHaveText('Quello che resta della neve');
  await page.keyboard.press('Enter');
  await expect(evidenza(page).getByRole('heading')).toHaveText('Mare');
  await evidenza(page).getByRole('link', { name: 'Apri la scheda' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mare' })).toBeVisible();
});

test('i colori dei dorsi vengono dalle copertine, restano qui e non si ricalcolano', async ({
  page,
  sito,
}) => {
  await page.setViewportSize({ width: 390, height: 1800 });
  // Al rovescio, così il faro non è il primo: quello è in cornice, e il suo dorso non si vede.
  await apriLibreria(page, sito, LIBRI.toReversed());
  await passaA(page, 'Scaffale');
  const faro = page.locator('.dorso[id*="faro-di-carta"]');
  const rosso = () =>
    faro.evaluate((n) => {
      const [r = 0, g = 0, b = 0] = (getComputedStyle(n).backgroundColor.match(/\d+/g) ?? []).map(
        Number,
      );
      return r > 120 && r > 2 * g && r > 2 * b;
    });
  await expect.poll(rosso).toBe(true);
  const righe = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((fatto) => {
        const apertura = indexedDB.open('goodlibrary');
        apertura.onsuccess = () => fatto(apertura.result);
      });
      const leggi = (tabella: string) =>
        new Promise<{ id: string; modificato?: boolean }[]>((fatto) => {
          const lettura = db.transaction(tabella).objectStore(tabella).getAll();
          lettura.onsuccess = () => fatto(lettura.result);
        });
      const [meta, libri] = [await leggi('meta'), await leggi('libri')];
      db.close();
      return {
        colori: JSON.stringify(meta.find(({ id }) => id === 'colori-copertine') ?? null),
        libri: JSON.stringify(libri),
        modificati: libri.filter(({ modificato }) => modificato).length,
      };
    });
  await expect.poll(async () => (await righe()).colori.match(/fondo/g)?.length).toBe(3);
  const { libri, modificati } = await righe();
  expect(libri).not.toContain('fondo');
  expect(modificati).toBe(0);

  // Senza più le immagini il colore c'è lo stesso, fin dal primo disegno del dorso.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((fatto) => {
      const apertura = indexedDB.open('goodlibrary');
      apertura.onsuccess = () => fatto(apertura.result);
    });
    db.transaction('copertine', 'readwrite').objectStore('copertine').clear();
    db.close();
  });
  await page.reload();
  await faro.waitFor();
  expect(await rosso()).toBe(true);
});

test('nelle proprie recensioni si cerca solo chiedendolo, e resta scelto', async ({
  page,
  sito,
}) => {
  const libri = LIBRI.map((libro, i) =>
    i === 1 ? { ...libro, lettura: { ...libro.lettura, recensione: 'Una noia mortale.' } } : libro,
  );
  await apriLibreria(page, sito, libri);
  const nelle = page.getByRole('checkbox', { name: 'Cerca anche nelle mie recensioni' });
  await expect(tessere(page)).toHaveCount(5);
  await page.getByRole('button', { name: 'Cerca nella libreria' }).click();
  await expect(nelle).toHaveCount(0);
  await page.getByRole('searchbox').fill('noia');
  await expect(tessere(page)).toHaveCount(0);
  await nelle.focus();
  await page.keyboard.press('Space');
  await expect(tessere(page)).toHaveText(['Quello che resta della neve']);
  // Aprendo la scheda e tornando si ritrova tutto.
  await page.locator('.tessera').click();
  await page.getByRole('link', { name: 'Torna alla libreria' }).click();
  await expect(page.getByRole('searchbox')).toHaveValue('noia');
  await expect(nelle).toBeChecked();
  await expect(tessere(page)).toHaveCount(1);
});

for (const [vista, voci] of [
  ['Vetrina', tessere],
  ['Scaffale', dorsi],
] as const) {
  test(`${vista}: i filtri stanno in un pannello e si combinano`, async ({ page, sito }) => {
    await page.setViewportSize({ width: 390, height: 1800 });
    const [faro, neve, parola, ...altri] = LIBRI as [LibroFinto, LibroFinto, LibroFinto];
    await apriLibreria(page, sito, [
      { ...faro, generi: ['Giallo'] },
      {
        ...neve,
        generi: ['giallo', 'Saggio'],
        daCompletare: true,
        lettura: { ...neve.lettura, etichette: ['Vacanze'] },
      },
      { ...parola, generi: ['Saggio'] },
      ...altri,
    ]);
    if (vista === 'Scaffale') await passaA(page, 'Scaffale');
    await expect(voci(page)).toHaveCount(5);
    // Da tastiera: Safari non dà il fuoco ai pulsanti toccati.
    const apri = page.getByRole('button', { name: /^Filtri/ });
    await apri.press('Enter');
    const pannello = page.getByRole('dialog', { name: 'Filtri' });
    await expect(pannello.getByRole('combobox')).toHaveCount(4);
    await expect(pannello.getByLabel('Anno di lettura').getByRole('option')).toHaveText([
      'Qualsiasi anno',
      '2025',
    ]);
    await pannello.getByLabel('Genere').selectOption('Giallo');
    await expect(pannello.getByRole('status')).toHaveText('2 libri');
    await pannello.getByLabel('Voto').selectOption('4,5 o più');
    await expect(pannello.getByRole('status')).toHaveText('1 libro');
    await pannello.getByRole('button', { name: 'Mostra i libri' }).press('Enter');
    await expect(pannello).toHaveCount(0);
    await expect(apri).toBeFocused();
    await expect(apri).toHaveAccessibleName(/2 attivi/);
    await expect(voci(page)).toHaveCount(1);
    await expect(prima(page)).toHaveAccessibleName(/Quello che/);
    // Il libro in lettura non c'entra: in evidenza non deve restare.
    await expect(page.getByRole('region', { name: 'In lettura', exact: true })).toHaveCount(0);

    // Si combinano con lo stato e con la ricerca.
    await filtro(page, 'In lettura').click();
    await expect(page.getByText('Nessun libro con questi filtri.')).toBeVisible();
    await filtro(page, 'Letti').click();
    await expect(voci(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Cerca nella libreria' }).click();
    await page.getByRole('searchbox').fill('faro');
    await expect(page.getByText('Con questi filtri nessun libro')).toBeVisible();
    await page.getByRole('searchbox').fill('neve');
    await expect(voci(page)).toHaveCount(1);
    await page.getByRole('searchbox').fill('');
    await page.getByRole('button', { name: 'Togli i filtri' }).press('Enter');
    await expect(apri).toBeFocused();
    await expect(apri).toHaveAccessibleName('Filtri');
    await expect(voci(page)).toHaveCount(2);
    await filtro(page, 'Tutti').click();

    await apri.click();
    await pannello.getByLabel('Etichetta').selectOption('Vacanze');
    await pannello.getByRole('checkbox', { name: 'Solo i libri da completare' }).check();
    await expect(pannello.getByRole('status')).toHaveText('1 libro');
    await pannello.getByRole('button', { name: 'Togli i filtri' }).click();
    await expect(pannello.getByRole('status')).toHaveText('5 libri');
    await page.keyboard.press('Escape');
    await expect(voci(page)).toHaveCount(5);
  });
}

test('senza nulla da filtrare il pulsante non c’è', async ({ page, sito }) => {
  await apriLibreria(page, sito, [{ id: 'mare-aaaaaa', titolo: 'Mare' }]);
  await expect(tessere(page)).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Filtri/ })).toHaveCount(0);
});

test('una libreria vuota porta ad aggiungere il primo libro', async ({ page, sito }) => {
  await page.goto(sito.url);
  await expect(page.getByText('Non c’è ancora nessun libro.')).toBeVisible();
  await page.getByRole('link', { name: 'Aggiungi il primo libro' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Aggiungi' })).toBeVisible();
});

test('tornando dalla scheda si ritrovano posizione, filtro e ordine', async ({ page, sito }) => {
  await apriLibreria(page, sito, molti(120));
  await filtro(page, 'Letti').click();
  await page.getByLabel('Ordina per').selectOption('Titolo');
  await page.evaluate(() => window.scrollTo(0, 3000));
  const tessera = page.locator('.tessera').filter({ visible: true }).nth(6);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(3000);
  await tessera.click();
  await expect(page.getByRole('link', { name: 'Torna alla libreria' })).toBeVisible();
  const dove = await page.evaluate(() => window.scrollY);
  expect(dove).toBeLessThan(200);
  await page.getByRole('link', { name: 'Torna alla libreria' }).click();
  await expect(filtro(page, 'Letti')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Ordina per')).toHaveValue('titolo');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(2500);
});

function molti(quanti: number): LibroFinto[] {
  return Array.from({ length: quanti }, (_, i) => ({
    id: `inventato-${String(i).padStart(4, '0')}-ffffff`,
    titolo: `Libro inventato numero ${i}`,
    autori: ['Anna Verdi'],
    lettura: { stato: i % 3 ? 'letto' : 'da-leggere' },
  }));
}

for (const vista of ['Vetrina', 'Scaffale'] as const) {
  test(`${vista}: con 2.000 libri se ne disegnano pochi, e scorrendo compaiono tutti`, async ({
    page,
    sito,
  }) => {
    await page.goto(`${sito.url}#/prova-libreria`);
    await expect(page.locator('.griglia')).toBeVisible({ timeout: 15_000 });
    if (vista === 'Scaffale') await passaA(page, 'Scaffale');
    const pezzi = page.locator(vista === 'Vetrina' ? '.tessera' : '.dorso');
    expect(await pezzi.count()).toBeLessThan(150);
    // Salti fino in fondo: in ogni punto lo schermo dev'essere pieno.
    const vuoti = await page.evaluate(
      async (selettore) => {
        const attesa = () =>
          new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(() => f(null))));
        const alto = document.documentElement.scrollHeight - innerHeight;
        let vuoti = 0;
        for (let i = 1; i <= 20; i++) {
          scrollTo(0, (alto * i) / 20);
          await attesa();
          await attesa();
          const x = 60;
          const colpiti = [0.45, 0.6, 0.8].some((y) =>
            document.elementsFromPoint(x, innerHeight * y).some((n) => n.closest(selettore)),
          );
          if (!colpiti) vuoti++;
        }
        return vuoti;
      },
      vista === 'Vetrina' ? '.tessera' : '.mensola',
    );
    expect(vuoti).toBe(0);
    expect(await pezzi.count()).toBeLessThan(150);
  });
}
