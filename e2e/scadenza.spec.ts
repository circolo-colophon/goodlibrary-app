import type { Page } from '@playwright/test';
import { GitHubFinto } from '../src/sync/githubFinto';
import { apriLibreria, LIBRI } from './libreriaInventata';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

// La scadenza del proprio token: chiesta, ricordata, e il token cambiato senza scollegarsi.

test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });

const tra = (giorni: number) =>
  new Date(Date.now() + giorni * 86_400_000).toISOString().slice(0, 10);
const pulsante = (pagina: Page, nome: string) =>
  pagina.getByRole('button', { name: nome, exact: true });
const domanda = (pagina: Page) => pagina.getByRole('region', { name: 'Scadenza del token' });

/** Come chi si era collegato quando la scadenza non si chiedeva ancora. */
async function dimenticaScadenza(pagina: Page) {
  await pagina.evaluate(
    () =>
      new Promise<void>((fatto) => {
        const apertura = indexedDB.open('goodlibrary');
        apertura.onsuccess = () => {
          const db = apertura.result;
          const t = db.transaction('meta', 'readwrite');
          const meta = t.objectStore('meta');
          const lettura = meta.get('accesso');
          lettura.onsuccess = () => {
            const { scadenza: _, ...valore } = lettura.result.valore;
            meta.put({ id: 'accesso', valore });
          };
          t.oncomplete = () => {
            db.close();
            fatto();
          };
        };
      }),
  );
  await pagina.reload();
}

test('a chi è già collegato la si chiede una volta sola', async ({ page, sito }) => {
  await apriLibreria(page, sito, LIBRI);
  await expect(page.getByRole('link', { name: /Il faro di carta/ }).first()).toBeVisible();
  await expect(domanda(page)).toHaveCount(0);
  await dimenticaScadenza(page);
  await expect(domanda(page)).toContainText('Quando scade il tuo token');
  await domanda(page).getByLabel('Scade il').fill(tra(-1));
  await pulsante(page, 'Salva la scadenza').click();
  await expect(domanda(page).getByRole('alert')).toContainText('già passata');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await domanda(page).getByLabel('Scade il').fill(tra(200));
  await pulsante(page, 'Salva la scadenza').click();
  await expect(domanda(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: /Il faro di carta/ }).first()).toBeVisible();
  await expect(domanda(page)).toHaveCount(0);

  // Anche chi non lo sa non se la sente chiedere di nuovo.
  await dimenticaScadenza(page);
  await pulsante(page, 'Non scade, o non lo so').click();
  await expect(domanda(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: /Il faro di carta/ }).first()).toBeVisible();
  await expect(domanda(page)).toHaveCount(0);
});

test('avvisa 30 giorni prima, e il token si cambia senza scollegarsi', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  await collegaRete(context, finto);
  const vecchio = finto.invita({ login: 'anna' });
  await entra(page, sito, vecchio);
  const token = page.getByRole('region', { name: 'Il tuo token' });
  // Proposta: un anno, come nel link per crearlo.
  await expect(token).toContainText(/Scade il \d+º? \p{L}+ \d{4}\./u);
  await pulsante(page, 'Correggi la scadenza').click();
  await token.getByLabel('Scade il').fill(tra(20));
  await pulsante(page, 'Salva la scadenza').click();
  await expect(indicatore(page)).toHaveText('Token da cambiare');
  await expect(token).toContainText('Cambialo');

  await pulsante(page, 'Cambia token').click();
  const campo = token.getByLabel('Token', { exact: true });
  await campo.fill(vecchio);
  await pulsante(page, 'Usa questo token').click();
  await expect(token.getByRole('alert')).toContainText('che usi già');
  await campo.fill(finto.invita({ login: 'bea' }));
  await pulsante(page, 'Usa questo token').click();
  await expect(token.getByRole('alert')).toContainText('di un altro account');
  await expect(page.getByText('Collegato come anna')).toBeVisible();

  const nuovo = finto.invita({ login: 'anna' }, '2');
  finto.persone.delete(vecchio);
  await campo.fill(nuovo);
  await pulsante(page, 'Usa questo token').click();
  await expect(token).toContainText('Token cambiato.');
  await expect(indicatore(page)).toHaveText('Aggiornato');
  await pulsante(page, 'Aggiorna ora').click();
  await expect(indicatore(page)).toHaveText('Aggiornato');
  await expect(page.getByText('Collegato come anna')).toBeVisible();
  expect(await page.content()).not.toContain(nuovo);
});
