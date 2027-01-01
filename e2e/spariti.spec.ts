import { readFile } from 'node:fs/promises';
import type { Browser, Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { creaLettura, creaLibro } from '../src/dominio/crea';
import { scriviJson } from '../src/dominio/formato';
import { senzaMetadati } from '../src/dominio/jpeg';
import { percorsoCopertina, percorsoDi } from '../src/dominio/percorsi';
import { profiliDiPrima } from '../src/sync/dispositivoDiProva';
import { GitHubFinto } from '../src/sync/githubFinto';
import { collegaRete, entra, indicatore } from './rete';
import { expect, type Sito, test } from './sito';

// Chi ha la chiave del circolo cancella o riscrive tutto: l'app si ferma e chiede, prima di toccare
// i libri di chi la usa.

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const TITOLI = ['Il faro di carta', 'Mare interno', 'La salita', 'Sette porte'];
const LIBRI = TITOLI.map((titolo) => creaLibro({ titolo, copertina: true }, 'anna'));
const LETTURE = LIBRI.map(({ id }) =>
  creaLettura({ libroId: id, utente: 'anna', stato: 'letto', recensione: 'Mi è piaciuto.' }),
);
const NON_IO = 'Non sono stato io, tieni i miei libri';
const IO = 'Sono stato io, toglili anche qui';

const pulsante = (pagina: Page, name: string) => pagina.getByRole('button', { name, exact: true });
const vai = (pagina: Page, rotta: string) =>
  pagina.evaluate((r) => {
    window.location.hash = r;
  }, rotta);
const aggiorna = async (pagina: Page) => {
  await vai(pagina, '#/impostazioni');
  await pulsante(pagina, 'Aggiorna ora').click();
};
const suGitHub = (finto: GitHubFinto) =>
  Object.keys(finto.file).filter((p) => /^(libri|letture|copertine)\//.test(p));
const cancellano = (finto: GitHubFinto) =>
  finto.scriviAMano(Object.fromEntries(suGitHub(finto).map((percorso) => [percorso, null])));

async function circolo(pagina: Page, sito: Sito) {
  await pagina.goto(sito.url);
  const immagini = await pagina.evaluate((quante) => {
    const tela = document.createElement('canvas');
    tela.width = 80;
    tela.height = 120;
    const disegno = tela.getContext('2d') as CanvasRenderingContext2D;
    return Array.from({ length: quante }, (_, i) => {
      disegno.fillStyle = `hsl(${i * 70} 60% 40%)`;
      disegno.fillRect(0, 0, 80, 120);
      return tela.toDataURL('image/jpeg').split(',')[1] ?? '';
    });
  }, LIBRI.length);
  const finto = new GitHubFinto();
  finto.scriviAMano({
    ...profiliDiPrima('anna', 'bea'),
    ...Object.fromEntries(LIBRI.map((l) => [percorsoDi('libri', l), scriviJson('libri', l)])),
    ...Object.fromEntries(LETTURE.map((l) => [percorsoDi('letture', l), scriviJson('letture', l)])),
    ...Object.fromEntries(
      LIBRI.map(({ id }, i) => [
        percorsoCopertina(id),
        senzaMetadati(Buffer.from(immagini[i] ?? '', 'base64')),
      ]),
    ),
  });
  return finto;
}

async function dispositivo(browser: Browser, finto: GitHubFinto, sito: Sito) {
  const contesto = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 390, height: 844 },
  });
  const rete = await collegaRete(contesto, finto);
  const pagina = await contesto.newPage();
  await entra(pagina, sito, finto.invita({ login: 'anna' }));
  return { pagina, rete };
}

async function domanda(pagina: Page) {
  await expect(indicatore(pagina)).toHaveText('Controlla i tuoi libri');
  await expect(pagina.getByRole('region', { name: 'Libri da controllare' })).toBeVisible();
  await pagina.getByRole('link', { name: 'Controlla', exact: true }).click();
  await expect(pulsante(pagina, NON_IO)).toBeVisible();
  expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
}

async function rimetti(pagina: Page) {
  await pulsante(pagina, 'Rimetti i miei libri nel circolo').click();
  await pulsante(pagina, 'Sì, rimettili').click();
  await expect(indicatore(pagina)).toHaveText('Aggiornato', { timeout: 15_000 });
}

async function contaLibri(pagina: Page, quanti: number) {
  await vai(pagina, '#/libri');
  for (const [i, titolo] of TITOLI.entries()) {
    await expect(pagina.getByRole('link', { name: titolo }).first()).toBeVisible({
      visible: i < quanti,
    });
  }
}

test('file cancellati da altri: tenendoli resta tutto, si salva una copia e poi si rimettono', async ({
  browser,
  page,
  sito,
}) => {
  const finto = await circolo(page, sito);
  const prima = finto.file;
  // Le copertine non si sono mai aperte: sono solo su GitHub.
  const { pagina } = await dispositivo(browser, finto, sito);
  cancellano(finto);
  const { testa } = finto;
  await aggiorna(pagina);
  await domanda(pagina);
  await expect(pagina.getByText('4 tuoi libri')).toBeVisible();
  await pulsante(pagina, NON_IO).click();

  await expect(pagina.getByRole('heading', { name: 'I tuoi libri restano qui' })).toBeVisible();
  await expect(pagina.getByText('Avvisa chi gestisce il circolo')).toBeVisible();
  await expect(indicatore(pagina)).toHaveText('Aggiornamento fermo');
  await expect(pagina.getByText('non sono ancora su questo dispositivo')).toHaveCount(0);
  const attesa = pagina.waitForEvent('download');
  await pulsante(pagina, 'Salva una copia (.zip)').click();
  const copia = Object.keys(unzipSync(await readFile(await (await attesa).path())));
  for (const cartella of ['libri', 'letture', 'copertine']) {
    expect(copia.filter((nome) => nome.startsWith(`${cartella}/`))).toHaveLength(4);
  }

  // Riaprendo l'app e cambiando qualcosa non parte nulla.
  await pagina.reload();
  await expect(indicatore(pagina)).toHaveText('Aggiornamento fermo');
  await contaLibri(pagina, 4);
  expect(finto.testa).toBe(testa);

  await indicatore(pagina).click();
  await rimetti(pagina);
  expect(finto.file).toMatchObject(prima);
  await contaLibri(pagina, 4);
});

