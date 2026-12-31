import type { Page } from '@playwright/test';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

/** Mezzogiorno: il fuso orario del computer che fa i test non cambia il giorno. */
const oggiE = (pagina: Page, giorno: string) =>
  pagina.clock.setFixedTime(new Date(`${giorno}T12:00:00`));
/** Come quando si riapre l'app dopo averla lasciata in secondo piano. */
const tornaInPrimoPiano = (pagina: Page) =>
  pagina.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

/** `quanti` libri finiti nel 2026, uno nel 2025 e uno abbandonato. */
const letti = (quanti: number): LibroFinto[] => [
  ...Array.from({ length: quanti }, (_, i) => ({
    id: `libro-${i}-abc${String(i).padStart(3, '0')}`,
    titolo: `Libro ${i}`,
    pagine: 100,
    lettura: { stato: 'letto' as const, fine: `2026-0${1 + (i % 9)}-10` },
  })),
  {
    id: 'moro-il-sale-cccccc',
    titolo: 'Il sale',
    lettura: { stato: 'letto', fine: '2025-05', voto: 3 },
  },
  {
    id: 'nowak-lasciato-eeeeee',
    titolo: 'Lasciato a metà',
    lettura: { stato: 'abbandonato', fine: '2026-03-01' },
  },
];

const STATISTICHE = { rotta: '#/statistiche' };
const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome });
const fissa = (pagina: Page, anno: number) => pulsante(pagina, `Fissa un obiettivo per il ${anno}`);
const cambia = (pagina: Page) => pulsante(pagina, 'Cambia l’obiettivo');
const casella = (pagina: Page, anno: number) =>
  pagina.getByRole('textbox', { name: `Quanti libri vuoi leggere nel ${anno}?` });
const riga = (pagina: Page) => pagina.locator('.obiettivo-riga p');
const periodo = (pagina: Page) => pagina.getByLabel('Periodo');
const libriLetti = (pagina: Page) =>
  pagina
    .locator('.numeri > div')
    .filter({ hasText: /^Libr[oi] lett[oi]/ })
    .locator('strong');
/** Quanta parte della barra è piena, da 0 a 1. */
const piena = (pagina: Page) =>
  pagina.locator('.obiettivo-barra').evaluate((n) => {
    const dentro = n.firstElementChild?.getBoundingClientRect().width ?? 0;
    return Math.round((dentro / n.getBoundingClientRect().width) * 100) / 100;
  });

test('14 dicembre: si fissa con i tasti o scrivendo, si cambia e si toglie', async ({
  page,
  sito,
}) => {
  await oggiE(page, '2026-12-14');
  await apriLibreria(page, sito, letti(7), STATISTICHE);
  await expect(periodo(page)).toHaveValue('2026');
  await expect(page.locator('.obiettivo-barra')).toHaveCount(0);

  // `press`: Safari non dà il fuoco ai pulsanti con un clic.
  await fissa(page, 2026).press('Enter');
  await expect(
    page.getByRole('form', { name: 'Quanti libri vuoi leggere nel 2026?' }),
  ).toBeFocused();
  await expect(casella(page, 2026)).toHaveValue('12');
  await expect(pulsante(page, 'Togli l’obiettivo')).toHaveCount(0);
  await pulsante(page, 'Un libro in più').click();
  await pulsante(page, 'Un libro in più').click();
  await pulsante(page, 'Un libro in meno').click();
  await expect(casella(page, 2026)).toHaveValue('13');
  await expect(page.locator('.obiettivo-modulo [role=status]')).toHaveText('13');

  for (const no of ['', '0', '366', 'x']) {
    await casella(page, 2026).fill(no);
    await pulsante(page, 'Salva').click();
    await expect(page.getByRole('alert')).toHaveText('Scrivi un numero da 1 a 365.');
  }
  // Ai due estremi i tasti si fermano.
  await casella(page, 2026).fill('365');
  await expect(pulsante(page, 'Un libro in più')).toHaveAttribute('aria-disabled', 'true');
  await pulsante(page, 'Un libro in più').click({ force: true });
  await expect(casella(page, 2026)).toHaveValue('365');
  await casella(page, 2026).fill('24');
  await casella(page, 2026).press('Enter');

  await expect(riga(page)).toHaveText('Obiettivo per il 2026: 7 di 24 libri');
  await expect(libriLetti(page)).toHaveText('7');
  await expect(page.locator('.obiettivo > [role=status]')).toHaveText('Salvato. 7 di 24 libri.');
  await expect(cambia(page)).toBeFocused();
  expect(await piena(page)).toBeCloseTo(7 / 24, 1);
  await expect(page.locator('.obiettivo-barra')).toHaveAttribute('aria-hidden', 'true');

  // Senza rete, e resta riaprendo l'app.
  await page.reload();
  await expect(riga(page)).toContainText('7 di 24 libri');
  await cambia(page).press('Enter');
  await expect(casella(page, 2026)).toHaveValue('24');
  await pulsante(page, 'Un libro in meno').click();
  await pulsante(page, 'Annulla').press('Enter');
  await expect(riga(page)).toContainText('7 di 24 libri');
  await expect(cambia(page)).toBeFocused();

  await cambia(page).press('Enter');
  await pulsante(page, 'Togli l’obiettivo').press('Enter');
  await expect(fissa(page, 2026)).toBeFocused();
  await expect(page.locator('.obiettivo > [role=status]')).toHaveText('Obiettivo tolto.');
  await page.reload();
  await expect(fissa(page, 2026)).toBeVisible();
  await expect(riga(page)).toHaveCount(0);
});

