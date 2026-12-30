import type { Libro } from './schemi';

// Di chi è un libro, e da quale viene. Se due libri si somigliano lo dice `confronta.ts`.

/**
 * Se il libro è di `io`. Chi non si è ancora collegato non ha un nome da scriverci: quei libri
 * esistono solo su questo dispositivo, e sono di chi lo usa.
 */
export const eMio = ({ creatoDa }: Pick<Libro, 'creatoDa'>, io: string | null): boolean =>
  !creatoDa || creatoDa === io;

/** Il primo libro da cui derivano tutte le copie, anche quelle di una copia. */
export const origineDi = ({ id, copiaDi }: Pick<Libro, 'id' | 'copiaDi'>): string => copiaDi ?? id;

/** La propria origine e quelle dei doppioni che si sono uniti a questo libro. */
export const originiDi = (libro: Pick<Libro, 'id' | 'copiaDi' | 'uniti'>): string[] => [
  origineDi(libro),
  ...libro.uniti,
];

/** Uno è la copia dell'altro, o vengono dallo stesso: è una certezza, il titolo è un indizio. */
export function stessaOrigine(
  a: Pick<Libro, 'id' | 'copiaDi' | 'uniti'>,
  b: Pick<Libro, 'id' | 'copiaDi' | 'uniti'>,
): boolean {
  const sue = originiDi(b);
  return originiDi(a).some((origine) => sue.includes(origine));
}
