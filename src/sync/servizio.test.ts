import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Archivio } from '../archivio/archivio';
import { DepositoMemoria } from '../archivio/depositoMemoria';
import { DepositoOsservato } from '../archivio/depositoOsservato';
import { creaLibro } from '../dominio/crea';
import { oggi } from '../dominio/date';
import { scriviJson } from '../dominio/formato';
import { z } from '../dominio/zod';
import { descrivi } from '../ui/IndicatoreSync';
import { GitHubFinto } from './githubFinto';
import { Servizio } from './servizio';

vi.mock('../ui/dati', () => ({ useSync: () => {} }));

const LIBRO = creaLibro({ titolo: 'Alba' }, 'anna');

let finto: GitHubFinto;
let archivio: Archivio;
let servizio: Servizio;
let rete: GitHubFinto['fetch'];
beforeEach(() => {
  finto = new GitHubFinto();
  rete = finto.fetch;
  const deposito = new DepositoOsservato(new DepositoMemoria());
  archivio = new Archivio(deposito);
  servizio = new Servizio(deposito, {
    fetch: (richiesta) => rete(richiesta),
    attendi: async () => {},
  });
});

const token = () => archivio.leggiMeta('accesso', z.object({ token: z.string() }));
const indicatore = () => descrivi(servizio.leggiStato()).testo;

describe('collegamento', () => {
  it('conserva il token solo se tutto è a posto', async () => {
    const lettore = finto.invita({ login: 'lettore', accesso: 'lettura' });
    await expect(servizio.collega(lettore)).rejects.toMatchObject({ motivo: 'permesso' });
    const fuori = finto.invita({ login: 'fuori', accesso: 'nessuno' });
    await expect(servizio.collega(fuori)).rejects.toMatchObject({ motivo: 'non-visibile' });
    const anna = finto.invita({ login: 'Anna', name: 'Anna V.' });
    finto.privata = false;
    await expect(servizio.collega(anna)).rejects.toMatchObject({ motivo: 'non-privata' });
    expect(await token()).toBeNull();

    finto.privata = true;
    await servizio.collega(anna);
    await servizio.sincronizza();
    expect(await token()).toEqual({ token: anna });
    expect(JSON.parse(finto.file['utenti/anna.json'] ?? '')).toMatchObject({ nome: 'Anna V.' });
    expect(servizio.leggiStato()).toMatchObject({ fase: 'fermo', login: 'anna', errore: null });
    expect(indicatore()).toBe('Aggiornato');
  });

  it('i libri aggiunti prima di collegarsi diventano miei e partono', async () => {
    const prima = creaLibro({ titolo: 'Prima di tutto' }, null);
    await archivio.salva('libri', prima);
    await servizio.collega(finto.invita({ login: 'anna' }));
    await servizio.sincronizza();
    expect(JSON.parse(finto.file[`libri/${prima.id}.json`] ?? '')).toMatchObject({
      creatoDa: 'anna',
      modificatoDa: 'anna',
      modificatoIl: prima.modificatoIl,
    });
    expect(servizio.leggiStato().conteggi).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });

  it('chiede la scadenza una volta sola, e avvisa 30 giorni prima', async () => {
    const tra = (giorni: number) => oggi(new Date(Date.now() + giorni * 86_400_000));
    // Come chi si era collegato prima che la si chiedesse.
    const anna = finto.invita({ login: 'anna' });
    await servizio.collega(anna);
    await servizio.sincronizza();
    expect(servizio.leggiStato().token).toEqual({ scadenza: undefined });
    await servizio.segnaScadenza(null);
    expect(servizio.leggiStato().token).toEqual({ scadenza: null });
    expect(indicatore()).toBe('Aggiornato');
    await servizio.segnaScadenza(tra(31));
    expect(indicatore()).toBe('Aggiornato');
    await servizio.segnaScadenza(tra(30));
    expect(indicatore()).toBe('Token da cambiare');
    expect(await token()).toEqual({ token: anna });
    // Nello stato c'è la data, mai il token.
    expect(JSON.stringify(servizio.leggiStato())).not.toContain(anna);
  });

  it('cambia il token senza scollegarsi, anche se quello di prima è scaduto', async () => {
    const vecchio = finto.invita({ login: 'anna' });
    await servizio.collega(vecchio, '2027-01-10');
    await servizio.sincronizza();
    await archivio.salva('libri', LIBRO);
    finto.persone.delete(vecchio);
    await servizio.sincronizza();
    expect(servizio.leggiStato().errore?.motivo).toBe('token-errato');

    const nuovo = finto.invita({ login: 'anna' }, '2');
    const altrui = finto.invita({ login: 'bea' });
    const senza = finto.invita({ login: 'anna', accesso: 'nessuno' }, '3');
    const prova = (quale: string) => servizio.cambiaToken(quale, null);
    await expect(prova(vecchio)).rejects.toMatchObject({ motivo: 'token-uguale' });
    await expect(prova(altrui)).rejects.toMatchObject({ motivo: 'token-altrui' });
    await expect(prova(senza)).rejects.toMatchObject({ motivo: 'non-visibile' });
    expect(await token()).toEqual({ token: vecchio });

    await servizio.cambiaToken(nuovo, '2099-01-01');
    await servizio.sincronizza();
    expect(await token()).toEqual({ token: nuovo });
    expect(servizio.leggiStato()).toMatchObject({
      login: 'anna',
      errore: null,
      token: { scadenza: '2099-01-01' },
      conteggi: { daInviare: 0 },
    });
    expect(finto.file[`libri/${LIBRO.id}.json`]).toBeDefined();
  });

  it('scollegarsi cancella il token e tiene i libri', async () => {
    await servizio.collega(finto.invita({ login: 'anna' }));
    await servizio.sincronizza();
    await archivio.salva('libri', creaLibro({ titolo: 'Resta' }, 'anna'));
    await servizio.scollega();
    expect(await token()).toBeNull();
    expect(indicatore()).toBe('Non collegato');
    finto.richieste.length = 0;
    await servizio.sincronizza();
    expect(finto.richieste).toEqual([]);
    expect((await archivio.elenca('libri')).dati).toHaveLength(1);
    // I libri restano suoi, e si possono ancora modificare.
    expect(servizio.leggiStato()).toMatchObject({ login: null, io: 'anna' });
    await archivio.salva('libri', creaLibro({ titolo: 'Da scollegata' }, 'anna'));
  });
});