const anniInElenco = (pagina: Page) => periodo(pagina).locator('option');
const annoInLibri = (pagina: Page) => pagina.getByRole('link', { name: 'Il tuo 2026 in libri' });

for (const obiettivi of [{}, { anna: { 2026: 24 } }]) {
  const con = 'anna' in obiettivi;
  const caso = con ? 'con un obiettivo per il 2026' : 'senza';

  test(`14 dicembre, ${caso}: si parla solo del 2026`, async ({ page, sito }) => {
    await oggiE(page, '2026-12-14');
    await apriLibreria(page, sito, letti(7), { ...STATISTICHE, obiettivi });
    await expect(annoInLibri(page)).toBeVisible();
    await expect(fissa(page, 2027)).toHaveCount(0);
    await expect(fissa(page, 2026)).toHaveCount(con ? 0 : 1);
    await expect(cambia(page)).toHaveCount(con ? 1 : 0);
    await expect(anniInElenco(page)).toHaveText(['2026', '2025', 'Tutti gli anni']);
  });

  for (const giorno of ['2026-12-15', '2026-12-31']) {
    test(`${giorno}, ${caso}: si fissa, si cambia e si toglie quello del 2027`, async ({
      page,
      sito,
    }) => {
      await oggiE(page, giorno);
      await apriLibreria(page, sito, letti(7), { ...STATISTICHE, obiettivi });
      await expect(periodo(page)).toHaveValue('2026');
      await expect(fissa(page, 2027)).toBeVisible();
      await expect(fissa(page, 2026)).toHaveCount(0);
      const delCorrente = async () => {
        if (con) await expect(riga(page)).toHaveText('Obiettivo per il 2026: 7 di 24 libri');
        else await expect(riga(page)).toHaveCount(0);
        await expect(cambia(page)).toHaveCount(con ? 1 : 0);
      };
      await delCorrente();

      await fissa(page, 2027).press('Enter');
      await delCorrente();
      await expect(annoInLibri(page)).toBeVisible();
      await casella(page, 2027).fill('30');
      await casella(page, 2027).press('Enter');
      // Il pulsante sparisce, e si resta sull'anno in corso.
      await expect(fissa(page, 2027)).toHaveCount(0);
      await expect(page.locator('.obiettivo > [role=status]')).toHaveText(
        'Salvato. Obiettivo per il 2027: 30 libri.',
      );
      await expect(anniInElenco(page)).toHaveText(['2027', '2026', '2025', 'Tutti gli anni']);
      await expect(periodo(page)).toHaveValue('2026');
      // Lo si vede confermato, e da lì si apre il suo anno.
      await expect(riga(page)).toHaveText([
        ...(con ? ['Obiettivo per il 2026: 7 di 24 libri'] : []),
        'Obiettivo per il 2027: 30 libri',
      ]);
      await expect(riga(page).last()).toBeInViewport();
      await expect(pulsante(page, 'Apri il 2027')).toBeFocused();
      await pulsante(page, 'Apri il 2027').press('Enter');
      await expect(periodo(page)).toHaveValue('2027');
      await expect(periodo(page)).toBeFocused();
      await expect(riga(page)).toHaveText('Obiettivo per il 2027: 30 libri');
      await expect(cambia(page)).toBeVisible();
      await expect(pulsante(page, 'Apri il 2027')).toHaveCount(0);

      await page.reload();
      await delCorrente();
      await expect(periodo(page)).toHaveValue('2026');
      await expect(fissa(page, 2027)).toHaveCount(0);
      await periodo(page).selectOption('2027');
      await expect(riga(page)).toHaveText('Obiettivo per il 2027: 30 libri');
      // Solo l'obiettivo: né zeri, né barra, né altro.
      await expect(page.getByRole('main').locator('.numeri, .barre, .obiettivo-barra')).toHaveCount(
        0,
      );
      expect(await page.getByRole('main').innerText()).not.toMatch(/non hai|\b0\b|in libri|diario/);

      await cambia(page).press('Enter');
      await casella(page, 2027).fill('31');
      await pulsante(page, 'Salva').press('Enter');
      await expect(riga(page)).toHaveText('Obiettivo per il 2027: 31 libri');
      await expect(cambia(page)).toBeFocused();

      await cambia(page).press('Enter');
      await pulsante(page, 'Togli l’obiettivo').press('Enter');
      await expect(periodo(page)).toHaveValue('2026');
      await expect(anniInElenco(page)).toHaveText(['2026', '2025', 'Tutti gli anni']);
      await expect(page.locator('.obiettivo > [role=status]')).toHaveText('Obiettivo tolto.');
      await expect(fissa(page, 2027)).toBeVisible();
      await delCorrente();
      // Rifissandolo si resta di nuovo sull'anno in corso.
      await fissa(page, 2027).click();
      await pulsante(page, 'Salva').click();
      await expect(anniInElenco(page)).toHaveCount(4);
      await expect(periodo(page)).toHaveValue('2026');
    });
  }

  test(`1° gennaio, ${caso}: si parla solo del 2027`, async ({ page, sito }) => {
    await oggiE(page, '2027-01-01');
    await apriLibreria(page, sito, letti(7), { ...STATISTICHE, obiettivi });
    await expect(periodo(page)).toHaveValue('2027');
    await expect(fissa(page, 2027)).toBeVisible();
    await expect(pulsante(page, /^Fissa/)).toHaveCount(1);
    await periodo(page).selectOption('2026');
    await expect(libriLetti(page)).toHaveText('7');
    await expect(riga(page)).toHaveCount(con ? 1 : 0);
    await expect(pulsante(page, /^(Fissa|Cambia)/)).toHaveCount(0);
  });
}

