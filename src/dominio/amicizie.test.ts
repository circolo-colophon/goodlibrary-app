import { describe, expect, it } from 'vitest';
import { fondi } from '../sync/fondi';
import { amicoDi, cerchia, decidi, relazione } from './amicizie';
import { creaUtente } from './crea';
import { leggi, leggiJson, scriviJson } from './formato';
import type { Utente } from './schemi';
import { z } from './zod';

const nuovo = (login: string, amici: string[] = []) => creaUtente(login, login, [], amicoDi(amici));
/** Chi usava l'app prima delle amicizie. */
const vecchio = (login: string) =>
  leggi('utenti', { schema: 1, login, nome: login, dispositivi: ['a1-b2'] });

/** Due persone che vedono sempre il profilo aggiornato dell'altra. */
function coppia(a: Utente, b: Utente) {
  const stato = () => [relazione(a, b), relazione(b, a)];
  const passo = (chi: 'a' | 'b', si: boolean) => {
    if (chi === 'a') a = decidi(a, b, si);
    else b = decidi(b, a, si);
    return stato();
  };
  return { stato, a: (si: boolean) => passo('a', si), b: (si: boolean) => passo('b', si) };
}

describe('relazione', () => {
  it('si chiede, si accetta, si toglie e si ricomincia', () => {
    const due = coppia(nuovo('anna'), nuovo('bea'));
    expect(due.stato()).toEqual(['nessuna', 'nessuna']);
    expect(due.a(true)).toEqual(['inviata', 'ricevuta']);
    expect(due.b(true)).toEqual(['amici', 'amici']);
    // Il «sì» di Bea è ancora scritto, ma non è una richiesta nuova; e a lei non sembra di averla fatta.
    expect(due.a(false)).toEqual(['nessuna', 'nessuna']);
    expect(due.b(true)).toEqual(['ricevuta', 'inviata']);
    expect(due.a(true)).toEqual(['amici', 'amici']);
  });

  it('chi è rifiutato non se ne accorge, e può annullare e richiedere', () => {
    const due = coppia(nuovo('anna'), nuovo('bea'));
    due.a(true);
    expect(due.b(false)).toEqual(['inviata', 'nessuna']);
    // Chiedere ancora mentre risulta inviata non cambia nulla: non si insiste per sbaglio.
    expect(due.a(true)).toEqual(['inviata', 'nessuna']);
    expect(due.a(false)).toEqual(['nessuna', 'nessuna']);
    expect(due.a(true)).toEqual(['inviata', 'ricevuta']);
  });

  it('chi ha rifiutato può ripensarci: serve di nuovo il «sì» dell’altro', () => {
    const due = coppia(nuovo('anna'), nuovo('bea'));
    due.a(true);
    due.b(false);
    expect(due.b(true)).toEqual(['ricevuta', 'inviata']);
    expect(due.a(true)).toEqual(['amici', 'amici']);
  });

  it('una richiesta annullata sparisce', () => {
    const due = coppia(nuovo('anna'), nuovo('bea'));
    due.a(true);
    expect(due.a(false)).toEqual(['nessuna', 'nessuna']);
  });

  it('due richieste incrociate prima di sincronizzare: subito amici, anche dopo una rottura', () => {
    let [a, b] = [nuovo('anna'), nuovo('bea')];
    [a, b] = [decidi(a, b, true), decidi(b, a, true)];
    expect(relazione(a, b)).toBe('amici');
    a = decidi(a, b, false);
    [a, b] = [decidi(a, b, true), decidi(b, a, true)];
    expect([relazione(a, b), relazione(b, a)]).toEqual(['amici', 'amici']);
  });

  it('si toglie mentre l’altro, senza saperlo, toglie anche lui', () => {
    let [a, b] = [nuovo('anna', ['bea']), nuovo('bea', ['anna'])];
    expect(relazione(a, b)).toBe('amici');
    [a, b] = [decidi(a, b, false), decidi(b, a, false)];
    expect([relazione(a, b), relazione(b, a)]).toEqual(['nessuna', 'nessuna']);
  });
});

