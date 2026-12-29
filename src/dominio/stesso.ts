import { perConfronto } from './normalizza';
import type { Libro } from './schemi';

/**
 * Se il libro è di `io`. Chi non si è ancora collegato non ha un nome da scriverci: quei libri
 * esistono solo su questo dispositivo, e sono di chi lo usa.
 */
export const eMio = ({ creatoDa }: Pick<Libro, 'creatoDa'>, io: string | null): boolean =>
  !creatoDa || creatoDa === io;

/** Il primo libro da cui derivano tutte le copie, anche quelle di una copia. */
export const origineDi = ({ id, copiaDi }: Pick<Libro, 'id' | 'copiaDi'>): string => copiaDi ?? id;

/**
 * Due libri di persone diverse sono lo stesso se hanno almeno una chiave uguale: la stessa origine,
 * oppure lo stesso titolo e un autore in comune. Il confronto completo arriva con il piano 7.
 */
export function chiaviDi(libro: Libro): string[] {
  const titolo = perConfronto(libro.titolo);
  const autori = libro.autori.map(perConfronto).filter(Boolean);
  const nomi = titolo ? (autori.length ? autori : ['']).map((autore) => `${titolo}|${autore}`) : [];
  return [`=${origineDi(libro)}`, ...nomi];
}

/** Cerca lo stesso libro tra molti senza confrontare ogni coppia. */
export function trovaStesso(tra: Libro[]): (libro: Libro) => Libro[] {
  const perChiave = new Map<string, Libro[]>();
  for (const libro of tra) {
    for (const chiave of chiaviDi(libro)) {
      const altri = perChiave.get(chiave);
      if (altri) altri.push(libro);
      else perChiave.set(chiave, [libro]);
    }
  }
  // Prima chi ha la stessa origine: è una certezza, il titolo un indizio.
  return (libro) => [...new Set(chiaviDi(libro).flatMap((c) => perChiave.get(c) ?? []))];
}
