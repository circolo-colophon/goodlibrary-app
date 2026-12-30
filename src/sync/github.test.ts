import { beforeEach, describe, expect, it } from 'vitest';
import { shaDiGit } from '../dominio/sha';
import { GitHub, type MotivoSync, RamoSuperato } from './github';
import { GitHubFinto } from './githubFinto';

let finto: GitHubFinto;
let attese: number[];
const client = (token: string) =>
  new GitHub(token, { fetch: finto.fetch, attendi: async (ms) => void attese.push(ms) });
const risposta = (stato: number, corpo = '{}', headers: Record<string, string> = {}) =>
  new Response(corpo, { status: stato, headers });

let anna: GitHub;
beforeEach(() => {
  finto = new GitHubFinto();
  attese = [];
  anna = client(finto.invita({ login: 'Anna', name: 'Anna V.' }));
});
const motivo = (lavoro: Promise<unknown>) =>
  lavoro.then(
    () => 'riuscito',
    (errore: { motivo: MotivoSync }) => errore.motivo,
  );

describe('errori distinti', () => {
  it('token sconosciuto, repository non visibile, sola lettura, repository pubblica', async () => {
    expect(await motivo(client(`github_pat_${'z'.repeat(30)}`).utente())).toBe('token-errato');
    const fuori = client(finto.invita({ login: 'fuori', accesso: 'nessuno' }));
    expect(await motivo(fuori.utente())).toBe('riuscito');
    expect(await motivo(fuori.controllaRepository())).toBe('non-visibile');
    expect(await motivo(fuori.testa())).toBe('non-visibile');
    const lettore = client(finto.invita({ login: 'lettore', accesso: 'lettura' }));
    expect(await motivo(lettore.controllaScrittura())).toBe('permesso');
    finto.privata = false;
    expect(await motivo(anna.controllaRepository())).toBe('non-privata');
  });

  it('un ramo che manca non si confonde con una repository invisibile', async () => {
    finto.rami.delete(finto.ramo);
    expect(await motivo(anna.testa())).toBe('ramo-mancante');
  });

  it('un token malformato è rifiutato prima di finire in un’intestazione', () => {
    for (const token of ['', 'ghp_abc', `github_pat_${'x'.repeat(30)}\nX: y`, 'github_pat_è']) {
      expect(() => client(token)).toThrow('non riconosce il token');
    }
  });

  it('una risposta di forma inattesa non passa', async () => {
    finto.intercetta = () => risposta(200, '{"login": 7}');
    expect(await motivo(anna.utente())).toBe('risposta');
    finto.intercetta = () => risposta(200, '<html>');
    expect(await motivo(anna.utente())).toBe('risposta');
  });
});

describe('nuovi tentativi', () => {
  it('riprova gli errori temporanei con attesa crescente, poi si arrende', async () => {
    finto.intercetta = () => risposta(502);
    expect(await motivo(anna.utente())).toBe('temporaneo');
    expect(finto.richieste).toHaveLength(4);
    expect(attese).toHaveLength(3);
    expect(attese[1]).toBeGreaterThan(attese[0] ?? 0);
    expect(attese[2]).toBeGreaterThan(attese[1] ?? 0);
  });

  it('non riprova gli errori definitivi', async () => {
    finto.intercetta = () => risposta(401);
    expect(await motivo(anna.utente())).toBe('token-errato');
    expect(attese).toEqual([]);
  });

  it('rispetta retry-after se è breve, altrimenti rimanda', async () => {
    let volte = 0;
    finto.intercetta = () => (volte++ ? null : risposta(429, '{}', { 'retry-after': '3' }));
    expect(await anna.utente()).toMatchObject({ login: 'Anna' });
    expect(attese[0]).toBeGreaterThan(2500);
    expect(attese[0]).toBeLessThanOrEqual(3000);

    finto.intercetta = () => risposta(403, '{}', { 'retry-after': '120' });
    const errore = await anna.utente().catch((e) => e);
    expect(errore).toMatchObject({ motivo: 'limite' });
    expect(errore.riprovaDopo).toBeGreaterThan(Date.now() + 110_000);
    expect(attese).toHaveLength(1);
  });

  it('riconosce le richieste esaurite e il limite secondario', async () => {
    const reset = Math.floor(Date.now() / 1000) + 1800;
    finto.intercetta = () =>
      risposta(403, '{}', { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': `${reset}` });
    expect(await anna.utente().catch((e) => e)).toMatchObject({
      motivo: 'limite',
      riprovaDopo: reset * 1000,
    });
    finto.intercetta = () =>
      risposta(403, '{"message":"You have exceeded a secondary rate limit"}');
    expect(await motivo(anna.utente())).toBe('limite');
  });

  it('una rete assente è un errore di rete', async () => {
    const senza = new GitHub(finto.invita({ login: 'b' }), {
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
      attendi: async () => {},
    });
    expect(await motivo(senza.utente())).toBe('rete');
  });
});

it('i byte arrivano intatti nei due versi', async () => {
  const byte = Uint8Array.from({ length: 20_000 }, (_, i) => (i * 7) % 256);
  const sha = await anna.creaBlob(byte);
  expect(sha).toBe(shaDiGit(byte));
  expect(await anna.blob(sha)).toEqual(byte);
});

it('non sposta un ramo che è andato avanti', async () => {
  const testa = await anna.testa();
  const albero = await anna.creaAlbero(await anna.alberoDelCommit(testa), [
    { path: 'a.txt', content: 'a' },
  ]);
  const commit = await anna.creaCommit('a', albero, testa);
  finto.scriviAMano({ 'b.txt': 'b' });
  await expect(anna.spostaRamo(commit)).rejects.toThrow(RamoSuperato);
  expect(Object.keys(finto.file)).toEqual(['README.md', 'b.txt']);
  expect(await anna.contiene(finto.testa, testa)).toBe(true);
  expect(await anna.contiene(finto.testa, commit)).toBe(false);
});

it('usa le intestazioni previste, e il token solo in quella giusta', async () => {
  let vista: Request | undefined;
  const token = finto.invita({ login: 'c' });
  const spia = new GitHub(token, {
    fetch: (richiesta) => {
      vista = richiesta;
      return finto.fetch(richiesta);
    },
  });
  await spia.testa();
  expect(vista?.cache).toBe('no-store');
  expect(vista?.headers.get('x-github-api-version')).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect(vista?.headers.get('authorization')).toBe(`Bearer ${token}`);
  expect(vista?.url).not.toContain(token);
});
