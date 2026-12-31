import type { Page } from '@playwright/test';
import { apriLibreria, idCopia, type LibroFinto } from './libreriaInventata';
import { foto, motoreFinto } from './libroInventato';
import { expect, test } from './sito';

// «Il tuo anno in libri»: l'immagine, le scelte, la condivisione e l'invito a guardarla.

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const FARO = 'verdi-il-faro-di-carta-aaaaaa';
const NEVE = 'moro-la-neve-bbbbbb';
const SALE = 'moro-il-sale-cccccc';
const LIBRI: LibroFinto[] = [
  {
    id: FARO,
    titolo: 'Il faro di carta',
    autori: ['Anna Verdi'],
    pagine: 320,
    foto: ['#b3281e', '#f1e0b0'],
    lettura: { stato: 'letto', fine: '2026-03-10', voto: 4.5, recensione: 'Bello' },
  },
  {
    id: NEVE,
    titolo: 'La neve',
    autori: ['Ada Moro'],
    pagine: 100,
    foto: ['#fbfaf5', '#22405e'],
    lettura: { stato: 'letto', fine: '2026-11-02', voto: 3 },
  },
  {
    id: SALE,
    titolo: 'Il sale',
    autori: ['Ada Moro'],
    pagine: 80,
    lettura: { stato: 'letto', fine: '2026-06' },
  },
];
const ALTRI: LibroFinto[] = [
  { id: 'nowak-il-treno-dddddd', titolo: 'Il treno', lettura: { stato: 'letto' } },
  {
    id: 'nowak-lasciato-eeeeee',
    titolo: 'Lasciato a metà',
    lettura: { stato: 'abbandonato', fine: '2026-03-01' },
  },
  {
    id: 'nowak-voluto-gggggg',
    titolo: 'Voluto',
    lettura: { stato: 'da-leggere', desiderato: true },
  },
  {
    id: 'di-bea-ffffff',
    titolo: 'Solo di Bea',
    creatoDa: 'bea',
    diBea: { stato: 'letto', fine: '2026-01-01', voto: 5 },
  },
  {
    id: 'nowak-antico-hhhhhh',
    titolo: 'Antico',
    lettura: { stato: 'letto', fine: '2024-05-01' },
  },
];

const anteprima = (pagina: Page) => pagina.getByRole('img', { name: /^Anteprima/ });
const pulsante = (pagina: Page, nome: string | RegExp) =>
  pagina.getByRole('button', { name: nome, exact: true });