test('a dicembre l’obiettivo di quest’anno si cambia e si toglie, ma non si rimette', async ({
  page,
  sito,
}) => {
  await oggiE(page, '2026-12-20');
  await apriLibreria(page, sito, letti(7), {
    ...STATISTICHE,
    obiettivi: { anna: { 2026: 24, 2027: 30 } },
  });
  await cambia(page).press('Enter');
  await casella(page, 2026).fill('7');
  await pulsante(page, 'Salva').click();
  await expect(riga(page)).toHaveText('Obiettivo raggiunto: 7 libri');
  await cambia(page).press('Enter');
  await pulsante(page, 'Togli l’obiettivo').press('Enter');
  await expect(riga(page)).toHaveCount(0);
  await expect(page.locator('.obiettivo')).toBeFocused();
  await expect(pulsante(page, /^Fissa/)).toHaveCount(0);
  await expect(annoInLibri(page)).toBeVisible();
});

test('senza nessun libro finito, a dicembre: del 2027 si vede solo l’obiettivo', async ({
  page,
  sito,
}) => {
  await oggiE(page, '2026-12-31');
  await apriLibreria(page, sito, letti(0).slice(1), STATISTICHE);
  await expect(page.getByText('Non hai ancora finito nessun libro')).toBeVisible();
  await fissa(page, 2027).click();
  await casella(page, 2027).fill('1');
  await pulsante(page, 'Salva').click();
  await periodo(page).selectOption('2027');
  await expect(riga(page)).toHaveText('Obiettivo per il 2027: 1 libro');
  await expect(page.getByText('Non hai ancora finito nessun libro')).toHaveCount(0);
});

