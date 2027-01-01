import { useMemo, useSyncExternalStore } from 'react';
import { ID_LIBRO, LOGIN } from '../dominio/id';

/** Pages non riscrive gli URL: le pagine stanno dopo il #, es. `#/libri`. */
export const ROTTE = [
  'libri',
  'aggiungi',
  'amici',
  'diario',
  'statistiche',
  'anno',
  'citazioni',
  'impostazioni',
  'conflitti',
  'doppioni',
  'raddrizza',
  'numeri',
  'importa',
  'invito',
  'inviti',
  'aiuto',
  'prova-ocr',
  'prova-sync',
  'prova-libreria',
  'prova-emblemi',
] as const;
/** Non esistono nel sito pubblicato. `prova-ocr` ci resta fino alla prova su iPhone. */
export const SOLO_IN_SVILUPPO = ['prova-sync', 'prova-libreria', 'prova-emblemi'] as const;
export type SoloInSviluppo = (typeof SOLO_IN_SVILUPPO)[number];
export const soloInSviluppo = (rotta: string): rotta is SoloInSviluppo =>
  SOLO_IN_SVILUPPO.some((una) => una === rotta);
/**
 * `libro` è la scheda di un libro solo, `#/libri/<id>`; `completa` le foto che gli mancano,
 * `#/libri/<id>/completa`; `citazione` per aggiungerne una, `#/libri/<id>/citazione`; `amico` la pagina di uno, `#/amici/<login>`. `anno` è «Il tuo anno in
 * libri»: `#/anno` l'ultimo, `#/anno/2026` uno preciso.
 */
export type Rotta = (typeof ROTTE)[number] | 'libro' | 'completa' | 'citazione' | 'amico';

export interface Posizione {
  /** `null` se l'indirizzo non corrisponde a nessuna pagina. */
  rotta: Rotta | null;
  libroId: string | null;
  utente: string | null;
  anno: number | null;
}

export function posizioneDaHash(hash: string, conProve = __PAGINE_DI_PROVA__): Posizione {
  const percorso = hash.replace(/^#?\/*/, '').replace(/\/+$/, '');
  const vuota = { libroId: null, utente: null, anno: null };
  if (percorso === '') return { ...vuota, rotta: 'libri' };
  const [prima, libroId, dopo, ...altro] = percorso.split('/');
  if (prima === 'libri' && libroId && ID_LIBRO.test(libroId) && !altro.length) {
    if (dopo === undefined) return { ...vuota, rotta: 'libro', libroId };
    if (dopo === 'completa' || dopo === 'citazione') return { ...vuota, rotta: dopo, libroId };
  }
  // Il codice lo ritira `inviti/codice.ts` prima che la pagina si disegni.
  if (percorso.startsWith('invito/')) return { ...vuota, rotta: 'invito' };
  const utente = percorso.startsWith('amici/') ? percorso.slice('amici/'.length) : null;
  if (utente !== null && LOGIN.test(utente)) return { ...vuota, rotta: 'amico', utente };
  const anno = /^anno\/(\d{4})$/.exec(percorso)?.[1];
  if (anno) return { ...vuota, rotta: 'anno', anno: Number(anno) };
  if (!conProve && soloInSviluppo(percorso)) return { ...vuota, rotta: null };
  return { ...vuota, rotta: ROTTE.find((rotta) => rotta === percorso) ?? null };
}

export const indirizzoLibro = (id: string): string => `#/libri/${id}`;
export const indirizzoCitazione = (id: string): string => `#/libri/${id}/citazione`;
export const indirizzoAnno = (anno: number): string => `#/anno/${anno}`;
export const indirizzoAmico = (login: string): string => `#/amici/${login}`;

function ascolta(avvisa: () => void): () => void {
  window.addEventListener('hashchange', avvisa);
  return () => window.removeEventListener('hashchange', avvisa);
}

export function usePosizione(): Posizione {
  const hash = useSyncExternalStore(ascolta, () => window.location.hash);
  return useMemo(() => posizioneDaHash(hash), [hash]);
}