const scegli = (pagina: Page, titolo: string) => pulsante(pagina, `Metti in grande «${titolo}»`);
/** Le scelte per il 2026, com'è nell'archivio: ricaricando un attimo prima si perderebbero. */
const ricordate = (pagina: Page) =>
  pagina.evaluate(async () => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((fatto) => {
        richiesta.onsuccess = () => fatto(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const riga = await attendi(db.transaction('meta').objectStore('meta').get('anno-in-libri'));
    db.close();
    return riga?.valore.anni['2026'] as Record<string, unknown> | undefined;
  });
const invito = (pagina: Page) => pagina.getByRole('region', { name: /^Il tuo \d+ in libri$/ });
const vai = (pagina: Page, rotta: string) =>
  pagina.evaluate((r) => {
    window.location.hash = r;
  }, rotta);
/** Mezzogiorno: il fuso orario del computer che fa i test non cambia il giorno. */
const oggiE = (pagina: Page, giorno: string) =>
  pagina.clock.setFixedTime(new Date(`${giorno}T12:00:00`));

/** Il colore dell'anteprima in un punto, da 0 a 1, e le misure dell'immagine. */
const guarda = (pagina: Page, x = 0.5, y = 0.5) =>
  anteprima(pagina).evaluate(
    async (elemento, [x, y]) => {
      const immagine = elemento as HTMLImageElement;
      await immagine.decode();
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = [immagine.naturalWidth, immagine.naturalHeight];
      const disegno = tela.getContext('2d');
      disegno?.drawImage(immagine, 0, 0);
      const punto = disegno?.getImageData(tela.width * x, tela.height * y, 1, 1).data;
      return {
        larghezza: tela.width,
        altezza: tela.height,
        colore: [...(punto ?? [])].slice(0, 3),
      };
    },
    [x, y] as const,
  );
/** Aspetta che l'immagine sia quella delle ultime scelte. */
const pronta = async (pagina: Page) => {
  await expect(anteprima(pagina)).toBeVisible();
  await expect(pulsante(pagina, 'Scarica')).toBeEnabled();
};
const rosso = ([r = 0, g = 0, b = 0]: number[]) => r > 130 && g < 90 && b < 90;

/** Un telefono che sa condividere: tiene il file, e dice se la richiesta è partita nel tocco. */
const sannoCondividere = (
  pagina: Page,
  esito: 'bene' | 'AbortError' | 'NotAllowedError' = 'bene',
) =>
  pagina.addInitScript((esito) => {
    let nelTocco = false;
    document.addEventListener(
      'click',
      () => {
        nelTocco = true;
        setTimeout(() => {
          nelTocco = false;
        });
      },
      true,
    );
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (dati: ShareData) => {
        const [file] = dati.files ?? [];
        Object.assign(window, {
          condiviso: { nelTocco, campi: Object.keys(dati), nome: file?.name, tipo: file?.type },
        });
        if (esito !== 'bene') throw new DOMException('', esito);
      },
    });
  }, esito);
const condiviso = (pagina: Page) =>
  pagina.evaluate(() => (window as unknown as { condiviso: unknown }).condiviso);

test('ci sono solo i miei libri finiti in quell’anno, e si arriva dalle Statistiche', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, [...LIBRI, ...ALTRI], { rotta: '#/statistiche' });
  // Ogni anno con dei libri si raggiunge da qui.
  await page.getByLabel('Periodo').selectOption('2024');
  await expect(page.getByRole('link', { name: 'Il tuo 2024 in libri' })).toBeVisible();
  await page.getByLabel('Periodo').selectOption('2026');
  await page.getByRole('link', { name: 'Il tuo 2026 in libri' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Il tuo anno in libri');
  await expect(page.locator('.libri-anno .libro-titolo')).toHaveText([
    'La neve',
    'Il sale',
    'Il faro di carta',
  ]);
  await pronta(page);
  await expect(anteprima(page)).toHaveAttribute('alt', 'Anteprima: Il mio 2026 in libri, 3 libri');

  // L'altro anno, dalla stessa pagina.
  await page.getByRole('main').getByRole('combobox').selectOption('2024');
  await expect(page.locator('.libri-anno .libro-titolo')).toHaveText(['Antico']);

  await vai(page, '#/statistiche');
  await page.getByRole('link', { name: 'Il tuo 2026 in libri' }).click();
  await expect(page.locator('.libri-anno li')).toHaveCount(3);
  const accesa = page.getByRole('navigation', { name: 'Pagine' }).locator('[aria-current]');
  await expect(accesa).toHaveText('Diario');
});