test('fissato a dicembre sul telefono, il 1° gennaio c’è anche sul computer', async ({
  browser,
  context,
  page: telefono,
  sito,
}) => {
  const finto = new GitHubFinto();
  const altro = await browser.newContext({ serviceWorkers: 'block', locale: 'it-IT' });
  const computer = await altro.newPage();
  await collegaRete(context, finto);
  await collegaRete(altro, finto);
  await oggiE(telefono, '2026-12-31');
  await entra(telefono, sito, finto.invita({ login: 'anna' }));
  await telefono.goto(`${sito.url}#/statistiche`);
  await fissa(telefono, 2027).click();
  await casella(telefono, 2027).fill('30');
  await pulsante(telefono, 'Salva').click();
  await expect
    .poll(() => JSON.parse(finto.file['utenti/anna.json'] ?? '{}').obiettivi, { timeout: 20_000 })
    .toEqual({ 2027: 30 });

  await oggiE(computer, '2027-01-01');
  await entra(computer, sito, finto.invita({ login: 'anna' }));
  await computer.goto(`${sito.url}#/statistiche`);
  await oggiE(telefono, '2027-01-01');
  await tornaInPrimoPiano(telefono);
  for (const pagina of [telefono, computer]) {
    await expect(periodo(pagina)).toHaveValue('2027');
    await expect(riga(pagina)).toHaveText('Obiettivo per il 2027: 0 di 30 libri');
    await expect(cambia(pagina)).toBeVisible();
    await expect(pulsante(pagina, /^Fissa/)).toHaveCount(0);
  }
  await altro.close();
});

test('1° gennaio con zero libri: c’è il nuovo anno, e il vecchio si guarda soltanto', async ({
  page,
  sito,
}) => {
  await oggiE(page, '2026-12-31');
  const obiettivi = { anna: { 2026: 24, 2024: 10 } };
  await apriLibreria(page, sito, letti(7), { ...STATISTICHE, obiettivi });
  await expect(riga(page)).toContainText('7 di 24 libri');
  // L'app era rimasta aperta: a mezzanotte cambia anno da sola.
  await oggiE(page, '2027-01-01');
  await tornaInPrimoPiano(page);

  await expect(periodo(page)).toHaveValue('2027');
  await expect(periodo(page).locator('option')).toHaveText([
    '2027',
    '2026',
    '2025',
    '2024',
    'Tutti gli anni',
  ]);
  await expect(page.getByText('Nel 2027 non hai ancora finito nessun libro.')).toBeVisible();
  await expect(page.locator('.numeri, .barre')).toHaveCount(0);
  // L'anno appena finito si può rivedere da qui.
  await expect(page.locator('a[href^="#/anno"]')).toHaveText('Il tuo 2026 in libri');
  await fissa(page, 2027).click();
  await pulsante(page, 'Salva').click();
  await expect(riga(page)).toContainText('0 di 12 libri');
  expect(await piena(page)).toBe(0);

  await periodo(page).selectOption('2026');
  await expect(riga(page)).toContainText('7 di 24 libri');
  await expect(cambia(page)).toHaveCount(0);
  await periodo(page).selectOption('2025');
  await expect(libriLetti(page)).toHaveText('1');
  await expect(riga(page)).toHaveCount(0);
  await expect(pulsante(page, /^(Fissa|Cambia)/)).toHaveCount(0);
  // Un anno con un obiettivo e nessun libro si ritrova lo stesso.
  await periodo(page).selectOption('2024');
  await expect(riga(page)).toContainText('0 di 10 libri');
  await periodo(page).selectOption('Tutti gli anni');
  await expect(page.locator('.obiettivo')).toHaveCount(0);
  const anni = page.getByRole('region', { name: 'Libri per anno' });
  await expect(anni.locator('dl > div')).toHaveText(['20267', '20251']);
});

test('chi non ha ancora finito nessun libro arriva dal Diario, e può fissarlo', async ({
  page,
  sito,
}) => {
  await oggiE(page, '2027-01-01');
  await apriLibreria(page, sito, letti(0).slice(1), { rotta: '#/diario' });
  await page.getByRole('main').getByRole('link', { name: 'Statistiche' }).click();
  await expect(periodo(page)).toHaveValue('2027');
  await expect(page.getByText('Non hai ancora finito nessun libro')).toBeVisible();
  await expect(page.locator('.numeri, .barre')).toHaveCount(0);
  await fissa(page, 2027).click();
  await casella(page, 2027).fill('1');
  await pulsante(page, 'Salva').click();
  await expect(riga(page)).toContainText('0 di 1 libro');
});

