import { beforeEach, describe, expect, it } from 'vitest';
import { creaLibro, creaUtente } from '../dominio/crea';
import { scriviJson } from '../dominio/formato';
import type { Utente } from '../dominio/schemi';
import { sha1 } from '../dominio/sha';
import { FILE_CIRCOLO, leggiCircolo } from './circolo';
import { GitHubFinto } from './githubFinto';
import { inBase64url, leggiInvito } from './invito';
import { DETTO_GESTORE, dettoGestore } from './servizio';
import { Telefono } from './telefonoDiProva';

// Anna gestisce il circolo. Bea e Bice sono di una compagnia, Dino ed Elio di un'altra.

const SCADENZA = '2027-12-29';
let finto: GitHubFinto;
let anna: Telefono;
let chiave: string;
const circolo = () => leggiCircolo(finto.file[FILE_CIRCOLO] ?? '');
const profilo = (id: string) => JSON.parse(finto.file[`utenti/${id}.json`] ?? 'null') as Utente;
const jpeg = (n: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, n, 0xff, 0xd9])]);

async function entra(nome: string) {
  const { id } = await anna.servizio.invita(nome);
  const telefono = new Telefono(finto);
  await telefono.entra(await anna.servizio.invitoPer(id, nome));
  return telefono;
}
/** Un giro completo: ognuno invia, poi ognuno riceve. */
async function giro(...telefoni: Telefono[]) {
  for (const uno of [...telefoni, ...telefoni]) await uno.servizio.sincronizza();
}
async function conLibro(telefono: Telefono, titolo: string, foto: number) {
  const libro = creaLibro({ titolo, copertina: true }, telefono.stato.io);
  await telefono.archivio.salva('libri', libro);
  await telefono.archivio.salvaCopertina(libro.id, jpeg(foto));
  return libro;
}
async function diventanoAmici(a: Telefono, b: Telefono) {
  await a.archivio.decidiAmicizia(b.stato.io ?? '', true);
  await giro(a, b);
  await b.archivio.decidiAmicizia(a.stato.io ?? '', true);
  await giro(b, a);
}

beforeEach(async () => {
  finto = new GitHubFinto();
  anna = new Telefono(finto);
  await anna.servizio.collega(finto.invita({ login: 'anna', name: 'Anna' }));
  await anna.servizio.sincronizza();
  chiave = finto.invita({ login: 'circolo-bot' }, 'a');
  await anna.servizio.impostaChiave(chiave, SCADENZA);
});