test('i libri senza data si dicono, e da lì si va a completarli', async ({ page, sito }) => {
  await apriLibreria(page, sito, [...LIBRI, ...ALTRI], { rotta: '#/anno/2026' });
  await page.getByText('1 libro letto è senza data').click();
  await page.getByRole('link', { name: /Il treno/ }).click();
  await pulsante(page, 'Modifica la lettura').click();
  await page.getByRole('group', { name: 'Finito' }).getByLabel('Anno').fill('2026');
  await page.locator('form button[type="submit"]').click();
  await expect(pulsante(page, 'Modifica la lettura')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.libri-anno li')).toHaveCount(4);
  await expect(page.getByText('senza data')).toHaveCount(0);
});

test('i due formati, e nella Storia le fasce in alto e in basso restano vuote', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/anno' });
  await pronta(page);
  expect(await guarda(page)).toMatchObject({ larghezza: 1080, altezza: 1350 });
  await page.getByRole('radio', { name: 'Storia' }).check();
  await expect.poll(async () => (await guarda(page)).altezza).toBe(1920);
  const { colore: fondo } = await guarda(page, 0.01, 0.01);
  const vuote = await anteprima(page).evaluate(async (elemento, fondo) => {
    const immagine = elemento as HTMLImageElement;
    const tela = document.createElement('canvas');
    [tela.width, tela.height] = [1080, 1920];
    const disegno = tela.getContext('2d');
    if (!disegno) throw new Error('canvas');
    disegno.drawImage(immagine, 0, 0);
    return [0, 1920 - 330].map((y) => {
      const { data } = disegno.getImageData(0, y, 1080, y ? 330 : 250);
      for (let i = 0; i < data.length; i++) {
        if (i % 4 < 3 && Math.abs((data[i] ?? 0) - (fondo[i % 4] ?? 0)) > 12) return false;
      }
      return true;
    });
  }, fondo);
  expect(vuote).toEqual([true, true]);
});

test('in grande c’è il voto più alto; toccando una copertina si sceglie, e si ricorda', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/anno' });
  await pronta(page);
  await expect(scegli(page, 'Il faro di carta')).toHaveAttribute('aria-pressed', 'true');
  expect(rosso((await guarda(page, 0.35, 0.65)).colore)).toBe(true);

  // Dall'elenco.
  await scegli(page, 'La neve').click();
  await expect(scegli(page, 'La neve')).toHaveAttribute('aria-pressed', 'true');
  await expect(scegli(page, 'Il faro di carta')).toHaveAttribute('aria-pressed', 'false');
  await pronta(page);
  await expect.poll(async () => rosso((await guarda(page, 0.35, 0.65)).colore)).toBe(false);

  await expect.poll(() => ricordate(page)).toMatchObject({ preferito: NEVE });
  await page.reload();
  await pronta(page);
  await expect(scegli(page, 'La neve')).toHaveAttribute('aria-pressed', 'true');

  // Toccando l'immagine: a destra ci sono le due più piccole, una sopra l'altra.
  const zona = await anteprima(page).boundingBox();
  if (!zona) throw new Error('anteprima');
  await anteprima(page).tap({ position: { x: zona.width * 0.7, y: zona.height * 0.58 } });
  await expect(scegli(page, 'La neve')).toHaveAttribute('aria-pressed', 'false');
  // Il titolo non è una copertina.
  const prima = await page.locator('.scegli-preferito[aria-pressed="true"]').innerText();
  await anteprima(page).tap({ position: { x: zona.width * 0.3, y: 8 } });
  expect(await page.locator('.scegli-preferito[aria-pressed="true"]').innerText()).toBe(prima);
});

test('un libro si nasconde dall’immagine, ma resta in libreria', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/anno' });
  await pronta(page);
  await pulsante(page, 'Nascondi «Il faro di carta»').click();
  await expect(anteprima(page)).toHaveAttribute('alt', /, 2 libri$/);
  await expect(scegli(page, 'La neve')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('2 libri su 3')).toBeVisible();
  await expect.poll(() => ricordate(page)).toMatchObject({ nascosti: [FARO] });
  await page.reload();
  await expect(anteprima(page)).toHaveAttribute('alt', /, 2 libri$/);
  for (const titolo of ['La neve', 'Il sale']) await pulsante(page, `Nascondi «${titolo}»`).click();
  await expect(page.getByText('Hai nascosto tutti i libri')).toBeVisible();
  await expect(pulsante(page, 'Scarica')).toBeDisabled();
  await pulsante(page, 'Mostra «Il faro di carta»').click();
  await expect(anteprima(page)).toHaveAttribute('alt', /, 1 libro$/);
  await vai(page, '#/libri');
  await expect(page.locator('.tessera')).toHaveCount(3);
});

