import { annoPlausibile } from '../../dominio/date';
import { minuscoloDaTitolo, perConfronto } from '../../dominio/normalizza';
import type { Libro } from '../../dominio/schemi';
import { precompila, ripete, SOGLIA } from '../../estrazione/estrai';
import { leggiIsbn } from '../../estrazione/isbn';
import { leggiPersone } from '../../estrazione/nomi';
import { leggiData, leggiOrdinale } from '../../estrazione/numeri';
import {
  CAMPI_ESTRATTI,
  type CampoLibro,
  type Candidato,
  type Estrazione,
  type TipoFoto,
} from '../../estrazione/tipi';

/** Codice puro: che cosa mostra la scheda di conferma e che cosa se ne ricava. */

type Genere = 'testo' | 'elenco' | 'anno' | 'numero';

const CAMPI = {
  titolo: ['Titolo', 'testo'],
  autori: ['Autori', 'elenco'],
  editore: ['Editore', 'testo'],
  annoEdizione: ['Anno di questa edizione', 'anno'],
  annoPrimaEdizione: ['Anno della prima edizione', 'anno'],
  annoStampa: ['Anno di stampa', 'anno'],
  sottotitolo: ['Sottotitolo', 'testo'],
  curatori: ['Curatori', 'elenco'],
  traduttori: ['Traduttori', 'elenco'],
  collana: ['Collana', 'testo'],
  numeroCollana: ['Numero nella collana', 'testo'],
  edizione: ['Edizione, come stampata', 'testo'],
  ristampa: ['Numero di ristampa', 'numero'],
  titoloOriginale: ['Titolo originale', 'testo'],
  isbn: ['ISBN', 'testo'],
  // Questi non si ricavano dalle foto.
  pagine: ['Pagine', 'numero'],
  generi: ['Generi', 'elenco'],
  altro: ['Altro', 'testo'],
} as const satisfies Partial<Record<keyof Libro, [string, Genere]>>;

export type CampoScheda = keyof typeof CAMPI;
export const CAMPI_SCHEDA = Object.keys(CAMPI) as CampoScheda[];
export const IN_EVIDENZA = CAMPI_SCHEDA.slice(0, 6);
export const DETTAGLI = CAMPI_SCHEDA.slice(6);

export const etichettaDi = (campo: CampoScheda): string => CAMPI[campo][0];
export const genereDi = (campo: CampoScheda): Genere => CAMPI[campo][1];

const estratto = (campo: CampoScheda): CampoLibro | null =>
  CAMPI_ESTRATTI.find((c) => c === campo) ?? null;

/** Le righe di una foto, o del testo incollato, da cui viene un valore. */
export interface Fonte {
  foto: TipoFoto;
  righe: number[];
}

/** Ciò che l'utente ha scritto o scelto al posto del valore proposto. */
export interface Scelta {
  testo: string;
  fonte: Fonte | null;
  /** Viene da un'altra edizione dello stesso libro, non da queste foto. */
  ripreso?: boolean | undefined;
}
export type Scelte = { [C in CampoScheda]?: Scelta | undefined };

/** Nessuno stato dice "sicuro": un valore letto può sempre essere sbagliato. */
export type StatoCampo = 'letto' | 'da-controllare' | 'vuoto' | 'inserito' | 'ripreso';

export interface Alternativa {
  testo: string;
  fonte: Fonte;
}

export interface Vista {
  campo: CampoScheda;
  testo: string;
  stato: StatoCampo;
  fonte: Fonte | null;
  /** Gli altri valori trovati, diversi da quello mostrato. */
  alternative: Alternativa[];
}

export const inTesto = (valore: unknown): string =>
  Array.isArray(valore) ? valore.join(', ') : String(valore ?? '');

const candidati = (estrazione: Estrazione, campo: CampoScheda): Candidato<unknown>[] => {
  const chiave = estratto(campo);
  return (chiave && estrazione[chiave]) ?? [];
};