test('ramo cancellato e ricreato: prima è tutto fermo, poi chiede', async ({
  browser,
  page,
  sito,
}) => {
  const finto = await circolo(page, sito);
  const { pagina } = await dispositivo(browser, finto, sito);
  finto.rami.delete(finto.ramo);
  await aggiorna(pagina);
  await expect(indicatore(pagina)).toHaveText('Non riesco ad aggiornare');
  await contaLibri(pagina, 4);

  finto.daZero({ 'README.md': 'nuovo' });
  finto.faiPulizia();
  await aggiorna(pagina);
  await domanda(pagina);
  await expect(pagina.getByText('sostituito con un altro')).toBeVisible();
  await pulsante(pagina, NON_IO).click();
  await expect(indicatore(pagina)).toHaveText('Aggiornamento fermo');
  await rimetti(pagina);
  expect(suGitHub(finto).filter((p) => p.startsWith('libri/'))).toHaveLength(4);
  expect(suGitHub(finto).filter((p) => p.startsWith('letture/'))).toHaveLength(4);
  await contaLibri(pagina, 4);
});

test('cronologia riscritta, con modifiche non inviate: non si perde nulla', async ({
  browser,
  page,
  sito,
}) => {
  const finto = await circolo(page, sito);
  const vecchia = finto.testa;
  const { pagina, rete } = await dispositivo(browser, finto, sito);
  const segna = async (n: number, voto: string) => {
    await vai(pagina, `#/libri/${LIBRI[n]?.id}`);
    await pulsante(pagina, 'Modifica la lettura').click();
    await pagina.getByRole('radio', { name: voto, exact: true }).check();
    await pulsante(pagina, 'Salva la lettura').click();
  };
  // Un voto già inviato, che nella cronologia riscritta non c'è più, e uno mai partito.
  await segna(0, '4 su 5');
  await expect.poll(() => finto.testa, { timeout: 15_000 }).not.toBe(vecchia);
  await expect(indicatore(pagina)).toHaveText('Aggiornato', { timeout: 15_000 });
  rete.attiva = false;
  await segna(1, '5 su 5');
  await expect(indicatore(pagina)).toContainText('da inviare');

  finto.riscrivi(vecchia);
  rete.attiva = true;
  await aggiorna(pagina);
  await domanda(pagina);
  await expect(pagina.getByText('riportato a com’era prima')).toBeVisible();
  expect(finto.testa).toBe(vecchia);
  await pulsante(pagina, NON_IO).click();
  await expect(indicatore(pagina)).toHaveText('Aggiornamento fermo');
  expect(finto.testa).toBe(vecchia);
  await rimetti(pagina);
  const voto = (n: number) =>
    JSON.parse(finto.file[`letture/anna/${LETTURE[n]?.id}.json`] ?? '{}').voto;
  await expect.poll(() => [voto(0), voto(1)]).toEqual([4, 5]);
});

test('cancellati da un altro mio dispositivo: due senza domande, tutti con una', async ({
  browser,
  page,
  sito,
}) => {
  test.setTimeout(60_000);
  const finto = await circolo(page, sito);
  const { pagina: telefono } = await dispositivo(browser, finto, sito);
  const { pagina: computer } = await dispositivo(browser, finto, sito);
  finto.scriviAMano(
    Object.fromEntries(
      suGitHub(finto)
        .filter(
          (p) =>
            LIBRI.slice(2).some(({ id }) => p.includes(id)) ||
            LETTURE.slice(2).some(({ id }) => p.includes(id)),
        )
        .map((p) => [p, null]),
    ),
  );
  await aggiorna(telefono);
  await contaLibri(telefono, 2);
  await expect(indicatore(telefono)).toHaveText('Aggiornato');

  // Il computer è rimasto indietro, e intanto la libreria si svuota davvero dal telefono.
  await vai(telefono, '#/impostazioni');
  await pulsante(telefono, 'Cancella la mia libreria').click();
  const finestra = telefono.getByRole('dialog', { name: 'Cancellare la tua libreria?' });
  await finestra.getByLabel('Per confermare scrivi CANCELLA').fill('CANCELLA');
  await finestra.getByRole('button', { name: 'Cancella 2 libri' }).click();
  // Aprendo la finestra parte un aggiornamento: se è ancora in corso, l'invio dopo aspetta 15 secondi.
  await expect.poll(() => suGitHub(finto), { timeout: 30_000 }).toEqual([]);

  await aggiorna(computer);
  await domanda(computer);
  await pulsante(computer, IO).click();
  await expect(indicatore(computer)).toHaveText('Aggiornato', { timeout: 15_000 });
  await contaLibri(computer, 0);
  expect(suGitHub(finto)).toEqual([]);
});