test('le pagine si scrivono solo se si sanno tutte', async ({ page, sito }) => {
  const [faro, neve, sale] = LIBRI as [LibroFinto, LibroFinto, LibroFinto];
  await apriLibreria(page, sito, [faro, neve, { ...sale, pagine: null }], { rotta: '#/anno' });
  await pronta(page);
  const pagine = page.getByRole('checkbox', { name: 'Le pagine lette' });
  const voto = page.getByRole('checkbox', { name: 'Il voto del preferito' });
  await expect(pagine).not.toBeChecked();
  await expect(voto).not.toBeChecked();
  await expect(pagine).toBeDisabled();
  await expect(page.getByText('manca il numero di pagine di Il sale')).toBeVisible();
  // Senza quel libro il totale è giusto.
  await pulsante(page, 'Nascondi «Il sale»').click();
  await expect(pagine).toBeEnabled();
  await pronta(page);
  const prima = await anteprima(page).getAttribute('src');
  await pagine.check();
  await voto.check();
  await pronta(page);
  expect(await anteprima(page).getAttribute('src')).not.toBe(prima);
  // Il preferito senza voto non ne mostra uno.
  await pulsante(page, 'Mostra «Il sale»').click();
  await scegli(page, 'Il sale').click();
  await expect(voto).toBeDisabled();
  await expect(page.getByText('non hai dato un voto')).toBeVisible();
});

test('«Condividi» manda il file già pronto, nello stesso tocco, e nient’altro', async ({
  page,
  sito,
}) => {
  await sannoCondividere(page);
  await apriLibreria(page, sito, LIBRI, { rotta: '#/anno/2026' });
  await pronta(page);
  await pulsante(page, 'Condividi').click();
  expect(await condiviso(page)).toEqual({
    nelTocco: true,
    campi: ['files'],
    nome: 'il-mio-2026-in-libri.jpg',
    tipo: 'image/jpeg',
  });
  await expect(page.getByRole('alert')).toHaveCount(0);
});

for (const [esito, avvisi] of [
  ['AbortError', 0],
  ['NotAllowedError', 1],
] as const) {
  test(`se la condivisione finisce con ${esito}`, async ({ page, sito }) => {
    await sannoCondividere(page, esito);
    await apriLibreria(page, sito, LIBRI, { rotta: '#/anno' });
    await pronta(page);
    await pulsante(page, 'Condividi').click();
    await expect.poll(() => condiviso(page)).toBeTruthy();
    await expect(page.getByRole('alert')).toHaveCount(avvisi);
  });
}

test('«Scarica» funziona anche senza rete, e non parte nessuna richiesta', async ({
  page,
  sito,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined });
  });
  await apriLibreria(page, sito, LIBRI, { rotta: '#/statistiche' });
  await expect(page.getByRole('link', { name: 'Il tuo 2026 in libri' })).toBeVisible();
  await sito.spegni();
  const richieste: string[] = [];
  page.on('request', (r) => {
    // I caratteri li conserva il service worker, che in questi test è spento.
    if (!/^(blob|data):|\.woff2$|api\.github\.com/.test(r.url())) richieste.push(r.url());
    if (r.method() !== 'GET') richieste.push(`${r.method()} ${r.url()}`);
  });
  await page.getByRole('link', { name: 'Il tuo 2026 in libri' }).click();
  await pronta(page);
  await expect(pulsante(page, 'Condividi')).toHaveCount(0);
  const attesa = page.waitForEvent('download');
  await pulsante(page, 'Scarica').click();
  expect((await attesa).suggestedFilename()).toBe('il-mio-2026-in-libri.jpg');
  expect(richieste).toEqual([]);
});

