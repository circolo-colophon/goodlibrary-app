import { beforeEach, describe, expect, it, vi } from 'vitest';
import { esporta } from '../archivio/copia';
import { creaLettura, creaLibro, creaUtente } from '../dominio/crea';
import type { Utente } from '../dominio/schemi';
import { descrivi } from '../ui/IndicatoreSync';
import { impronta } from './chiave';
import { type Circolo, FILE_CIRCOLO, leggiCircolo, nuovaPersona, passaggio } from './circolo';
import { GitHubFinto } from './githubFinto';
import { leggiInvito } from './invito';
import { Servizio } from './servizio';
import { Telefono } from './telefonoDiProva';

vi.mock('../ui/dati', () => ({ useSync: () => {} }));

const SCADENZA = '2027-12-29';
const SERVIZIO = 'circolo-bot';

let finto: GitHubFinto;
let anna: Telefono;
let chiave: string;
const nuovaChiave = (segno: string) => finto.invita({ login: SERVIZIO }, segno);
const circolo = (): Circolo => leggiCircolo(finto.file[FILE_CIRCOLO] ?? '');
const profilo = (id: string) => JSON.parse(finto.file[`utenti/${id}.json`] ?? 'null') as Utente;
/** Invita e fa entrare una persona. */
async function entra(nome: string) {
  const { id } = await anna.servizio.invita(nome);
  const telefono = new Telefono(finto);
  await telefono.entra(await anna.servizio.invitoPer(id, nome));
  await anna.servizio.sincronizza();
  return telefono;
}

beforeEach(async () => {
  finto = new GitHubFinto();
  anna = new Telefono(finto);
  await anna.servizio.collega(finto.invita({ login: 'anna', name: 'Anna' }));
  await anna.servizio.sincronizza();
  chiave = nuovaChiave('a');
  await anna.servizio.impostaChiave(chiave, SCADENZA);
});

describe('identità', () => {
  it('chi entra è chi dice l’invito: libreria vuota, poi tutto sotto il suo nome', async () => {
    await anna.archivio.salva('libri', creaLibro({ titolo: 'Di Anna' }, 'anna'));
    await anna.servizio.sincronizza();
    const marco = await entra('Marco Rossi');
    expect(marco.stato).toMatchObject({
      io: 'marco-rossi',
      login: 'marco-rossi',
      tramite: 'invito',
      errore: null,
    });
    expect(await marco.miei()).toEqual([]);
    expect((await marco.archivio.elenca('libri')).dati).toHaveLength(1);

    const libro = creaLibro({ titolo: 'Alba' }, 'marco-rossi');
    const lettura = creaLettura({ libroId: libro.id, utente: 'marco-rossi', stato: 'letto' });
    await marco.archivio.salva('libri', libro);
    await marco.archivio.salva('letture', lettura);
    await marco.servizio.sincronizza();
    expect(finto.file).toHaveProperty([`letture/marco-rossi/${lettura.id}.json`]);
    expect(finto.firme.at(-1)).toEqual({
      name: 'Marco Rossi',
      email: 'marco-rossi@goodlibrary.invalid',
    });
    // Con il proprio token firma GitHub, come prima.
    expect(finto.firme[0]).toBeNull();
    // L'account di servizio non diventa mai una persona.
    expect(Object.keys(finto.file).join()).not.toContain(SERVIZIO);
  });

  it('cambiando nome cambia anche la firma, senza segni che git non ammette', async () => {
    const marco = await entra('Marco');
    await marco.archivio.cambiaNome('Marco <il lettore>');
    await marco.servizio.sincronizza();
    expect(finto.firme.at(-1)?.name).toBe('Marco il lettore');
    expect(profilo('marco').nome).toBe('Marco <il lettore>');
  });

  it('la chiave da sola non è un’identità, e non lascia tracce', async () => {
    const altro = new Telefono(finto);
    await expect(altro.servizio.collega(chiave)).rejects.toMatchObject({ motivo: 'serve-invito' });
    expect(altro.stato).toMatchObject({ login: null, io: null });
    expect(await altro.token()).toBeUndefined();
  });

  it('una chiave che non vale non fa entrare, e chi era già dentro lo resta', async () => {
    const marco = await entra('Marco');
    const falsa = `github_pat_${'z'.repeat(40)}`;
    const collega = marco.servizio.collega({
      token: falsa,
      id: 'marco',
      nome: 'Marco',
      gestore: null,
    });
    await expect(collega).rejects.toMatchObject({ motivo: 'token-errato' });
    expect(await marco.token()).toBe(chiave);
  });

  it('chi usa il proprio token non cambia nulla, neanche con un accesso di prima', async () => {
    // Come lo ha scritto la versione precedente, senza `tramite`.
    const token = await anna.token();
    await anna.archivio.scriviMeta('accesso', { token, login: 'anna', nome: 'Anna' });
    await anna.archivio.salva('libri', creaLibro({ titolo: 'Ancora qui' }, 'anna'));
    await anna.servizio.sincronizza();
    expect(anna.stato).toMatchObject({ tramite: 'token', login: 'anna', errore: null });
    expect(await anna.miei()).toHaveLength(1);
    expect(profilo('anna').dispositivi).toEqual([]);
  });

  it('le modifiche in sospeso si contano anche dopo essere usciti', async () => {
    const marco = await entra('Marco');
    expect(await marco.servizio.inSospeso()).toBe(0);
    await marco.archivio.salva('libri', creaLibro({ titolo: 'Non inviato' }, 'marco'));
    await marco.servizio.scollega();
    expect(marco.stato.conteggi.daInviare).toBe(0);
    expect(await marco.servizio.inSospeso()).toBe(1);
  });
});