/** La scheda com'è ora: i valori proposti, tranne dove l'utente ha deciso altro. */
export function componi(estrazione: Estrazione, scelte: Scelte): Vista[] {
  const incerti = new Set<string>(precompila(estrazione).incerti);
  // Correggendo il titolo, un sottotitolo che sembrava dire altro può diventarne una copia.
  const titolo = scelte.titolo?.testo ?? '';
  return CAMPI_SCHEDA.map((campo) => {
    const trovati = candidati(estrazione, campo).filter(
      (c) => campo !== 'sottotitolo' || !ripete(inTesto(c.valore), titolo),
    );
    const tutte = trovati.map((c) => ({
      testo: inTesto(c.valore),
      fonte: { foto: c.prova.foto, righe: c.prova.righe },
    }));
    const primo = trovati[0];
    const proposta = primo && primo.punteggio >= SOGLIA ? tutte[0] : undefined;
    const scelta = scelte[campo];
    const { testo, fonte } = scelta ?? proposta ?? { testo: '', fonte: null };
    let stato: StatoCampo = incerti.has(campo) ? 'da-controllare' : 'letto';
    if (scelta) stato = scelta.ripreso ? 'ripreso' : 'inserito';
    if (!testo.trim()) stato = 'vuoto';
    return {
      campo,
      testo,
      stato,
      fonte: stato === 'vuoto' ? null : fonte,
      alternative: tutte.filter((a) => a.testo !== testo).slice(0, 5),
    };
  });
}

/** Campi che vengono dalle stesse righe di una foto. */
export interface Gruppo {
  fonte: Fonte | null;
  campi: CampoScheda[];
}

/** `parte` sta tutta in righe che si vedono già in `intera`. */
export const compresa = (parte: Fonte, intera: Fonte | null): boolean =>
  parte.foto === intera?.foto && parte.righe.every((r) => intera.righe.includes(r));

/**
 * Mette insieme i campi letti dalle stesse righe, così ogni riga si mostra una volta sola. Vanno
 * passati i valori proposti, non quelli scelti: un campo non deve spostarsi mentre lo si scrive.
 */
export function raggruppa(proposte: Vista[]): Gruppo[] {
  let gruppi: Gruppo[] = [];
  for (const { campo, fonte } of proposte) {
    const vicini = gruppi.filter(
      (g) => g.fonte?.foto === fonte?.foto && g.fonte?.righe.some((r) => fonte?.righe.includes(r)),
    );
    const campi = [...vicini.flatMap((g) => g.campi), campo];
    const righe = [...vicini.flatMap((g) => g.fonte?.righe ?? []), ...(fonte?.righe ?? [])];
    const unito: Gruppo = {
      fonte: fonte && { ...fonte, righe: [...new Set(righe)].sort((a, b) => a - b) },
      campi: CAMPI_SCHEDA.filter((c) => campi.includes(c)),
    };
    const posto = vicini[0] ? gruppi.indexOf(vicini[0]) : gruppi.length;
    gruppi = [...gruppi.slice(0, posto), unito, ...gruppi.slice(posto)].filter(
      (g) => !vicini.includes(g),
    );
  }
  return gruppi;
}

export type Valori = Partial<Pick<Libro, CampoScheda>>;

/** Trasforma i testi nei dati del libro, o dice campo per campo che cosa non va. */
export function interpreta(viste: Pick<Vista, 'campo' | 'testo'>[]): {
  valori: Valori;
  errori: { [C in CampoScheda]?: string };
} {
  const errori: { [C in CampoScheda]?: string } = {};
  const valori: Record<string, unknown> = {};
  for (const { campo, testo: grezzo } of viste) {
    const testo = grezzo.trim();
    const genere = genereDi(campo);
    if (genere === 'elenco') valori[campo] = separa(testo);
    else if (genere === 'testo') valori[campo] = testo || null;
    else {
      const numero = /^\d+$/.test(testo) ? Number(testo) : null;
      valori[campo] = numero;
      if (!testo) continue;
      if (genere === 'anno' && !(numero && annoPlausibile(numero))) {
        errori[campo] = 'Scrivi un anno di quattro cifre, per esempio 1998.';
      } else if (!numero) errori[campo] = 'Scrivi un numero intero maggiore di zero.';
    }
  }
  if (!valori.titolo) errori.titolo = 'Il titolo è obbligatorio.';
  return { valori: valori as Valori, errori };
}

export const separa = (testo: string): string[] =>
  testo
    .split(',')
    .map((voce) => voce.trim())
    .filter(Boolean);

/** Come sta un campo di un libro già salvato, dopo aver letto altre pagine. */
export interface Confronto {
  campo: CampoScheda;
  /** `uguale` anche se non si è letto nulla; `diverso` finché non si sceglie. */
  esito: 'nuovo' | 'uguale' | 'diverso' | 'scelto';
  attuale: string;
  trovato: Alternativa | null;
  /** Ciò che si salverà. */
  testo: string;
}