test.describe('le copertine che non sono qui', () => {
  const [faro, neve, sale] = LIBRI as [LibroFinto, LibroFinto, LibroFinto];
  const SHA = ['a', 'b'].map((lettera) => lettera.repeat(40)) as [string, string];
  const soloLi = ({ foto: _, ...libro }: LibroFinto, sha: string) => ({ ...libro, soloLi: sha });
  const DA_SCARICARE: LibroFinto[] = [soloLi(faro, SHA[0]), soloLi(neve, SHA[1]), sale];

  /** GitHub, ma solo per le copertine: tutte di un verde che nessun cartoncino ha. */
  async function github(pagina: Page) {
    const jpeg = await pagina.evaluate(() => {
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = [400, 600];
      const disegno = tela.getContext('2d');
      if (!disegno) throw new Error('canvas');
      disegno.fillStyle = '#00ff40';
      disegno.fillRect(0, 0, 400, 600);
      return tela.toDataURL('image/jpeg').split(',')[1] ?? '';
    });
    const stato = { chieste: [] as string[], manca: '', aspetta: Promise.resolve() };
    await pagina.context().route('https://api.github.com/**/git/blobs/**', async (rotta) => {
      const sha = rotta.request().url().split('/').at(-1) ?? '';
      stato.chieste.push(sha);
      await stato.aspetta;
      await rotta.fulfill({
        status: sha === stato.manca ? 404 : 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ content: jpeg, encoding: 'base64' }),
      });
    });
    return stato;
  }
  const conLaFoto = async (pagina: Page) => {
    const [r = 0, g = 0] = (await guarda(pagina, 0.35, 0.65)).colore;
    return g > 220 && r < 60;
  };

  test('con la rete si scaricano prima di creare l’immagine, e si vede', async ({ page, sito }) => {
    await apriLibreria(page, sito, DA_SCARICARE, { rotta: '#/impostazioni' });
    const rete = await github(page);
    let lasciaAndare = () => {};
    rete.aspetta = new Promise((fatto) => {
      lasciaAndare = fatto;
    });
    await vai(page, '#/anno/2026');
    await expect(page.getByText('Scarico 2 copertine che qui non ci sono ancora')).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Copertine scaricate' })).toBeVisible();
    await expect(anteprima(page)).toHaveCount(0);
    await expect(pulsante(page, 'Scarica')).toBeDisabled();
    lasciaAndare();
    await pronta(page);
    expect(await conLaFoto(page)).toBe(true);
    await expect(page.locator('.libri-anno img')).toHaveCount(2);
    await expect(page.getByText('cartoncino colorato')).toHaveCount(0);
    // Una volta sola ciascuna, anche se servono all'immagine e all'elenco.
    expect(rete.chieste.sort()).toEqual([...SHA]);

    // Ora sono qui: non si scaricano più.
    await vai(page, '#/statistiche');
    await page.getByRole('link', { name: 'Il tuo 2026 in libri' }).click();
    await pronta(page);
    expect(rete.chieste).toHaveLength(2);
  });

  test('senza rete c’è il cartoncino; quando torna l’immagine si rifà da sola', async ({
    page,
    context,
    sito,
  }) => {
    await apriLibreria(page, sito, DA_SCARICARE, { rotta: '#/impostazioni' });
    const rete = await github(page);
    await context.setOffline(true);
    await vai(page, '#/anno/2026');
    await pronta(page);
    expect(await conLaFoto(page)).toBe(false);
    await expect(page.getByText('non riesco a scaricare 2 copertine')).toBeVisible();
    expect(rete.chieste).toEqual([]);
    await context.setOffline(false);
    await expect(page.getByText('non riesco a scaricare')).toHaveCount(0);
    await pronta(page);
    await expect.poll(() => conLaFoto(page)).toBe(true);
    await expect(page.locator('.libri-anno img')).toHaveCount(2);
  });

  test('se la rete c’è ma non risponde si può riprovare', async ({ page, sito }) => {
    await apriLibreria(page, sito, DA_SCARICARE, { rotta: '#/anno/2026' });
    // Prima di rinunciare l'app riprova da sola, per qualche secondo.
    await expect(page.getByText('non riesco a scaricare 2 copertine')).toBeVisible({
      timeout: 20_000,
    });
    await pronta(page);
    await github(page);
    await pulsante(page, 'Riprova').click();
    await expect(page.getByText('non riesco a scaricare')).toHaveCount(0);
    await pronta(page);
    await expect.poll(() => conLaFoto(page)).toBe(true);
  });

  test('se la copertina non esiste più resta il cartoncino, e si dice', async ({ page, sito }) => {
    await apriLibreria(page, sito, DA_SCARICARE, { rotta: '#/impostazioni' });
    const rete = await github(page);
    rete.manca = SHA[0];
    await vai(page, '#/anno/2026');
    await pronta(page);
    await expect(page.getByText('Una copertina non si trova')).toBeVisible();
    await expect(pulsante(page, 'Riprova')).toHaveCount(0);
    expect(await conLaFoto(page)).toBe(false);
    await expect(page.locator('.libri-anno img')).toHaveCount(1);
    // Se quel libro è nascosto non c'è nulla da dire.
    await pulsante(page, 'Nascondi «Il faro di carta»').click();
    await expect(page.getByText('Una copertina non si trova')).toHaveCount(0);
  });
});