for (const { quanti, scritta } of [
  { quanti: 24, scritta: 'Obiettivo raggiunto: 24 libri' },
  { quanti: 26, scritta: '26 libri, 2 più dell’obiettivo' },
]) {
  test(`${quanti} libri su 24: «${scritta}»`, async ({ page, sito }) => {
    await oggiE(page, '2026-12-31');
    // L'ultima è una rilettura, aggiunta dalla scheda: conta, come in «Libri letti».
    const libri = letti(quanti - 1);
    const obiettivi = { anna: { 2026: 24 } };
    await apriLibreria(page, sito, libri, { rotta: `#/libri/${libri[0]?.id}`, obiettivi });
    await page.getByRole('button', { name: 'Aggiungi una rilettura' }).click();
    await page.getByLabel('A che punto sei').selectOption('Letto');
    const finito = page.getByRole('group', { name: 'Finito' });
    await finito.getByLabel('Anno').fill('2026');
    await page.getByRole('button', { name: 'Salva la lettura' }).click();
    await expect(page.getByRole('heading', { name: 'Seconda lettura' })).toBeVisible();
    await page.goto(`${sito.url}#/statistiche`);
    await expect(libriLetti(page)).toHaveText(String(quanti));
    await expect(riga(page)).toHaveText(scritta);
    expect(await piena(page)).toBe(1);
  });
}

test('né un amico né chi gestisce vedono l’obiettivo degli altri', async ({ page, sito }) => {
  await oggiE(page, '2026-12-14');
  await apriLibreria(page, sito, letti(3), {
    ...STATISTICHE,
    obiettivi: { bea: { 2026: 77 } },
    gestisce: 'anna',
  });
  await expect(fissa(page, 2026)).toBeVisible();
  for (const rotta of ['#/statistiche', '#/amici', '#/amici/bea', '#/inviti']) {
    await page.goto(`${sito.url}${rotta}`);
    await expect(page.locator('h1')).toBeVisible();
    await page.waitForTimeout(250);
    expect(await page.locator('body').innerText(), rotta).not.toMatch(/77|di \d+ libri/);
  }
});

test('un valore strano non nasconde nulla, e si può scriverci sopra', async ({ page, sito }) => {
  await oggiE(page, '2026-12-14');
  const obiettivi = { anna: { 2026: 'molti', 2025: 5 } };
  await apriLibreria(page, sito, letti(3), { ...STATISTICHE, obiettivi });
  await expect(libriLetti(page)).toHaveText('3');
  await fissa(page, 2026).click();
  await pulsante(page, 'Salva').click();
  await expect(riga(page)).toContainText('3 di 12 libri');
  await periodo(page).selectOption('2025');
  await expect(riga(page)).toContainText('1 di 5 libri');
});