it('chiamate ravvicinate fanno una sincronizzazione sola', async () => {
  await servizio.collega(finto.invita({ login: 'anna' }));
  await servizio.sincronizza();
  finto.richieste.length = 0;
  await Promise.all([servizio.sincronizza(), servizio.sincronizza(), servizio.sincronizza()]);
  expect(finto.richieste).toEqual([`GET /git/ref/heads/${finto.ramo}`]);
});

it('mentre si scrive un testo le modifiche aspettano, poi partono in un commit solo', async () => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('window', new EventTarget());
  await servizio.collega(finto.invita({ login: 'anna' }));
  await servizio.sincronizza();
  const smetti = servizio.avvia();
  await vi.waitFor(() => expect(servizio.leggiStato().fase).toBe('fermo'));
  await servizio.sincronizza();
  vi.useFakeTimers();
  try {
    const commit = finto.cronologia.length;
    const riprendi = servizio.staScrivendo();
    for (const titolo of ['A', 'Al', 'Alb', 'Alba']) {
      await archivio.salva('libri', { ...LIBRO, titolo });
      await vi.advanceTimersByTimeAsync(10_000);
    }
    expect(finto.cronologia).toHaveLength(commit);
    riprendi();
    riprendi();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(finto.cronologia).toHaveLength(commit + 1);
    // Chi lascia il testo aperto e si ferma a lungo non resta indietro per sempre.
    const altra = servizio.staScrivendo();
    await archivio.salva('libri', { ...LIBRO, titolo: 'Albe' });
    await vi.advanceTimersByTimeAsync(35_000);
    expect(finto.cronologia).toHaveLength(commit + 2);
    altra();
  } finally {
    smetti();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('mentre si sceglie l’emblema non parte nulla, nemmeno dopo una pausa lunga: poi un commit solo', async () => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('window', new EventTarget());
  await servizio.collega(finto.invita({ login: 'anna' }));
  await servizio.sincronizza();
  const smetti = servizio.avvia();
  await vi.waitFor(() => expect(servizio.leggiStato().fase).toBe('fermo'));
  await servizio.sincronizza();
  vi.useFakeTimers();
  try {
    const commit = finto.cronologia.length;
    const finito = servizio.staScegliendo();
    for (const simbolo of ['volpe', 'gatto', 'gufo'] as const) {
      await archivio.cambiaEmblema({ simbolo });
      await vi.advanceTimersByTimeAsync(120_000);
    }
    expect(finto.cronologia).toHaveLength(commit);
    finito();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(finto.cronologia).toHaveLength(commit + 1);
  } finally {
    smetti();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it('un errore finisce nello stato, con le modifiche ancora da inviare', async () => {
  await servizio.collega(finto.invita({ login: 'anna' }));
  await servizio.sincronizza();
  await archivio.salva('libri', creaLibro({ titolo: 'In attesa' }, 'anna'));
  finto.persone.clear();
  await servizio.sincronizza();
  expect(servizio.leggiStato()).toMatchObject({
    fase: 'fermo',
    errore: { motivo: 'token-errato' },
    conteggi: { daInviare: 1 },
  });
  expect(indicatore()).toBe('Non riesco ad aggiornare');
});

it('l’indicatore conta al singolare e al plurale', () => {
  const stato = { ...servizio.leggiStato(), fase: 'fermo' as const };
  const con = (daInviare: number, conflitti = 0) =>
    descrivi({ ...stato, conteggi: { daInviare, conflitti, soloQui: 0 } });
  expect(con(1).testo).toBe('1 modifica da inviare');
  expect(con(3).testo).toBe('3 modifiche da inviare');
  expect(con(3, 2)).toMatchObject({ testo: '2 scelte da fare', meta: '#/conflitti' });
  expect(
    descrivi({ ...stato, fase: 'in-corso', avanzamento: { fatti: 3, totali: 20 } }).testo,
  ).toBe('Aggiorno… 3 di 20');
});

it('di una copertina che non c’è dice se conviene riprovare', async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 7, 0xff, 0xd9]);
  const [faro, rotta, senza] = ['Faro', 'Rotta', 'Senza'].map((titolo) =>
    creaLibro({ titolo, copertina: true }, 'anna'),
  ) as [typeof LIBRO, typeof LIBRO, typeof LIBRO];
  finto.scriviAMano({
    ...Object.fromEntries(
      [faro, rotta, senza].map((uno) => [`libri/${uno.id}.json`, scriviJson('libri', uno)]),
    ),
    [`copertine/${faro.id}.jpg`]: jpeg,
    [`copertine/${rotta.id}.jpg`]: new Uint8Array([1, 2, 3]),
  });
  await servizio.collega(finto.invita({ login: 'anna' }));
  await servizio.sincronizza();
  const cerca = async (id: string) => {
    const esito = await servizio.cercaCopertina(id);
    return esito.foto ? 'foto' : esito.perche;
  };

  const cade = async () => {
    throw new TypeError('rete');
  };
  rete = cade;
  expect(await cerca(faro.id)).toBe('non-ora');
  expect(await servizio.copertina(faro.id)).toBeNull();
  rete = async () => new Response('{}', { status: 404 });
  expect(await cerca(faro.id)).toBe('non-esiste');
  rete = finto.fetch;
  expect(await cerca(faro.id)).toBe('foto');
  rete = cade;
  expect(await cerca(faro.id)).toBe('foto'); // ormai è qui
  rete = finto.fetch;
  expect(await cerca(rotta.id)).toBe('non-esiste');
  expect(await cerca(senza.id)).toBe('non-esiste');
});

describe('molti libri che stanno per sparire', () => {
  const libri = ['Uno', 'Due', 'Tre'].map((titolo) =>
    creaLibro({ titolo, copertina: true }, 'anna'),
  );
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 7, 0xff, 0xd9]);
  const copertine = async () =>
    (await Promise.all(libri.map(({ id }) => archivio.leggiCopertina(id)))).filter(Boolean).length;

  beforeEach(async () => {
    finto.scriviAMano(
      Object.fromEntries(
        libri.flatMap((libro) => [
          [`libri/${libro.id}.json`, scriviJson('libri', libro)],
          [`copertine/${libro.id}.jpg`, jpeg],
        ]),
      ),
    );
    await servizio.collega(finto.invita({ login: 'anna' }));
    await servizio.sincronizza();
    finto.scriviAMano(
      Object.fromEntries(
        libri.flatMap(({ id }) => [
          [`libri/${id}.json`, null],
          [`copertine/${id}.jpg`, null],
        ]),
      ),
    );
    await servizio.sincronizza();
  });

  it('lo dice, e tenendoli mette al sicuro le copertine', async () => {
    expect(servizio.leggiStato().allarme).toMatchObject({ scelta: 'chiedi', copertineMancanti: 3 });
    expect(indicatore()).toBe('Controlla i tuoi libri');
    expect(await copertine()).toBe(0);
    await servizio.rispondi('tieni');
    expect(await copertine()).toBe(3);
    expect(servizio.leggiStato().allarme).toMatchObject({ scelta: 'tieni', copertineMancanti: 0 });
    expect(indicatore()).toBe('Aggiornamento fermo');
    expect(Object.keys(finto.file).filter((p) => p.startsWith('libri/'))).toEqual([]);

    await servizio.rispondi('rimetti');
    expect(servizio.leggiStato()).toMatchObject({ allarme: null, errore: null });
    expect(indicatore()).toBe('Aggiornato');
    expect(Object.keys(finto.file).filter((p) => /^(libri|copertine)/.test(p))).toHaveLength(6);
  });

  it('senza rete non rinuncia alle copertine che mancano', async () => {
    finto.intercetta = (_, percorso) => {
      if (percorso.startsWith('/git/blobs')) throw new TypeError('Failed to fetch');
      return null;
    };
    await expect(servizio.rispondi('rimetti')).rejects.toMatchObject({ motivo: 'rete' });
    expect(servizio.leggiStato().allarme?.scelta).toBe('chiedi');
    finto.intercetta = null;
    await servizio.rispondi('rimetti');
    expect(await copertine()).toBe(3);
  });
});
