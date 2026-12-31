import type { Page } from '@playwright/test';
import { apriLibreria, type LibroFinto } from './libreriaInventata';
import { expect, test } from './sito';

test.use({ serviceWorkers: 'block', contextOptions: { reducedMotion: 'reduce' } });

const FARO = 'verdi-il-faro-di-carta-aaaaaa';
const LIBRI: LibroFinto[] = [
  {
    id: FARO,
    titolo: 'Il faro di carta',
    autori: ['Anna Verdi'],
    editore: 'Il Pontile',
    pagine: 1320,
    foto: ['#b3281e', '#f1e0b0'],
    lettura: {
      stato: 'letto',
      fine: '2026-03-10',
      voto: 4.5,
      recensione: `Bello.\n\n<b>Davvero</b> ${'molto '.repeat(40)}`,
    },
  },
  {
    id: 'moro-la-neve-bbbbbb',
    titolo: 'La neve',
    autori: ['Ada Moro'],
    lettura: { stato: 'letto', fine: '2026' },
  },
  {
    id: 'moro-il-sale-cccccc',
    titolo: 'Il sale',
    autori: ['Ada Moro'],
    generi: ['Romanzo'],
    pagine: 100,
    lettura: { stato: 'letto', fine: '2024-05', voto: 3 },
  },
  { id: 'nowak-il-treno-dddddd', titolo: 'Il treno', lettura: { stato: 'letto' } },
  {
    id: 'nowak-lasciato-eeeeee',
    titolo: 'Lasciato a metà',
    lettura: { stato: 'abbandonato', fine: '2026-03-01', voto: 1 },
  },
  {
    id: 'di-bea-ffffff',
    titolo: 'Solo di Bea',
    creatoDa: 'bea',
    diBea: { stato: 'letto', fine: '2026-01-01' },
  },
];

const numero = (pagina: Page, nome: string) =>
  pagina.locator('.numeri > div').filter({ hasText: nome });
const barre = (pagina: Page, nome: string) => pagina.getByRole('region', { name: nome });

test('il diario raccoglie le letture finite per anno e mese', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/diario' });
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    '2026 2 libri',
    '2024 1 libro',
    'Senza data 1 libro',
  ]);
  await expect(page.getByRole('heading', { level: 3 })).toHaveText([
    'Marzo',
    'Senza mese',
    'Maggio',
  ]);
  const voci = page.locator('.diario li');
  await expect(voci.locator('strong')).toHaveText([
    'Il faro di carta',
    'La neve',
    'Il sale',
    'Il treno',
  ]);
  await expect(voci.first()).toContainText('Finito: 10 marzo 2026');
  await expect(voci.first()).toContainText('4,5 su 5');
  // Le prime parole, come testo e senza a capo.
  await expect(voci.first()).toContainText(/Bello\. <b>Davvero<\/b> molto .*molto…$/);
  await voci.first().getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Il faro di carta');
});

test('le statistiche di un anno e di tutti, con ciò che manca', async ({ page, sito }) => {
  // Si aprono sull'anno in corso: senza una data fissata il test cambierebbe esito a gennaio.
  await page.clock.setFixedTime(new Date('2026-12-31T12:00:00'));
  await apriLibreria(page, sito, LIBRI, { rotta: '#/diario' });
  await page.getByRole('main').getByRole('link', { name: 'Statistiche' }).click();
  await expect(page.getByLabel('Periodo')).toHaveValue('2026');
  const accesa = page.getByRole('navigation', { name: 'Pagine' }).locator('[aria-current]');
  await expect(accesa).toHaveText('Diario');
  await expect(numero(page, 'Libri letti')).toHaveText('Libri letti2');
  await expect(numero(page, 'Pagine')).toHaveText('Pagine1.320manca il numero di 1 libro');
  await expect(numero(page, 'Voto medio')).toContainText('4,5');
  const mesi = barre(page, 'Libri per mese');
  await expect(mesi.getByRole('term')).toHaveCount(12);
  await expect(mesi.locator('dl > div').nth(2)).toHaveText('marzo1');
  await expect(mesi).toContainText('Di 1 libro non si sa il mese.');

  await page.getByLabel('Periodo').selectOption('Tutti gli anni');
  await expect(numero(page, 'Libri letti')).toHaveText('Libri letti4');
  await expect(numero(page, 'Voto medio')).toContainText('3,8');
  await expect(barre(page, 'Libri per anno').locator('dl > div')).toHaveText(['20262', '20241']);
  await expect(barre(page, 'Libri per anno')).toContainText('1 libro è senza data.');
  await expect(barre(page, 'Autori più letti').locator('dl > div').first()).toHaveText('Ada Moro2');
  await expect(barre(page, 'Generi più letti')).toContainText('Romanzo');
});

test('un diario lungo si mostra a pezzi', async ({ page, sito }) => {
  const libri = Array.from({ length: 70 }, (_, i) => ({
    id: `libro-${i}-abc${String(i).padStart(3, '0')}`,
    titolo: `Libro ${i}`,
    lettura: { stato: 'letto' as const, fine: '2025' },
  }));
  await apriLibreria(page, sito, libri, { rotta: '#/diario' });
  await expect(page.locator('.diario li')).toHaveCount(60);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('2025 70 libri');
  await page.getByRole('button', { name: 'Mostra altre letture' }).click();
  await expect(page.locator('.diario li')).toHaveCount(70);
  await expect(page.getByRole('button', { name: 'Mostra altre letture' })).toHaveCount(0);
});

test('senza letture finite si dice che cosa fare', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI.slice(4), { rotta: '#/diario' });
  await expect(page.getByText('Non hai ancora finito nessun libro')).toBeVisible();
});

test('senza account il diario spiega come cominciare', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI, { rotta: '#/statistiche', collegato: false });
  await expect(page.getByRole('link', { name: 'usa il tuo invito' })).toBeVisible();
});

test('mezze stelle con il tocco e con la tastiera, con il valore scritto accanto', async ({
  page,
  sito,
}) => {
  await apriLibreria(page, sito, LIBRI, { rotta: `#/libri/${FARO}` });
  await page.getByRole('button', { name: 'Modifica la lettura' }).click();
  const voto = page.getByRole('group', { name: /^Voto/ });
  const valore = voto.locator('.voto-valore');
  await expect(valore).toHaveText('4,5 su 5');
  await expect(voto.getByRole('radio', { name: '4,5 su 5' })).toBeChecked();

  // Il tocco: metà sinistra della terza stella, poi la destra.
  const zona = voto.locator('.voto-stelle');
  const misure = await zona.boundingBox();
  if (!misure) throw new Error('stelle');
  expect(misure.height).toBeGreaterThanOrEqual(43.9);
  expect(misure.width).toBeGreaterThanOrEqual(219);
  const tocca = (stelle: number) =>
    zona.tap({ position: { x: (stelle / 5) * misure.width, y: misure.height / 2 } });
  await tocca(2.25);
  await expect(valore).toHaveText('2,5 su 5');
  await tocca(2.75);
  await expect(valore).toHaveText('3 su 5');

  await voto.getByRole('radio', { name: '3 su 5', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(valore).toHaveText('3,5 su 5');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(valore).toHaveText('2,5 su 5');

  await voto.getByRole('button', { name: 'Togli il voto' }).press('Enter');
  await expect(valore).toHaveText('Nessun voto');
  await expect(voto.getByRole('radio', { name: '0,5 su 5' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(valore).toHaveText('0,5 su 5');
  await page.getByRole('button', { name: 'Salva la lettura' }).click();
  await expect(page.getByText('finito: 10 marzo 2026, voto 0,5 su 5')).toBeVisible();
});