describe('invitare', () => {
  it('ogni nome ha un id libero, e i profili che esistono non si toccano', async () => {
    // Nel proprio profilo chi invita scrive solo l'amicizia con chi arriva.
    const { 'utenti/anna.json': _, ...prima } = finto.file;
    const ids = [];
    for (const nome of ['Marco', 'marco', 'Anna', 'Circolo Bot', '李雷', '李雷']) {
      ids.push((await anna.servizio.invita(nome)).id);
    }
    expect(ids).toEqual(['marco', 'marco-2', 'anna-2', 'circolo-bot-2', 'amico', 'amico-2']);
    expect(finto.file).toMatchObject(prima);
    expect(profilo('marco-2')).toMatchObject({ login: 'marco-2', nome: 'marco' });
  });

  it('due inviti con lo stesso nome nello stesso momento danno due persone', async () => {
    const altra = new Telefono(finto);
    await altra.servizio.collega(finto.invita({ login: 'anna' }));
    await altra.servizio.sincronizza();
    await altra.servizio.impostaChiave(chiave, SCADENZA);
    const creati = await Promise.all([
      anna.servizio.invita('Marco'),
      altra.servizio.invita('Marco'),
    ]);
    expect(creati.map(({ id }) => id).sort()).toEqual(['marco', 'marco-2']);
    expect([profilo('marco').login, profilo('marco-2').login]).toEqual(['marco', 'marco-2']);
  });

  it('trova chi ha già quel nome, anche invitato da un altro dispositivo', async () => {
    const computer = new Telefono(finto);
    await computer.servizio.collega(finto.invita({ login: 'anna' }));
    await computer.servizio.impostaChiave(chiave, SCADENZA);
    await computer.servizio.invita('Marco');
    await computer.servizio.invita('李雷');
    const id = async (nome: string) => (await anna.servizio.omonimi(nome)).map((u) => u.login);
    expect(await id('  MARCO ')).toEqual(['marco']);
    expect(await id('李雷')).toEqual(['amico']);
    expect(await id('王芳')).toEqual([]);
    expect(await id('Marco Rossi')).toEqual([]);
    expect(await id('Anna')).toEqual(['anna']);
    anna.inRete = false;
    await expect(anna.servizio.omonimi('Marco')).rejects.toThrow('non è raggiungibile');
  });

  it('un invito annullato sparisce, la chiave resta e il suo id non si riusa', async () => {
    await entra('Bea');
    const { id } = await anna.servizio.invita('Marco');
    const vecchio = await anna.servizio.invitoPer(id, 'Marco');
    const prima = { ...finto.file };
    await anna.servizio.annullaInvito(id);
    const { 'utenti/marco.json': tolto, [FILE_CIRCOLO]: comune, ...resto } = prima;
    expect(tolto).toBeDefined();
    const { [FILE_CIRCOLO]: ora, ...restoOra } = finto.file;
    expect(restoOra).toEqual(resto);
    expect(JSON.parse(ora ?? '')).toEqual({ ...JSON.parse(comune ?? ''), annullati: ['marco'] });
    expect(await anna.servizio.omonimi('Marco')).toEqual([]);
    // Il nuovo Marco non condivide l'identità con chi ha ancora il vecchio link.
    expect((await anna.servizio.invita('Marco')).id).toBe('marco-2');
    await anna.servizio.rinnovaChiave(nuovaChiave('b'), SCADENZA);
    expect(circolo().annullati).toEqual(['marco']);

    // Come avvisa la schermata, il vecchio link funziona ancora.
    const marco = new Telefono(finto);
    await marco.entra(vecchio);
    expect(marco.stato).toMatchObject({ io: 'marco', errore: null });
    expect(profilo('marco').dispositivi).toHaveLength(1);
    await anna.servizio.rimuovi('bea', nuovaChiave('c'), SCADENZA);
    expect(circolo().annullati).toEqual(['marco']);
  });

  it('chi è già entrato non si annulla, nemmeno se è successo in questo momento', async () => {
    const { id } = await anna.servizio.invita('Marco');
    const codice = await anna.servizio.invitoPer(id, 'Marco');
    const marco = new Telefono(finto);
    // Entra dopo che Anna ha letto i dati, un attimo prima che scriva.
    let fatto = false;
    const fetch = finto.fetch;
    const lenta = new Servizio(anna.deposito, {
      attendi: async () => {},
      fetch: async (r) => {
        if (!fatto && r.method === 'POST' && r.url.endsWith('/git/commits')) {
          fatto = true;
          await marco.entra(codice);
        }
        return fetch(r);
      },
    });
    await lenta.collega((await anna.token()) ?? '');
    await expect(lenta.annullaInvito(id)).rejects.toThrow('già stato usato');
    expect(fatto).toBe(true);
    expect(profilo('marco').dispositivi).toHaveLength(1);
    expect(circolo().annullati).toEqual([]);
    await expect(anna.servizio.annullaInvito('anna')).rejects.toThrow('già stato usato');
  });

  it('un nome lungo resta un id valido', () => {
    const nome = 'Maria Vittoria Benedetta Clementina';
    const { login } = nuovaPersona(nome, new Set(), 'anna');
    expect(login).toBe('maria-vittoria-benedetta-cleme');
    expect(nuovaPersona(nome, new Set([login]), 'anna').login).toBe(`${login}-2`);
  });

  it('un altro dispositivo entra con il proprio invito', async () => {
    const marco = await entra('Marco');
    const tablet = new Telefono(finto);
    await tablet.entra(await marco.servizio.mioInvito());
    expect(tablet.stato.io).toBe('marco');
    expect(profilo('marco').dispositivi).toHaveLength(2);
    // Anche chi amministra può passare così dal token a un invito.
    expect(leggiInvito((await anna.servizio.mioInvito()) ?? '')).toMatchObject({ id: 'anna' });
  });

  it('un nome lunghissimo o con spazi dà lo stesso un invito valido', async () => {
    for (const nome of ['  Marco  ', 'x'.repeat(200), `${'y'.repeat(39)} z`, '   ']) {
      const letto = leggiInvito((await anna.servizio.invitoPer('marco', nome)) ?? '');
      expect(letto?.id).toBe('marco');
    }
  });

  it('chi non amministra non ha inviti da dare', async () => {
    const marco = await entra('Marco');
    expect(marco.stato.chiave).toBeNull();
    expect(await marco.servizio.invitoPer('altro', 'Altro')).toBeNull();
  });
});