describe('due compagnie e chi gestisce', () => {
  it('ognuno vede solo i propri amici; chi gestisce vede tutti e tutti lo vedono', async () => {
    const tutti = [anna];
    for (const nome of ['Bea', 'Bice', 'Dino', 'Elio']) tutti.push(await entra(nome));
    const [, bea, bice, dino, elio] = tutti as [Telefono, Telefono, Telefono, Telefono, Telefono];
    for (const [i, uno] of tutti.entries()) await conLibro(uno, `Di ${uno.stato.io}`, i);
    await giro(...tutti);
    for (const uno of [bea, bice, dino, elio]) expect(await uno.amici()).toEqual(['anna']);

    await diventanoAmici(bea, bice);
    await diventanoAmici(dino, elio);
    await giro(...tutti);
    expect(await anna.amici()).toEqual(['bea', 'bice', 'dino', 'elio']);
    expect(await bea.titoli()).toEqual(['Di anna', 'Di bea', 'Di bice']);
    expect(await bice.titoli()).toEqual(['Di anna', 'Di bea', 'Di bice']);
    expect(await dino.titoli()).toEqual(['Di anna', 'Di dino', 'Di elio']);
    expect(await anna.titoli()).toHaveLength(5);
    // I nomi sì, di tutti.
    const { utenti, relazioni } = await dino.visibili.tutto();
    expect(utenti.map(({ nome }) => nome)).toEqual(['Anna', 'Bea', 'Bice', 'Dino', 'Elio']);
    expect(relazioni.get('bea')).toBe('nessuna');
    // Da fuori un libro nascosto è come uno che non esiste.
    const [suo] = await bea.miei();
    expect(await dino.visibili.libro(suo?.id ?? '')).toBeNull();
    expect(await bice.visibili.libro(suo?.id ?? '')).toEqual(suo);
  });

  it('l’obiettivo di lettura lo vede solo chi l’ha scritto: né un amico né chi gestisce', async () => {
    const [bea, bice] = [await entra('Bea'), await entra('Bice')];
    await diventanoAmici(bea, bice);
    await bea.archivio.cambiaObiettivo(2027, 24);
    await giro(bea, bice, anna);
    expect(profilo('bea').obiettivi).toEqual({ '2027': 24 });
    const diBea = async (chi: Telefono) =>
      (await chi.visibili.tutto()).utenti.find(({ login }) => login === 'bea');
    expect((await diBea(bea))?.obiettivi).toEqual({ '2027': 24 });
    for (const altro of [bice, anna]) {
      expect(await altro.amici()).toContain('bea');
      expect((await diBea(altro))?.nome).toBe('Bea');
      expect(await diBea(altro)).not.toHaveProperty('obiettivi');
    }
  });

  it('la pagina di una persona la vedono gli amici e chi gestisce; l’ex libris solo se lo decide', async () => {
    const [bea, bice, dino] = [await entra('Bea'), await entra('Bice'), await entra('Dino')];
    await diventanoAmici(bea, bice);
    const faro = await conLibro(bea, 'Il faro', 1);
    await bea.archivio.scegliCinque([faro.id]);
    await bea.archivio.cambiaExLibris({ disegno: 'alba' });
    await giro(bea, bice, dino, anna);
    const diBea = async (chi: Telefono) =>
      (await chi.visibili.tutto()).utenti.find(({ login }) => login === 'bea');
    for (const chi of [bea, bice, anna]) expect((await diBea(chi))?.cinque).toEqual([faro.id]);
    expect((await diBea(bea))?.exlibris).toEqual({ disegno: 'alba', mostra: false });
    for (const altro of [bice, anna]) expect(await diBea(altro)).not.toHaveProperty('exlibris');

    await bea.archivio.cambiaExLibris({ mostra: true });
    await giro(bea, bice, dino, anna);
    for (const chi of [bice, anna]) {
      expect((await diBea(chi))?.exlibris).toEqual({ disegno: 'alba', mostra: true });
    }
    // Per chi non è un amico non c'è nulla, nemmeno che esistano.
    expect((await diBea(dino))?.nome).toBe('Bea');
    expect(await diBea(dino)).not.toHaveProperty('cinque');
    expect(await diBea(dino)).not.toHaveProperty('exlibris');
    await bice.archivio.decidiAmicizia('bea', false);
    expect(await diBea(bice)).not.toHaveProperty('cinque');
  });

  it('con chi gestisce l’amicizia non si toglie né si rifiuta', async () => {
    const bea = await entra('Bea');
    await bea.archivio.decidiAmicizia('anna', false);
    await giro(bea, anna);
    expect(await bea.amici()).toEqual(['anna']);
    expect(await anna.amici()).toEqual(['bea']);
  });

  it('chi non è amico non scarica copertine, nemmeno chiedendole', async () => {
    const [bea, dino] = [await entra('Bea'), await entra('Dino')];
    const libro = await conLibro(bea, 'Suo', 1);
    await giro(bea, dino);
    finto.richieste.length = 0;
    expect(await dino.servizio.copertina(libro.id)).toBeNull();
    expect(finto.richieste).toEqual([]);
    expect(await bea.servizio.copertina(libro.id)).not.toBeNull();
  });

  it('finita l’amicizia le copertine scaricate spariscono da tutti e due, le copie restano', async () => {
    const [bea, dino] = [await entra('Bea'), await entra('Dino')];
    const [diBea, diDino] = [await conLibro(bea, 'Di Bea', 1), await conLibro(dino, 'Di Dino', 2)];
    await diventanoAmici(bea, dino);
    expect(await bea.servizio.copertina(diDino.id)).not.toBeNull();
    expect(await dino.servizio.copertina(diBea.id)).not.toBeNull();
    const copia = await dino.archivio.copiaLibro(diBea.id, { stato: 'letto' });
    await giro(dino, bea);

    await bea.archivio.decidiAmicizia('dino', false);
    // Subito qui, e dall'altra parte appena si aggiorna.
    expect(await bea.archivio.leggiCopertina(diDino.id)).toBeNull();
    expect(await bea.titoli()).toEqual(['Di Bea']);
    await giro(bea, dino);
    expect(await dino.archivio.leggiCopertina(diBea.id)).toBeNull();
    expect(await dino.servizio.copertina(diBea.id)).toBeNull();
    expect(await dino.titoli()).toEqual(['Di Bea', 'Di Dino']);
    expect((await dino.miei()).map(({ id }) => id)).toContain(copia.libro.id);
    expect(await dino.servizio.copertina(copia.libro.id)).not.toBeNull();
    expect((await dino.visibili.relazioni()).get('bea')).toBe('nessuna');
  });
});

