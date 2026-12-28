import type { Libro } from '../dominio/schemi';

export type TipoFoto = 'copertina' | 'frontespizio' | 'colophon' | 'finito';

/** Una riga letta dall'OCR (`RigaOcr` va bene così com'è) o incollata, e allora senza posizione. */
export interface RigaIngresso {
  testo: string;
  confidenza?: number;
  /** Da 0 a 1, relativi alla foto. */
  box?: { x: number; y: number; w: number; h: number };
}

/** Per ogni foto le righe lette, oppure un testo semplice. */
export type Pagine = { [T in TipoFoto]?: RigaIngresso[] | string };

/** Ciò che è già in libreria: un nome noto pesa di più e corregge la grafia. */
export interface Noti {
  autori?: string[];
  editori?: string[];
  collane?: string[];
}

/** I campi che si possono ricavare dalle foto. */
export const CAMPI_ESTRATTI = [
  'titolo',
  'sottotitolo',
  'autori',
  'curatori',
  'traduttori',
  'editore',
  'collana',
  'numeroCollana',
  'annoEdizione',
  'annoPrimaEdizione',
  'edizione',
  'ristampa',
  'annoStampa',
  'titoloOriginale',
  'isbn',
] as const satisfies (keyof Libro)[];
export type CampoLibro = (typeof CAMPI_ESTRATTI)[number];

export interface Prova {
  foto: TipoFoto;
  /** Posizione della riga principale nell'elenco ricevuto per quella foto. */
  riga: number;
  /** Tutte le righe usate, compresa la principale: servono a mostrare il ritaglio della foto. */
  righe: number[];
  regola: string;
}

export interface Candidato<T> {
  valore: T;
  /** Da 0 a 1. */
  punteggio: number;
  prova: Prova;
}

type Valore<C extends CampoLibro> = NonNullable<Libro[C]>;
/** Per ogni campo i candidati, dal migliore al peggiore. */
export type Estrazione = { [C in CampoLibro]?: Candidato<Valore<C>>[] };
export type Precompilati = { [C in CampoLibro]?: Valore<C> };