describe('chi c’era già', () => {
  it('è amico di chi c’era già, che abbia aggiornato o no', () => {
    const [a, b] = [vecchio('anna'), vecchio('bea')];
    const aggiornata = { ...a, amicizie: { diPrima: true, verso: {} } };
    for (const lei of [a, aggiornata]) {
      expect([relazione(lei, b), relazione(b, lei)]).toEqual(['amici', 'amici']);
    }
    // Decidere su qualcuno non cambia nulla con gli altri.
    const senzaCarlo = decidi(a, vecchio('carlo'), false);
    expect(senzaCarlo.amicizie).toEqual({
      diPrima: true,
      verso: { carlo: { detto: 'tolta', volta: 1, chiuse: 1 } },
    });
    expect(relazione(vecchio('carlo'), senzaCarlo)).toBe('nessuna');
    expect(relazione(senzaCarlo, b)).toBe('amici');
  });

  it('non è amico di chi arriva dopo, finché non lo dice anche lui', () => {
    const due = coppia(nuovo('dino'), vecchio('anna'));
    expect(due.stato()).toEqual(['nessuna', 'nessuna']);
    expect(due.a(true)).toEqual(['inviata', 'ricevuta']);
    expect(due.b(true)).toEqual(['amici', 'amici']);
  });

  it('un invito vecchio mai usato non conta, finché non si sa che ha dei libri', () => {
    const [invitato, anna] = [creaUtente('dino'), vecchio('anna')];
    expect(relazione(anna, invitato)).toBe('nessuna');
    expect(relazione(anna, invitato, new Set(['dino']))).toBe('amici');
  });
});

describe('cerchia', () => {
  const profili = new Map<string, Utente | null>(
    [nuovo('anna', ['bea']), nuovo('bea', ['anna']), nuovo('carlo'), nuovo('constructor')].map(
      (u) => [u.login, u],
    ),
  );
  const di = (io: string | null, gestisce: string | null = null) =>
    cerchia({ io, gestisce, profili, attivi: new Set() });

  it('vede sé, gli amici e i libri nati qui', () => {
    const { vede } = di('anna');
    expect(['anna', 'bea', 'carlo', 'constructor', null].map(vede)).toEqual([
      true,
      true,
      false,
      false,
      true,
    ]);
    expect(di(null).vede('bea')).toBe(false);
  });

  it('chi amministra vede tutti e tutti lo vedono, anche se hanno detto di no', () => {
    const contro = decidi(nuovo('bea', ['carlo']), nuovo('carlo'), false);
    profili.set('bea', contro);
    expect(['anna', 'bea', 'constructor'].map(di('carlo', 'carlo').vede)).toEqual([
      true,
      true,
      true,
    ]);
    expect(di('bea', 'carlo').relazione('carlo')).toBe('amici');
    expect(di('anna', 'carlo').vede('constructor')).toBe(false);
  });

  it('un profilo che non si sa leggere non mostra nulla', () => {
    profili.set('dora', null);
    expect(di('anna').relazione('dora')).toBe('nessuna');
    // Nemmeno chi ha dei libri ma non ancora un profilo, a metà di uno scaricamento.
    const attivi = new Set(['anna', 'elio']);
    const meta = cerchia({ io: 'anna', gestisce: null, profili, attivi });
    expect(meta.vede('elio')).toBe(false);
  });
});