/**
 * Mette accanto i dati di un libro e quelli letti dalle foto. Un campo vuoto si riempie; uno già
 * scritto non cambia finché l'utente non lo dice.
 */
export function confrontaCon(libro: Libro, estrazione: Estrazione, scelte: Scelte): Confronto[] {
  return componi(estrazione, {}).map(({ campo, testo, fonte }) => {
    const attuale = inTesto(libro[campo]);
    const scelta = scelte[campo];
    const trovato = testo && fonte ? { testo, fonte } : null;
    const base = { campo, attuale, trovato };
    if (!attuale) {
      const nuovo = trovato !== null || scelta !== undefined;
      return { ...base, esito: nuovo ? 'nuovo' : 'uguale', testo: scelta?.testo ?? testo };
    }
    if (!trovato || perConfronto(attuale) === perConfronto(testo)) {
      return { ...base, esito: 'uguale', testo: attuale };
    }
    if (scelta) return { ...base, esito: 'scelto', testo: scelta.testo };
    return { ...base, esito: 'diverso', testo: attuale };
  });
}

/** Il valore di un campo ricavato da righe scelte a mano; `null` se lì non c'è. */
export function daRighe(campo: CampoScheda, testi: string[]): string | null {
  const testo = testi.join(' ').replace(/\s+/g, ' ').trim();
  if (!testo) return null;
  if (campo === 'isbn') return leggiIsbn(testo)?.valore ?? null;
  const genere = genereDi(campo);
  if (genere === 'anno') return leggiData(testo)?.anno.toString() ?? null;
  if (genere === 'numero') {
    for (const parola of testo.split(' ')) {
      const ordinale = leggiOrdinale(parola);
      if (ordinale?.esatto) return String(ordinale.numero);
    }
    return null;
  }
  if (genere === 'elenco') {
    // `Traduzione di Anna Verdi`: prima prova con ciò che segue il ruolo.
    for (const parte of [testo.replace(/^.*?\b(?:di|da|by)\s+/i, ''), testo]) {
      const persone = leggiPersone(parte).map((p) => p.nome);
      if (persone.length) return persone.join(', ');
    }
    return testo;
  }
  return minuscoloDaTitolo(testo);
}

/** I nomi già in libreria che completano ciò che si sta scrivendo. */
export function completa(campo: CampoScheda, testo: string, noti: string[]): string[] {
  const elenco = genereDi(campo) === 'elenco';
  const fatti = elenco ? testo.split(',').slice(0, -1) : [];
  const cercato = perConfronto(elenco ? (testo.split(',').at(-1) ?? '') : testo);
  if (cercato.length < 2) return [];
  const gia = new Set(fatti.map(perConfronto));
  return noti
    .filter((nome) => {
      const chiave = perConfronto(nome);
      return chiave !== cercato && !gia.has(chiave) && ` ${chiave}`.includes(` ${cercato}`);
    })
    .slice(0, 5)
    .map((nome) => [...fatti.map((f) => f.trim()), nome].join(', '));
}

export interface Correzione {
  campo: CampoLibro;
  proposto: string;
  confermato: string;
  /** Dove aveva letto il valore proposto, e con quale regola. Vuoto se non proponeva nulla. */
  foto: TipoFoto | null;
  righe: string[];
  regola: string | null;
  punteggio: number | null;
  /** Il valore giusto era tra le alternative. */
  traLeAlternative: boolean;
}

/** Le differenze tra ciò che l'app proponeva e ciò che l'utente ha confermato. */
export function correzioni(
  estrazione: Estrazione,
  viste: Vista[],
  testiDi: (fonte: Fonte) => string[],
): Correzione[] {
  const proposte = new Map(componi(estrazione, {}).map((v) => [v.campo, v]));
  return viste.flatMap(({ campo, testo, stato }): Correzione[] => {
    const chiave = estratto(campo);
    const proposta = proposte.get(campo);
    const confermato = testo.trim();
    if (!chiave || !proposta || proposta.testo === confermato || stato === 'ripreso') return [];
    const primo = proposta.testo ? candidati(estrazione, campo)[0] : undefined;
    return [
      {
        campo: chiave,
        proposto: proposta.testo,
        confermato,
        foto: proposta.fonte?.foto ?? null,
        righe: proposta.fonte ? testiDi(proposta.fonte) : [],
        regola: primo?.prova.regola ?? null,
        punteggio: primo?.punteggio ?? null,
        traLeAlternative: proposta.alternative.some((a) => a.testo === confermato),
      },
    ];
  });
}
