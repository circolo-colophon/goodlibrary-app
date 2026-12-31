import type { Libro, Utente } from './schemi';
import { eMio } from './stesso';

// Ciò che una persona mette nella sua pagina: i libri che la rappresentano e il suo ex libris. Stanno
// nel profilo, come `cinque: ["id", ...]` ed `exlibris: { disegno, mostra }`. Li vedono solo gli amici
// e chi gestisce: agli altri li toglie `archivio/visibili.ts`.

export const QUANTI_CINQUE = 5;

/** I tre disegni. È un elenco scritto nei profili: aggiungere va bene, togliere o rinominare no. */
export const DISEGNI_EXLIBRIS = {
  nicchia: 'La nicchia',
  alba: 'L’alba',
  timbro: 'Il timbro',
} as const;
export type DisegnoExLibris = keyof typeof DISEGNI_EXLIBRIS;
export const TUTTI_I_DISEGNI = Object.keys(DISEGNI_EXLIBRIS) as DisegnoExLibris[];

export interface ExLibris {
  disegno: DisegnoExLibris;
  /** Se compare nella pagina. Finché non lo si decide, no. */
  mostra: boolean;
}

type Oggetto = Record<string, unknown>;
const oggetto = (valore: unknown): Oggetto =>
  typeof valore === 'object' && valore !== null && !Array.isArray(valore)
    ? (valore as Oggetto)
    : {};

/** Gli id come sono scritti, senza ciò che questa versione non capisce. */
const scritti = (cinque: unknown): string[] =>
  Array.isArray(cinque) ? cinque.filter((id): id is string => typeof id === 'string') : [];

/**
 * I libri che `utente` ha scelto, nel suo ordine. Un libro cancellato o solo desiderato non c'è, e
 * di due doppioni uniti c'è quello rimasto: si decide leggendo, così vale su ogni dispositivo e
 * annullando torna com'era.
 */
export function cinqueDi(
  { login, cinque }: Pick<Utente, 'login' | 'cinque'>,
  libri: Libro[],
  desiderati: ReadonlySet<string>,
): Libro[] {
  const ids = scritti(cinque);
  if (!ids.length) return [];
  const suoi = libri.filter((libro) => eMio(libro, login) && !desiderati.has(libro.id));
  const perId = new Map(suoi.flatMap((libro) => libro.uniti.map((id) => [id, libro] as const)));
  for (const libro of suoi) perId.set(libro.id, libro);
  return [...new Set(ids.flatMap((id) => perId.get(id) ?? []))].slice(0, QUANTI_CINQUE);
}

/** Senza libri il campo non c'è: il profilo torna uguale a com'era prima di sceglierne. */
export function conCinque(utente: Utente, ids: readonly string[]): Utente {
  if (ids.length > QUANTI_CINQUE) throw new Error('Puoi scegliere al massimo cinque libri.');
  if (new Set(ids).size < ids.length) throw new Error('Hai già scelto questo libro.');
  const { cinque: _, ...resto } = utente;
  return ids.length ? { ...resto, cinque: [...ids] } : resto;
}

/** Un disegno che questa versione non conosce non si mostra: sarebbe un altro. */
export function exlibrisDi({ exlibris }: Pick<Utente, 'exlibris'>): ExLibris {
  const { disegno, mostra } = oggetto(exlibris);
  const noto = TUTTI_I_DISEGNI.find((uno) => uno === disegno);
  return {
    disegno: noto ?? 'nicchia',
    mostra: mostra === true && (noto !== undefined || disegno === undefined),
  };
}

/** Cambia ciò che si è toccato. Il resto si conserva, anche se qui non lo si sa leggere. */
export function conExLibris(utente: Utente, parte: Partial<ExLibris>): Utente {
  const { disegno, mostra } = exlibrisDi(utente);
  const grezzo = oggetto(utente.exlibris);
  // Chi lo mostra deve mostrare quello che vede: con un disegno sconosciuto vedrebbe la nicchia.
  const base = 'mostra' in parte ? { ...grezzo, disegno } : { disegno, mostra, ...grezzo };
  return { ...utente, exlibris: { ...base, ...parte } };
}

/** Per chi non è la persona stessa: l'ex libris c'è solo se ha deciso di mostrarlo. */
export function senzaNascosti(utente: Utente): Utente {
  if (exlibrisDi(utente).mostra) return utente;
  const { exlibris: _, ...resto } = utente;
  return resto;
}
