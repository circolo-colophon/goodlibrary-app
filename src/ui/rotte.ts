import { useMemo, useSyncExternalStore } from 'react';
import { ID_LIBRO } from '../dominio/id';

/** Pages non riscrive gli URL: le pagine stanno dopo il #, es. `#/libri`. */
export const ROTTE = [
  'libri',
  'aggiungi',
  'amici',
  'diario',
  'statistiche',
  'impostazioni',
  'conflitti',
  'raddrizza',
  'prova-sync',
  'prova-ocr',
  'prova-libreria',
] as const;
/** `libro` è la scheda di un libro solo: `#/libri/<id>`. */
export type Rotta = (typeof ROTTE)[number] | 'libro';

export interface Posizione {
  /** `null` se l'indirizzo non corrisponde a nessuna pagina. */
  rotta: Rotta | null;
  libroId: string | null;
}

export function posizioneDaHash(hash: string): Posizione {
  const percorso = hash.replace(/^#?\/*/, '').replace(/\/+$/, '');
  if (percorso === '') return { rotta: 'libri', libroId: null };
  const libroId = percorso.startsWith('libri/') ? percorso.slice('libri/'.length) : null;
  if (libroId !== null && ID_LIBRO.test(libroId)) return { rotta: 'libro', libroId };
  return { rotta: ROTTE.find((rotta) => rotta === percorso) ?? null, libroId: null };
}

export const indirizzoLibro = (id: string): string => `#/libri/${id}`;

function ascolta(avvisa: () => void): () => void {
  window.addEventListener('hashchange', avvisa);
  return () => window.removeEventListener('hashchange', avvisa);
}

export function usePosizione(): Posizione {
  const hash = useSyncExternalStore(ascolta, () => window.location.hash);
  return useMemo(() => posizioneDaHash(hash), [hash]);
}
