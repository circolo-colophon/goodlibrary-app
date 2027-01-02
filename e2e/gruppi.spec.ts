import { circoloInventato } from '../src/sync/circoloInventato';
import { GitHubFinto } from '../src/sync/githubFinto';
import { scriviInvito } from '../src/sync/invito';
import { collegaRete, entra, indicatore } from './rete';
import { expect, test } from './sito';

// In WebKit un service worker attivo farebbe uscire le richieste verso il vero GitHub.
test.use({ serviceWorkers: 'block' });

const TECNICHE = /github|token|repository|sincronizz|account|ramo|chiave/i;
const fraUnOra = () => Math.floor(Date.now() / 1000) + 3_600;
const limiti = (core: number, graphql: number) => ({ core, graphql, azzeramento: fraUnOra() });

test('chi entra in un circolo grande legge quando si riprende, e alla fine ha tutto', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  const file = circoloInventato({ persone: 3, libri: 60 });
  // Uno rovinato in mezzo al gruppo non deve annullare la scrittura degli altri.
  const [rovinato = ''] = Object.keys(file).filter((nome) => nome.startsWith('libri/'));
  finto.scriviAMano({ ...file, [rovinato]: '{}' });
  const rete = await collegaRete(context, finto);
  finto.limiti = limiti(5_000, 1);

  await page.goto(`${sito.url}#/impostazioni`);
  await page.getByText('Ho un account GitHub').click();
  await page.getByLabel('Token', { exact: true }).fill(finto.invita({ login: 'p01' }));
  await page.getByRole('button', { name: 'Collega', exact: true }).click();
  const avviso = page.getByRole('region', { name: 'Libri in arrivo' });
  await expect(avviso).toContainText(/stanno arrivando.*si riprende da soli alle \d\d:\d\d/);
  expect(await avviso.innerText()).not.toMatch(TECNICHE);
  await expect(indicatore(page)).toHaveText(/^Riprendo alle \d\d:\d\d$/);
  // Lo dice l'avviso: sopra non serve anche un errore.
  await expect(page.getByRole('alert')).toHaveCount(0);

  // Intanto l'app si usa: qualche libro c'è già.
  await page.goto(`${sito.url}#/libri`);
  await expect(avviso).toBeVisible();
  await expect(page.locator('.tessera').first()).toBeVisible();

  // Anche riaprendola prima del tempo.
  await page.reload();
  await expect(avviso).toBeVisible();

  finto.limiti = limiti(5_000, 5_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(indicatore(page)).toHaveText('Aggiornato');
  await expect(avviso).toBeHidden();
  const conservati = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((fatto) => {
      const apertura = indexedDB.open('goodlibrary');
      apertura.onsuccess = () => fatto(apertura.result);
    });
    const conta = (tabella: string) =>
      new Promise<number>((fatto) => {
        const righe = db.transaction(tabella).objectStore(tabella).count();
        righe.onsuccess = () => fatto(righe.result);
      });
    const quanti = [await conta('libri'), await conta('letture'), await conta('utenti')];
    db.close();
    return quanti;
  });
  expect(conservati).toEqual([59, 60, 3]);
  expect(rete.richieste.filter(({ url }) => url.includes('/git/blobs/'))).toEqual([]);
});

test('senza GraphQL, le richieste che restano al circolo fermano lo scaricamento', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  finto.scriviAMano(circoloInventato({ persone: 3, libri: 60 }));
  await collegaRete(context, finto);
  finto.intercetta = (_, percorso) =>
    percorso === '/graphql' ? new Response('{}', { status: 404 }) : null;
  finto.limiti = limiti(1_030, 5_000);
  await page.goto(`${sito.url}#/impostazioni`);
  await page.getByText('Ho un account GitHub').click();
  await page.getByLabel('Token', { exact: true }).fill(finto.invita({ login: 'p01' }));
  await page.getByRole('button', { name: 'Collega', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Libri in arrivo' })).toBeVisible();
  expect(finto.limiti.core).toBeGreaterThan(990);
});

test('se non si può nemmeno entrare, l’invito dice da che ora riprovare', async ({
  context,
  page,
  sito,
}) => {
  const finto = new GitHubFinto();
  finto.scriviAMano(circoloInventato({ persone: 1, libri: 1 }));
  await collegaRete(context, finto);
  const token = finto.invita({ login: 'circolo-bot' });
  const codice = scriviInvito({ token, id: 'p01', nome: 'Pina', gestore: null });
  finto.limiti = limiti(0, 5_000);
  await page.goto(`${sito.url}#/invito/${codice}`);
  const iphone = page.getByText('Non riesci ad aggiungerla?');
  const pulsante = page.getByRole('button', { name: 'Entra', exact: true });
  await expect(iphone.or(pulsante)).toBeVisible();
  if (await iphone.isVisible()) {
    await iphone.click();
    await page.getByRole('button', { name: 'Continua qui' }).click();
  }
  await pulsante.click();
  const errore = page.getByRole('alert');
  await expect(errore).toHaveText(/Riprova dopo le \d\d:\d\d: il tuo invito vale ancora\.$/);
  expect(await errore.innerText()).not.toMatch(TECNICHE);
});

test('un circolo medio arriva tutto in due richieste', async ({ context, page, sito }) => {
  const finto = new GitHubFinto();
  finto.scriviAMano(circoloInventato({ persone: 3, libri: 60 }));
  const rete = await collegaRete(context, finto);
  await entra(page, sito, finto.invita({ login: 'p01' }));
  expect(rete.richieste.filter(({ url }) => url.endsWith('/graphql'))).toHaveLength(2);
  await page.goto(`${sito.url}#/amici`);
  await expect(page.getByText('Persona 2', { exact: true }).first()).toBeVisible();
});
