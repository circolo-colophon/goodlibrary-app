import { perConfronto } from './normalizza';
import type { Libro } from './schemi';

/**
 * Tra i miei libri, quelli già presenti con lo stesso titolo e almeno un autore in comune. Se da una parte gli
 * autori mancano basta il titolo: è un avviso, e un dubbio in più costa poco. Il confronto
 * completo, con edizioni e varianti, è nel piano 7.
 */
export function doppioni(nuovo: Pick<Libro, 'titolo' | 'autori'>, libri: Libro[]): Libro[] {
  const titolo = perConfronto(nuovo.titolo);
  if (!titolo) return [];
  const autori = new Set(nuovo.autori.map(perConfronto));
  return libri.filter(
    (libro) =>
      perConfronto(libro.titolo) === titolo &&
      (!autori.size ||
        !libro.autori.length ||
        libro.autori.some((a) => autori.has(perConfronto(a)))),
  );
}