describe('due dispositivi della stessa persona', () => {
  const base = nuovo('anna', ['bea']);
  const [bea, carlo] = [nuovo('bea', ['anna']), nuovo('carlo', ['anna'])];

  it('decisioni su persone diverse restano tutte e due', () => {
    const { dati, conflitti } = fondi(
      'utenti',
      base,
      decidi(base, bea, false),
      decidi(base, carlo, true),
    );
    expect(conflitti).toEqual([]);
    expect([relazione(dati, bea), relazione(dati, carlo)]).toEqual(['nessuna', 'amici']);
  });

  it('sulla stessa persona vince il «no», da qualunque parte', () => {
    const [si, no] = [decidi(base, carlo, true), decidi(base, carlo, false)];
    for (const [l, r] of [
      [si, no],
      [no, si],
    ] as const) {
      const { dati, conflitti } = fondi('utenti', base, l, r);
      expect(conflitti).toEqual([]);
      expect(relazione(dati, carlo)).toBe('nessuna');
    }
  });

  it('un profilo di prima resta di prima, anche se solo un dispositivo lo ha aggiornato', () => {
    const prima = vecchio('anna');
    const { dati } = fondi('utenti', prima, decidi(prima, carlo, true), { ...prima, nome: 'A' });
    expect(dati).toMatchObject({ nome: 'A', amicizie: { diPrima: true } });
    expect(relazione(dati, vecchio('zoe'))).toBe('amici');
  });

  it('ripristinare una copia vecchia non cambia ciò che si è deciso dopo', () => {
    const dopo = decidi(base, bea, false);
    expect(fondi('utenti', null, base, dopo).dati.amicizie).toEqual(dopo.amicizie);
  });
});

describe('file', () => {
  it('chi non ha il campo resta senza: gli stessi byte di prima', () => {
    const testo = scriviJson('utenti', creaUtente('anna'));
    expect(testo).not.toContain('amicizie');
    expect(scriviJson('utenti', leggiJson('utenti', testo))).toBe(testo);
  });

  it('una versione dell’app che non conosce il campo lo riscrive com’era', () => {
    const conAmici = decidi(vecchio('anna'), nuovo('bea', ['anna']), true);
    // Lo schema pubblicato prima delle amicizie: i campi sconosciuti passano.
    const prima = z.looseObject({ schema: z.number(), login: z.string(), nome: z.string() });
    const riscritto = { ...prima.parse(JSON.parse(scriviJson('utenti', conAmici))), nome: 'Altro' };
    expect(leggi('utenti', riscritto)).toEqual({ ...conAmici, nome: 'Altro' });
  });

  it('un login fuori posto o una parola sconosciuta non passano', () => {
    const con = (verso: unknown) => () =>
      leggi('utenti', { ...creaUtente('anna'), amicizie: { diPrima: false, verso } });
    expect(con({ '../x': { detto: 'si', volta: 1, chiuse: 0 } })).toThrow();
    expect(con({ bea: { detto: 'forse', volta: 1, chiuse: 0 } })).toThrow();
  });
});

// Sequenze casuali: ognuno decide su ciò che vede, e i profili arrivano agli altri in ritardo.