describe('chi gestisce', () => {
  it('lo scrive la sua app, e resta quando cambia la chiave', async () => {
    expect(circolo().gestisce).toBe('anna');
    const nuova = finto.invita({ login: 'circolo-bot' }, 'b');
    await anna.servizio.rinnovaChiave(nuova, SCADENZA);
    expect(circolo()).toMatchObject({ gestisce: 'anna', rinnovi: [{}] });
  });

  /** Com'è oggi nella repository, prima di questa versione. */
  const senzaGestore = () => {
    const { gestisce: _, ...prima } = circolo();
    finto.scriviAMano({ [FILE_CIRCOLO]: `${JSON.stringify(prima, null, 2)}\n` });
  };

  it('aggiornata l’app, chi ha la chiave lo aggiunge da sé; gli altri no', async () => {
    const bea = await entra('Bea');
    senzaGestore();
    await bea.servizio.sincronizza();
    expect(circolo().gestisce).toBeNull();
    await anna.servizio.sincronizza();
    expect(circolo().gestisce).toBe('anna');
    await bea.servizio.sincronizza();
    expect(bea.stato.circolo?.gestisce).toBe('anna');
  });

  it('è uno solo: un altro dispositivo con la chiave non prende il suo posto', async () => {
    const altra = new Telefono(finto);
    await altra.servizio.collega(finto.invita({ login: 'zoe' }));
    await altra.servizio.impostaChiave(chiave, SCADENZA);
    expect(altra.stato.chiave).not.toBeNull();
    expect(circolo().gestisce).toBe('anna');
  });

  it('lo si rilegge se una versione vecchia aveva conservato il file senza capirlo', async () => {
    const bea = await entra('Bea');
    await bea.deposito.transazione('scrittura', async (t) => {
      const riga = await t.meta.leggi('sync');
      const valore = structuredClone(riga?.valore) as { circolo: { dati: object } };
      delete (valore.circolo.dati as { gestisce?: string }).gestisce;
      await t.meta.scrivi({ id: 'sync', valore });
    });
    // Anche se nessuno ha più scritto nulla.
    await bea.servizio.sincronizza();
    expect(bea.stato.circolo?.gestisce).toBe('anna');
    expect(await bea.amici()).toEqual(['anna']);
  });

  it('l’invito ne porta il nome, e chi entra così non deve rileggerlo', async () => {
    const { id } = await anna.servizio.invita('Bea');
    const codice = await anna.servizio.invitoPer(id, 'Bea');
    expect(leggiInvito(codice ?? '')?.gestore).toBe('Anna');
    const bea = new Telefono(finto);
    await bea.entra(codice);
    expect(await bea.archivio.leggiMeta(DETTO_GESTORE, dettoGestore)).toEqual({
      io: 'bea',
      gestisce: null,
    });
    // Anche dall'invito che Bea si prepara per un altro suo dispositivo.
    expect(leggiInvito((await bea.servizio.mioInvito()) ?? '')?.gestore).toBe('Anna');
  });
});