test.describe('l’invito', () => {
  for (const [giorno, anno] of [
    ['2026-12-14', null],
    ['2026-12-15', 2026],
    ['2026-12-31', 2026],
    ['2027-01-01', 2026],
    ['2027-01-15', 2026],
    ['2027-01-16', null],
  ] as const) {
    test(`il ${giorno} ${anno ? 'compare' : 'non compare'}`, async ({ page, sito }) => {
      await oggiE(page, giorno);
      // Tre libri del 2025 e uno del 2027: non devono confondersi con quelli dell'anno giusto.
      const altri = [2025, 2025, 2025, 2027].map((fine, i) => ({
        id: `altro-anno-${i}-jjjjj${i}`,
        titolo: `Altro ${i}`,
        lettura: { stato: 'letto' as const, fine: String(fine) },
      }));
      await apriLibreria(page, sito, [...LIBRI, ...altri], { invitoAnno: true });
      await expect(page.locator('.tessera').first()).toBeVisible();
      if (anno) {
        await expect(invito(page)).toContainText(`Il tuo ${anno} in libri.`);
        await expect(invito(page)).toContainText('hai finito 3 libri');
        await invito(page).getByRole('link', { name: 'Guardalo' }).click();
        await expect(page.locator('.libri-anno li')).toHaveCount(3);
      } else await expect(invito(page)).toHaveCount(0);
    });
  }

  test('«Più tardi» e «Non quest’anno»', async ({ page, sito }) => {
    await oggiE(page, '2026-12-15');
    await apriLibreria(page, sito, LIBRI, { invitoAnno: true });
    await pulsante(page, 'Più tardi').click();
    await expect(invito(page)).toHaveCount(0);
    const riapri = async (giorno: string) => {
      await oggiE(page, giorno);
      await page.reload();
      await expect(page.locator('.tessera').first()).toBeVisible();
    };
    await riapri('2026-12-17');
    await expect(invito(page)).toHaveCount(0);
    await riapri('2026-12-18');
    await pulsante(page, 'Non quest’anno').click();
    await expect(invito(page)).toHaveCount(0);
    await riapri('2027-01-10');
    await expect(invito(page)).toHaveCount(0);
    // Nelle Statistiche c'è sempre, anche se l'anno in corso è ancora vuoto.
    await vai(page, '#/statistiche');
    await expect(page.getByText('Nel 2027 non hai ancora finito nessun libro.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Il tuo 2026 in libri' })).toBeVisible();
  });

  test('guardato in dicembre, in gennaio torna una volta sola e solo con altri libri', async ({
    page,
    sito,
  }) => {
    await oggiE(page, '2026-12-20');
    const quarto: LibroFinto = {
      id: 'nowak-il-treno-dddddd',
      titolo: 'Il treno',
      lettura: { stato: 'in-lettura', inizio: '2026-12-01' },
    };
    await apriLibreria(page, sito, [quarto, ...LIBRI], { invitoAnno: true });
    await invito(page).getByRole('link', { name: 'Guardalo' }).click();
    await pronta(page);
    await vai(page, '#/libri');
    await expect(page.locator('.tessera').first()).toBeVisible();
    await expect(invito(page)).toHaveCount(0);

    await oggiE(page, '2027-01-01');
    await page.reload();
    await expect(page.locator('.tessera').first()).toBeVisible();
    await expect(invito(page)).toHaveCount(0);

    // L'ultimo dell'anno ne ha finito un altro.
    await oggiE(page, '2026-12-31');
    await page.reload();
    await pulsante(page, 'L’ho finito').click();
    await expect(page.getByText('è tra i libri letti')).toBeVisible();
    await oggiE(page, '2027-01-02');
    await page.reload();
    await expect(invito(page)).toContainText('hai finito altri libri');
    await invito(page).getByRole('link', { name: 'Guardalo' }).click();
    await expect(page.locator('.libri-anno li')).toHaveCount(4);
    await vai(page, '#/libri');
    await expect(page.locator('.tessera').first()).toBeVisible();
    await expect(invito(page)).toHaveCount(0);
  });

  test('con due libri soli non compare', async ({ page, sito }) => {
    await oggiE(page, '2026-12-20');
    // Quelli degli amici non contano.
    const [faro, neve, sale] = LIBRI as [LibroFinto, LibroFinto, LibroFinto];
    const { lettura, ...diBea } = sale;
    const libri = [faro, neve, { ...diBea, id: idCopia(sale.id, 'bea'), creatoDa: 'bea' }];
    await apriLibreria(
      page,
      sito,
      [...libri.slice(0, 2), { ...libri[2], diBea: lettura } as LibroFinto],
      {
        invitoAnno: true,
      },
    );
    await expect(page.locator('.tessera')).toHaveCount(2);
    await expect(invito(page)).toHaveCount(0);
  });

  test('mai insieme a un altro avviso', async ({ page, sito }) => {
    await oggiE(page, '2026-12-20');
    const inCorso: LibroFinto = {
      id: 'nowak-il-treno-dddddd',
      titolo: 'Il treno',
      lettura: { stato: 'in-lettura' },
    };
    await apriLibreria(page, sito, [inCorso, ...LIBRI], { invitoAnno: true, gestisce: 'bea' });
    await expect(page.getByRole('region', { name: 'Da sapere' })).toBeVisible();
    await expect(invito(page)).toHaveCount(0);
    await pulsante(page, 'Ho capito').click();
    await expect(invito(page)).toBeVisible();
    // «È tra i libri letti. Annulla» conta come un avviso.
    await pulsante(page, 'L’ho finito').click();
    await expect(page.getByText('è tra i libri letti')).toBeVisible();
    await expect(invito(page)).toHaveCount(0);
  });

  test('mai con un libro a metà', async ({ page, sito }) => {
    await motoreFinto(page);
    await oggiE(page, '2026-12-20');
    await apriLibreria(page, sito, LIBRI, { invitoAnno: true });
    await expect(invito(page)).toBeVisible();
    const attesa = page.waitForEvent('filechooser');
    await page.getByRole('navigation', { name: 'Pagine' }).getByText('Aggiungi').click();
    await (await attesa).setFiles(await foto(page, 'copertina'));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aggiungi');
    await expect(page.getByRole('main')).toContainText('Letta in');
    await vai(page, '#/libri');
    await expect(page.locator('.tessera').first()).toBeVisible();
    await expect(invito(page)).toHaveCount(0);
    // Anche riaprendo l'app.
    await page.reload();
    await expect(page.locator('.tessera').first()).toBeVisible();
    await expect(invito(page)).toHaveCount(0);
  });
});