/** Generatore mulberry32. */
function generatore(seme: number): () => number {
  let stato = seme;
  return () => {
    stato = (stato + 0x6d2b79f5) | 0;
    let t = Math.imul(stato ^ (stato >>> 15), 1 | stato);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Una decisione, con quante dell'altro si conoscevano in quel momento. */
interface Detta {
  si: boolean;
  note: number;
}

describe('richieste e risposte in ordine qualsiasi', () => {
  const PERSONE = ['anna', 'bea', 'carlo', 'dino'];
  const DAL = Number(import.meta.env.VITE_DAL ?? 1);
  const SEMI = Number(import.meta.env.VITE_SEMI ?? 300);
  const capitati = { amici: 0, rotture: 0, rifiuti: 0 };

  it('i due lati concordano, e nessuno vede senza il «sì» di entrambi', () => {
    for (let seme = DAL; seme < DAL + SEMI; seme++) prova(seme);
    for (const quanti of Object.values(capitati)) expect(quanti).toBeGreaterThan(SEMI / 10);
  }, 120_000);

  function prova(seme: number) {
    const caso = generatore(seme);
    const scegli = <V>(voci: V[]) => voci[Math.floor(caso() * voci.length)] as V;
    // Anna e Bea usavano l'app da prima; Carlo è entrato con un invito di Anna.
    const iniziali = [
      caso() < 0.5
        ? vecchio('anna')
        : { ...vecchio('anna'), amicizie: { diPrima: true, verso: {} } },
      vecchio('bea'),
      nuovo('carlo'),
      nuovo('dino'),
    ];
    const server = new Map(iniziali.map((u) => [u.login, u]));
    // Anna ha due dispositivi.
    const dispositivi = [...PERSONE, 'anna'].map((io) => ({
      io,
      base: server.get(io) as Utente,
      visti: new Map(server),
    }));
    /** Ciò che ognuno ha deciso verso ciascun altro, e quante decisioni sono già sul server. */
    const dette = new Map<string, Detta[]>();
    const di = (da: string, a: string) => {
      const chiave = `${da}>${a}`;
      const sue = dette.get(chiave) ?? [];
      dette.set(chiave, sue);
      return sue;
    };
    const arrivate = new Map<string, number>();
    const noteA = new Map<(typeof dispositivi)[number], Map<string, number>>();

    const sincronizza = (d: (typeof dispositivi)[number]) => {
      const mio = d.visti.get(d.io) as Utente;
      const { dati, conflitti } = fondi('utenti', d.base, mio, server.get(d.io) as Utente);
      expect(conflitti).toEqual([]);
      server.set(d.io, dati);
      d.base = dati;
      d.visti = new Map(server);
      for (const altro of PERSONE) arrivate.set(`${d.io}>${altro}`, di(d.io, altro).length);
      noteA.set(d, new Map(arrivate));
    };

    for (let passo = 0; passo < 60; passo++) {
      const d = scegli(dispositivi);
      if (caso() < 0.4) {
        sincronizza(d);
        continue;
      }
      const altro = scegli(PERSONE.filter((login) => login !== d.io));
      const [mio, suo] = [d.visti.get(d.io) as Utente, d.visti.get(altro) as Utente];
      const prima = relazione(mio, suo);
      const si = caso() < 0.65;
      const dopo = decidi(mio, suo, si);
      if (dopo === mio) continue;
      d.visti.set(d.io, dopo);
      di(d.io, altro).push({ si, note: noteA.get(d)?.get(`${altro}>${d.io}`) ?? 0 });
      if (prima === 'amici') capitati.rotture++;
      if (prima === 'ricevuta' && !si) capitati.rifiuti++;
      // Chi ha detto di no smette subito di vedere, senza aspettare la rete.
      if (!si) expect(relazione(dopo, suo)).toBe('nessuna');
    }
    for (let giro = 0; giro < 2; giro++) dispositivi.forEach(sincronizza);

    for (const a of PERSONE) {
      for (const b of PERSONE) {
        if (a >= b) continue;
        const [pa, pb] = [server.get(a) as Utente, server.get(b) as Utente];
        const [ab, ba] = [relazione(pa, pb), relazione(pb, pa)];
        const dove = `seme ${seme}, ${a} e ${b}: ${ab}, ${ba}`;
        expect(ab === 'amici', dove).toBe(ba === 'amici');
        // Chi riceve ha davanti qualcuno che aspetta; chi aspetta può essere stato rifiutato.
        if (ab === 'ricevuta') expect(ba, dove).toBe('inviata');
        if (ba === 'ricevuta') expect(ab, dove).toBe('inviata');
        if (ab === 'inviata') expect(['ricevuta', 'nessuna'], dove).toContain(ba);

        const daPrima = [a, b].every((login) => ['anna', 'bea'].includes(login));
        /** L'ultimo «sì» di `da` che l'altro non ha poi respinto conoscendolo. */
        const consenso = (da: string, verso: string) => {
          const [sue, altre] = [di(da, verso), di(verso, da)];
          const ultima = sue.at(-1);
          if (ultima ? !ultima.si : !daPrima) return false;
          return altre.every(({ si, note }) => si || note < sue.length);
        };
        if (ab === 'amici') {
          capitati.amici++;
          for (const [da, verso] of [
            [a, b],
            [b, a],
          ] as const) {
            const sue = di(da, verso);
            // Con due dispositivi l'ordine non è uno solo: basta che un «sì» ci sia stato.
            const detto = daPrima || sue.some(({ si }) => si);
            expect(detto, dove).toBe(true);
            if (da !== 'anna') expect(sue.at(-1)?.si ?? daPrima, dove).toBe(true);
          }
        }
        if (a !== 'anna') {
          expect(ab === 'amici', dove).toBe(consenso(a, b) && consenso(b, a));
        }
      }
    }
  }
});