describe('la prima chiave', () => {
  it('deve essere dell’account di servizio, non di una persona', async () => {
    const sua = finto.invita({ login: 'anna' }, 'p');
    await expect(anna.servizio.impostaChiave(sua, SCADENZA)).rejects.toMatchObject({
      motivo: 'chiave-personale',
    });
    finto.scriviAMano({ 'utenti/bea.json': JSON.stringify(creaUtente('bea')) });
    await anna.servizio.sincronizza();
    const diBea = finto.invita({ login: 'bea' });
    await expect(anna.servizio.rinnovaChiave(diBea, SCADENZA)).rejects.toMatchObject({
      motivo: 'chiave-personale',
    });
  });

  it('se non può scrivere o non è approvata non cambia nulla', async () => {
    const prima = finto.file[FILE_CIRCOLO];
    for (const [accesso, motivo] of [
      ['lettura', 'permesso'],
      ['nessuno', 'non-visibile'],
    ] as const) {
      const debole = finto.invita({ login: SERVIZIO, accesso }, accesso === 'lettura' ? 'l' : 'n');
      await expect(anna.servizio.rinnovaChiave(debole, SCADENZA)).rejects.toMatchObject({ motivo });
    }
    expect(finto.file[FILE_CIRCOLO]).toBe(prima);
  });

  it('su un altro dispositivo la stessa chiave va bene, una diversa va confermata', async () => {
    const computer = new Telefono(finto);
    await computer.servizio.collega(finto.invita({ login: 'anna' }));
    const prima = finto.file[FILE_CIRCOLO];
    await computer.servizio.impostaChiave(chiave, SCADENZA);
    expect(finto.file[FILE_CIRCOLO]).toBe(prima);
    const altra = nuovaChiave('b');
    const senza = new Telefono(finto);
    await senza.servizio.collega(finto.invita({ login: 'anna' }));
    await expect(senza.servizio.impostaChiave(altra, SCADENZA)).rejects.toMatchObject({
      motivo: 'chiave-diversa',
    });
    await senza.servizio.impostaChiave(altra, SCADENZA, { nuova: true });
    expect(circolo()).toMatchObject({ impronta: await impronta(altra), rinnovi: [] });
  });

  it('se un giorno GitHub lascia leggere la scadenza vale quella', async () => {
    const altra = nuovaChiave('b');
    const fetch = finto.fetch;
    const conScadenza = new Servizio(anna.deposito, {
      attendi: async () => {},
      fetch: async (r) => {
        const risposta = await fetch(r);
        risposta.headers.set('github-authentication-token-expiration', '2027-03-04 10:00:00 UTC');
        return risposta;
      },
    });
    await conScadenza.sincronizza();
    await conScadenza.collega((await anna.token()) ?? '');
    await conScadenza.rinnovaChiave(altra, SCADENZA);
    expect(conScadenza.leggiStato().chiave?.scadenza).toBe('2027-03-04');
  });

  it('l’avviso di scadenza lo vede solo chi amministra, da 30 giorni prima', async () => {
    const marco = await entra('Marco');
    const testo = (telefono: Telefono) => descrivi(telefono.stato).testo;
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime('2027-11-28T12:00:00Z');
      expect(testo(anna)).toBe('Aggiornato');
      vi.setSystemTime('2027-11-29T12:00:00Z');
      expect(testo(anna)).toBe('Chiave da rinnovare');
      expect(testo(marco)).toBe('Aggiornato');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('rinnovo', () => {
  it('due dispositivi passano da soli, un terzo rimasto indietro riceve il messaggio giusto', async () => {
    const [marco, bea, carlo] = [await entra('Marco'), await entra('Bea'), await entra('Carlo')];
    carlo.inRete = false;
    await carlo.archivio.salva('libri', creaLibro({ titolo: 'Scritto offline' }, 'carlo'));
    const nuova = nuovaChiave('b');
    await anna.servizio.rinnovaChiave(nuova, '2028-12-28');
    const stati = () => ['marco', 'bea', 'carlo'].map((id) => passaggio(profilo(id), circolo()));
    expect(stati()).toEqual(['passa', 'passa', 'passa']);

    for (const telefono of [marco, bea]) {
      await telefono.servizio.sincronizza();
      expect(await telefono.token()).toBe(nuova);
      expect(telefono.stato).toMatchObject({ errore: null, conteggi: { daInviare: 0 } });
    }
    expect(stati()).toEqual(['dentro', 'dentro', 'passa']);
    expect(anna.stato.chiave).toEqual({ scadenza: '2028-12-28', daEliminare: true });
    await anna.servizio.vecchiaEliminata();
    expect(anna.stato.chiave?.daEliminare).toBe(false);

    finto.persone.delete(chiave);
    carlo.inRete = true;
    await carlo.servizio.sincronizza();
    expect(carlo.stato.errore?.testo).toMatch(/^Il tuo invito non vale più\. Chiedine uno nuovo/);
    expect(carlo.stato.errore?.testo).not.toMatch(/GitHub|token/);
    expect(await carlo.miei()).toHaveLength(1);
    // Con un link nuovo riprende da dove era.
    await carlo.entra(await anna.servizio.invitoPer('carlo', 'Carlo'));
    expect(carlo.stato).toMatchObject({ errore: null, conteggi: { daInviare: 0 } });
    expect(Object.keys(finto.file).join()).toContain('scritto-offline');
    expect(stati()).toEqual(['dentro', 'dentro', 'dentro']);
  });

  it('chi ha saltato un rinnovo arriva all’ultima chiave', async () => {
    const marco = await entra('Marco');
    await anna.servizio.rinnovaChiave(nuovaChiave('b'), SCADENZA);
    const ultima = nuovaChiave('c');
    await anna.servizio.rinnovaChiave(ultima, SCADENZA);
    await marco.servizio.sincronizza();
    expect(await marco.token()).toBe(ultima);
  });

  it('se la nuova non funziona ancora si resta con la vecchia e si ritenta', async () => {
    const marco = await entra('Marco');
    const nuova = nuovaChiave('b');
    await anna.servizio.rinnovaChiave(nuova, SCADENZA);
    const persona = finto.persone.get(nuova);
    finto.persone.delete(nuova);
    await marco.servizio.sincronizza();
    expect(await marco.token()).toBe(chiave);
    expect(marco.stato.errore).toBeNull();
    if (persona) finto.persone.set(nuova, persona);
    await marco.servizio.sincronizza();
    expect(await marco.token()).toBe(nuova);
  });

  it('chi aveva già ricevuto il rinnovo lo usa anche se la vecchia non vale più', async () => {
    const marco = await entra('Marco');
    const nuova = nuovaChiave('b');
    await anna.servizio.rinnovaChiave(nuova, SCADENZA);
    const persona = finto.persone.get(nuova);
    finto.persone.delete(nuova);
    await marco.servizio.sincronizza();
    if (persona) finto.persone.set(nuova, persona);
    finto.persone.delete(chiave);
    await marco.servizio.sincronizza();
    expect(marco.stato.errore).toBeNull();
    expect(await marco.token()).toBe(nuova);
  });

  it('l’altro dispositivo di chi amministra riceve la chiave nuova con la scadenza', async () => {
    const computer = new Telefono(finto);
    await computer.servizio.collega(finto.invita({ login: 'anna' }));
    await computer.servizio.impostaChiave(chiave, SCADENZA);
    await anna.servizio.rinnovaChiave(nuovaChiave('b'), '2028-01-01');
    await computer.servizio.sincronizza();
    expect(computer.stato.chiave).toEqual({ scadenza: '2028-01-01', daEliminare: false });
    expect(await computer.servizio.invitoPer('x', 'X')).toBe(
      await anna.servizio.invitoPer('x', 'X'),
    );
  });

  it('la stessa chiave non è un rinnovo', async () => {
    await expect(anna.servizio.rinnovaChiave(chiave, SCADENZA)).rejects.toMatchObject({
      motivo: 'chiave-uguale',
    });
  });

  it('il file nella repository non contiene nessuna chiave in chiaro', async () => {
    const nuova = nuovaChiave('b');
    await anna.servizio.rinnovaChiave(nuova, SCADENZA);
    const scritto = finto.file[FILE_CIRCOLO] ?? '';
    expect(circolo().rinnovi).toHaveLength(1);
    for (const segreto of [chiave, nuova]) {
      expect(scritto).not.toContain(segreto);
      expect(scritto).not.toContain(btoa(segreto).slice(4, 40));
    }
    expect(scritto).not.toContain('github_pat_');
  });
});

describe('togliere l’accesso', () => {
  it('chi esce non trova la chiave nuova; i suoi libri restano; gli altri usano un link nuovo', async () => {
    const [marco, bea] = [await entra('Marco'), await entra('Bea')];
    await marco.archivio.salva('libri', creaLibro({ titolo: 'Di Marco' }, 'marco'));
    await marco.servizio.sincronizza();
    // Anche dopo un rinnovo: quello che c'era prima sparisce dal file.
    await anna.servizio.rinnovaChiave(nuovaChiave('b'), SCADENZA);
    await marco.servizio.sincronizza();
    const profiloPrima = finto.file['utenti/marco.json'];
    const nuova = nuovaChiave('c');
    await anna.servizio.rimuovi('marco', nuova, SCADENZA);
    expect(circolo()).toMatchObject({ usciti: ['marco'], rinnovi: [] });
    expect(finto.file['utenti/marco.json']).toBe(profiloPrima);
    expect(Object.keys(finto.file).join()).toContain('di-marco');

    await marco.servizio.sincronizza();
    expect(await marco.token()).not.toBe(nuova);
    expect(passaggio(profilo('bea'), circolo())).toBe('link');
    finto.persone.delete((await marco.token()) ?? '');
    finto.persone.delete(chiave);
    await marco.servizio.sincronizza();
    expect(marco.stato.errore?.motivo).toBe('token-errato');
    await bea.entra(await anna.servizio.invitoPer('bea', 'Bea'));
    expect(bea.stato).toMatchObject({ errore: null, circolo: { usciti: ['marco'] } });

    // Un omonimo non prende il suo posto, e chi torna ritrova i suoi libri.
    expect((await anna.servizio.invita('Marco')).id).toBe('marco-2');
    await anna.servizio.riammetti('marco');
    expect(circolo().usciti).toEqual([]);
    await marco.entra(await anna.servizio.invitoPer('marco', 'Marco'));
    expect(await marco.miei()).toHaveLength(1);
  });

  it('serve una chiave diversa, e non si toglie sé stessi', async () => {
    await entra('Marco');
    await expect(anna.servizio.rimuovi('marco', chiave, SCADENZA)).rejects.toMatchObject({
      motivo: 'chiave-uguale',
    });
    await expect(anna.servizio.rimuovi('anna', nuovaChiave('b'), SCADENZA)).rejects.toThrow(
      'te stesso',
    );
    expect(circolo().usciti).toEqual([]);
  });

  it('chi amministra con un invito passa subito alla chiave nuova', async () => {
    const marco = await entra('Marco');
    await entra('Bea');
    await marco.servizio.impostaChiave(chiave, SCADENZA);
    const nuova = nuovaChiave('b');
    await marco.servizio.rimuovi('bea', nuova, SCADENZA);
    expect(await marco.token()).toBe(nuova);
    expect(marco.stato.errore).toBeNull();
    expect(passaggio(profilo('marco'), circolo())).toBe('dentro');
  });
});

it('la chiave non finisce in stato, errori, esportazioni, richieste o file', async () => {
  const marco = await entra('Marco');
  await marco.archivio.salva('libri', creaLibro({ titolo: 'Alba' }, 'marco'));
  await marco.servizio.sincronizza();
  const nuova = nuovaChiave('b');
  await anna.servizio.rinnovaChiave(nuova, SCADENZA);
  await marco.servizio.sincronizza();
  finto.persone.clear();
  await marco.servizio.sincronizza();
  const errore = await anna.servizio.rinnovaChiave(nuovaChiave('d'), SCADENZA).catch((e) => e);
  const testi = [
    JSON.stringify([marco.stato, anna.stato]),
    `${errore.message}${errore.stack}${JSON.stringify(errore)}`,
    ...finto.traffico,
    ...Object.values(finto.file),
    ...finto.cronologia,
  ];
  for (const telefono of [marco, anna]) {
    const { zip } = await esporta(telefono.archivio);
    testi.push(new TextDecoder('latin1').decode(await zip.arrayBuffer()));
  }
  for (const testo of testi) expect(testo).not.toContain('github_pat_');
});

it('un file del circolo che non si capisce non ferma i libri', async () => {
  const marco = await entra('Marco');
  const buono = finto.file[FILE_CIRCOLO] ?? '';
  for (const rotto of ['{', '{"versione": 2}', buono.replace(SERVIZIO, '../x')]) {
    finto.scriviAMano({ [FILE_CIRCOLO]: rotto });
    await marco.archivio.salva('libri', creaLibro({ titolo: 'Passa lo stesso' }, 'marco'));
    await marco.servizio.sincronizza();
    expect(marco.stato).toMatchObject({ errore: null, conteggi: { daInviare: 0 } });
    expect(marco.stato.scarti).toMatchObject([{ percorso: FILE_CIRCOLO }]);
    await expect(anna.servizio.invita('Altro')).rejects.toThrow();
    expect(finto.file[FILE_CIRCOLO]).toBe(rotto);
  }
});

it('chi si era aggiornato prima che il circolo esistesse lo trova lo stesso', async () => {
  const marco = await entra('Marco');
  await marco.deposito.transazione('scrittura', async (t) => {
    const riga = await t.meta.leggi('sync');
    const { circolo: _, ...vecchio } = (riga?.valore ?? {}) as Record<string, unknown>;
    await t.meta.scrivi({ id: 'sync', valore: vecchio });
  });
  await marco.servizio.sincronizza();
  expect(marco.stato.circolo?.servizio).toBe(SERVIZIO);
});

describe('chi gestisce perde il telefono: i passi dell’Aiuto', () => {
  it.each([
    ['con la chiave sull’altro dispositivo', true],
    ['senza la chiave sull’altro dispositivo', false],
  ])('%s', async (_, conChiave) => {
    // `anna` è il telefono che si perderà: ha il suo token e la chiave.
    const bea = await entra('Bea');
    const tokenDelComputer = finto.invita({ login: 'anna', name: 'Anna' }, 'computer');
    const computer = new Telefono(finto);
    await computer.servizio.collega(tokenDelComputer);
    await computer.servizio.sincronizza();
    if (conChiave) await computer.servizio.impostaChiave(chiave, SCADENZA);

    // Su GitHub si eliminano il token del telefono e la chiave vecchia, prima di crearne una nuova.
    for (const token of finto.persone.keys()) {
      if (token !== tokenDelComputer) finto.persone.delete(token);
    }
    const nuova = nuovaChiave('n');
    if (conChiave) await computer.servizio.rinnovaChiave(nuova, SCADENZA);
    else {
      await expect(computer.servizio.impostaChiave(nuova, SCADENZA)).rejects.toMatchObject({
        motivo: 'chiave-diversa',
      });
      await computer.servizio.impostaChiave(nuova, SCADENZA, { nuova: true });
    }
    expect(circolo().gestisce).toBe('anna');

    // Dal telefono perso non si entra più, e la chiave nuova non ci arriva.
    await anna.servizio.sincronizza();
    expect(anna.stato.errore?.motivo).toBe('token-errato');
    expect(await anna.servizio.invitoPer('bea', 'Bea')).not.toContain(nuova);
    expect(leggiInvito((await anna.servizio.invitoPer('bea', 'Bea')) ?? '')?.token).toBe(chiave);

    // Bea resta fuori finché non apre il link nuovo.
    await bea.servizio.sincronizza();
    expect(bea.stato.errore?.motivo).toBe('token-errato');
    await bea.entra(await computer.servizio.invitoPer('bea', 'Bea'));
    await bea.servizio.sincronizza();
    expect(bea.stato.errore).toBeNull();
  });
});
