import { useSyncExternalStore } from 'react';

/** Pages non riscrive gli URL: le pagine stanno dopo il #, es. `#/libri`. */
export const ROTTE = [
  'libri',
  'aggiungi',
  'amici',
  'impostazioni',
  'conflitti',
  'prova-sync',
  'prova-ocr',
] as const;
export type Rotta = (typeof ROTTE)[number];

/** Restituisce `null` se l'indirizzo non corrisponde a nessuna pagina. */
export function rottaDaHash(hash: string): Rotta | null {
  const percorso = hash.replace(/^#?\/*/, '').replace(/\/+$/, '');
  if (percorso === '') return 'libri';
  return ROTTE.find((rotta) => rotta === percorso) ?? null;
}

function ascolta(avvisa: () => void): () => void {
  window.addEventListener('hashchange', avvisa);
  return () => window.removeEventListener('hashchange', avvisa);
}

export function useRotta(): Rotta | null {
  return rottaDaHash(useSyncExternalStore(ascolta, () => window.location.hash));
}