test('cambiato su due dispositivi: anni diversi restano entrambi, e si può togliere', async ({
  browser,
  context,
  page: telefono,
  sito,
}) => {
  const finto = new GitHubFinto();
  const altro = await browser.newContext({ serviceWorkers: 'block', locale: 'it-IT' });
  const computer = await altro.newPage();
  const reti = [await collegaRete(context, finto), await collegaRete(altro, finto)];
  // Sul telefono è ancora il 2026, sul computer è già l'anno nuovo.
  await oggiE(telefono, '2026-12-14');
  await oggiE(computer, '2027-01-01');
  for (const pagina of [telefono, computer]) {
    await entra(pagina, sito, finto.invita({ login: 'anna' }));
    await pagina.goto(`${sito.url}#/statistiche`);
  }
  const profilo = () => JSON.parse(finto.file['utenti/anna.json'] ?? '{}').obiettivi;
  const collega = async (pagina: Page, attiva: boolean) => {
    for (const [i, una] of [telefono, computer].entries()) {
      const rete = reti[i];
      if (una === pagina && rete) rete.attiva = attiva;
    }
    if (attiva) await tornaInPrimoPiano(pagina);
  };

  // Tutti e due senza rete: nessuno sa che cosa ha fatto l'altro.
  await collega(telefono, false);
  await collega(computer, false);
  await fissa(telefono, 2026).click();
  await casella(telefono, 2026).fill('24');
  await pulsante(telefono, 'Salva').click();
  await fissa(computer, 2027).click();
  await casella(computer, 2027).fill('30');
  await pulsante(computer, 'Salva').click();
  await expect(riga(telefono)).toContainText('0 di 24 libri');
  await expect(riga(computer)).toContainText('0 di 30 libri');

  await collega(telefono, true);
  await expect.poll(profilo, { timeout: 20_000 }).toEqual({ 2026: 24 });
  await collega(computer, true);
  await expect.poll(profilo, { timeout: 20_000 }).toEqual({ 2026: 24, 2027: 30 });
  await expect(indicatore(computer)).toHaveText('Aggiornato');
  await periodo(computer).selectOption('2026');
  await expect(riga(computer)).toContainText('0 di 24 libri');
  // Nella cronologia non si legge di che cosa si tratta.
  expect(finto.cronologia[0]).toBe('aggiorna il profilo di anna');

  await tornaInPrimoPiano(telefono);
  await expect(periodo(telefono).locator('option')).toHaveText(['2027', '2026', 'Tutti gli anni']);
  await cambia(telefono).click();
  await pulsante(telefono, 'Togli l’obiettivo').click();
  await expect.poll(profilo, { timeout: 20_000 }).toEqual({ 2027: 30 });
  await altro.close();
});

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`${aspetto}, 360 px: niente esce di lato e tutto si tocca`, async ({ page, sito }) => {
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await page.setViewportSize({ width: 360, height: 640 });
    await oggiE(page, '2026-12-31');
    await apriLibreria(page, sito, letti(7), { ...STATISTICHE, obiettivi: { anna: { 2026: 24 } } });
    const controlla = () =>
      page.evaluate(() => ({
        larga: document.documentElement.scrollWidth - innerWidth,
        piccoli: [...document.querySelectorAll('.obiettivo :is(button, input)')]
          .filter((n) => {
            const { height, left, right } = n.getBoundingClientRect();
            return height < 43.9 || left < 0 || right > innerWidth;
          })
          .map((n) => n.textContent),
      }));
    const bene = { larga: 0, piccoli: [] };
    // La frase e «Cambia» stanno sulla stessa riga.
    const [frase, tasto] = [await riga(page).boundingBox(), await cambia(page).boundingBox()];
    expect(tasto?.y).toBeLessThan((frase?.y ?? 0) + (frase?.height ?? 0));
    expect(await controlla()).toEqual(bene);
    await cambia(page).click();
    await expect(casella(page, 2026)).toBeVisible();
    expect(await controlla()).toEqual(bene);
  });
}

for (const aspetto of ['vetrina', 'scaffale'] as const) {
  test(`${aspetto}: «Fissa un obiettivo» è uguale a «Il tuo 2026 in libri»`, async ({
    page,
    sito,
  }) => {
    await page.addInitScript((a) => localStorage.setItem('aspetto', a), aspetto);
    await oggiE(page, '2026-12-31');
    await apriLibreria(page, sito, letti(7), STATISTICHE);
    const aspettoDi = (di: ReturnType<typeof fissa>) =>
      di.evaluate((n) => {
        const s = getComputedStyle(n);
        const testo = document.createRange();
        testo.selectNodeContents(n);
        return {
          stile: [
            s.color,
            s.backgroundColor,
            s.border,
            s.borderImageSource,
            s.borderRadius,
            s.font,
          ],
          righe: new Set([...testo.getClientRects()].map((r) => Math.round(r.top))).size,
        };
      });
    for (const larga of [360, 1280]) {
      await page.setViewportSize({ width: larga, height: 800 });
      const [uno, due] = [fissa(page, 2027), annoInLibri(page)];
      expect(await aspettoDi(uno)).toEqual(await aspettoDi(due));
      expect((await aspettoDi(uno)).righe).toBe(1);
      const [a, b] = [await uno.boundingBox(), await due.boundingBox()];
      if (!a || !b) throw new Error('non si vedono');
      expect(a.height).toBeCloseTo(b.height, 0);
      expect(a.height).toBeGreaterThanOrEqual(44);
      if (larga === 360) {
        expect(b.y - (a.y + a.height)).toBeCloseTo(10, 0);
        expect(b.x).toBeCloseTo(a.x, 0);
      } else {
        expect(b.x - (a.x + a.width)).toBeCloseTo(10, 0);
        expect(b.y).toBeCloseTo(a.y, 0);
      }
    }
  });
}