describe('chi c’era già', () => {
  /** Un profilo scritto dalla versione di oggi, senza `amicizie`. */
  const profiloVecchio = (id: string, dispositivi: string[]) =>
    scriviJson('utenti', { ...creaUtente(id, id), dispositivi });
  /** Un link già mandato: l'invito nel formato di prima. */
  const linkVecchio = (id: string) => {
    const parti = [1, chiave, id, id];
    const somma = sha1(new TextEncoder().encode(JSON.stringify(parti))).slice(0, 8);
    return inBase64url(new TextEncoder().encode(JSON.stringify([...parti, somma])));
  };
  /** Dalla versione di oggi alla nuova: lo stesso dispositivo, che era già entrato. */
  async function eraQui(id: string) {
    const telefono = new Telefono(finto);
    await telefono.archivio.scriviMeta('dispositivo', id.padEnd(8, '0').replace(/[^0-9a-f]/g, '0'));
    await telefono.entra(linkVecchio(id));
    return telefono;
  }

  it('resta amico di tutti, in qualunque ordine si aggiorni', async () => {
    const LORO = ['bea', 'dino', 'elio'];
    for (const ordine of [LORO, ['elio', 'bea', 'dino'], ['dino', 'elio', 'bea']]) {
      finto.scriviAMano(
        Object.fromEntries(
          LORO.map((id) => [`utenti/${id}.json`, profiloVecchio(id, ['00000000-1111'])]),
        ),
      );
      const arrivati: Telefono[] = [];
      for (const id of ordine) {
        arrivati.push(await eraQui(id));
        for (const uno of arrivati) {
          await uno.servizio.sincronizza();
          const altri = LORO.filter((login) => login !== uno.stato.io);
          expect(await uno.amici()).toEqual(['anna', ...altri]);
        }
      }
      for (const id of LORO) expect(profilo(id).amicizie).toEqual({ diPrima: true, verso: {} });
    }
  });

  it('chi ha un proprio token e nessun libro resta amico anche dopo averli tolti tutti', async () => {
    finto.scriviAMano({
      'utenti/bea.json': profiloVecchio('bea', ['00000000-1111']),
      'utenti/zoe.json': profiloVecchio('zoe', []),
    });
    const zoe = new Telefono(finto);
    await zoe.servizio.collega(finto.invita({ login: 'zoe' }));
    await zoe.servizio.sincronizza();
    expect(profilo('zoe').amicizie).toEqual({ diPrima: true, verso: {} });
    expect(await zoe.amici()).toEqual(['anna', 'bea']);
  });

  it('un invito di prima, aperto ora, fa entrare una persona nuova', async () => {
    finto.scriviAMano({
      'utenti/bea.json': profiloVecchio('bea', ['00000000-1111']),
      'utenti/dino.json': profiloVecchio('dino', []),
    });
    const bea = await eraQui('bea');
    // Prima ancora che entri, per Bea è una persona qualsiasi.
    expect((await bea.visibili.relazioni()).get('dino')).toBe('nessuna');
    const dino = new Telefono(finto);
    await dino.entra(linkVecchio('dino'));
    await giro(dino, bea, anna);
    expect(await dino.amici()).toEqual(['anna']);
    expect(await bea.amici()).toEqual(['anna']);
    expect(await anna.amici()).toEqual(['bea', 'dino']);
    expect(profilo('dino').amicizie).toMatchObject({ diPrima: false, verso: { anna: {} } });
    // Il link non diceva chi gestisce: lo dirà l'app, alla prima apertura.
    expect(await dino.archivio.leggiMeta(DETTO_GESTORE, dettoGestore)).toBeNull();
  });
});
