import type { BrowserContext, Page } from '@playwright/test';
import type { GitHubFinto } from '../src/sync/githubFinto';
import { expect, type Sito } from './sito';

/** Collega un "dispositivo" al GitHub simulato. La CSP e le regole del browser restano quelle vere. */
export async function collegaRete(contesto: BrowserContext, finto: GitHubFinto) {
  const rete = { attiva: true, richieste: [] as { pagina: Page; metodo: string; url: string }[] };
  await contesto.route('https://api.github.com/**', async (rotta) => {
    const richiesta = rotta.request();
    if (!rete.attiva) return rotta.abort('internetdisconnected');
    rete.richieste.push({
      pagina: richiesta.frame().page(),
      metodo: richiesta.method(),
      url: richiesta.url(),
    });
    const { authorization = '' } = await richiesta.allHeaders();
    const corpo = richiesta.postData();
    const risposta = await finto.fetch(
      new Request(richiesta.url(), {
        method: richiesta.method(),
        headers: { authorization },
        ...(corpo ? { body: corpo } : {}),
      }),
    );
    await rotta.fulfill({
      status: risposta.status,
      contentType: 'application/json',
      headers: {
        ...Object.fromEntries(risposta.headers),
        'access-control-allow-origin': '*',
        // Come GitHub: senza, un browser non lascia leggere quante richieste restano.
        'access-control-expose-headers':
          'Retry-After, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Resource',
      },
      body: await risposta.text(),
    });
  });
  return rete;
}

export async function entra(pagina: Page, sito: Sito, token: string) {
  await pagina.goto(`${sito.url}#/impostazioni`);
  await pagina.getByText('Ho un account GitHub').click();
  await pagina.getByLabel('Token', { exact: true }).fill(token);
  await pagina.getByRole('button', { name: 'Collega', exact: true }).click();
  await expect(pagina.getByText('Collegato come')).toBeVisible();
  await expect(indicatore(pagina)).toHaveText('Aggiornato');
}

/** Accetta l'invito aperto nella pagina, la prima volta su un dispositivo, e rimanda l'installazione. */
export async function entraConInvito(pagina: Page) {
  await pagina.getByRole('button', { name: 'Entra', exact: true }).click();
  await pagina.getByRole('link', { name: 'Continua senza installare' }).click();
}

export const indicatore = (pagina: Page) => pagina.locator('.indicatore');
