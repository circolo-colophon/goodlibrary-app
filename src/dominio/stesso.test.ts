import { expect, it } from 'vitest';
import { copiaLibro, creaLibro, modificaLibro } from './crea';
import type { Libro } from './schemi';
import { eMio, stessaOrigine } from './stesso';

const libro = (titolo: string, da: string | null = 'bea') => creaLibro({ titolo }, da);

it('un libro è di chi lo ha creato; senza nome, di chi usa il dispositivo', () => {
  expect(eMio(libro('A'), 'bea')).toBe(true);
  expect(eMio(libro('A'), 'anna')).toBe(false);
  expect(eMio(libro('A'), null)).toBe(false);
  expect(eMio(libro('A', null), 'anna')).toBe(true);
  expect(eMio(libro('A', null), null)).toBe(true);
});

it('la copia di un libro unito a un altro si riconosce ancora', () => {
  const [primo, altro] = [libro('Mare'), libro('Vento')] as [Libro, Libro];
  const copia = copiaLibro(primo, false, 'anna');
  expect(stessaOrigine(primo, copia)).toBe(true);
  expect(stessaOrigine(altro, copia)).toBe(false);
  const rimasto = modificaLibro(altro, { uniti: [primo.id] }, 'bea');
  expect(stessaOrigine(rimasto, copia)).toBe(true);
  expect(stessaOrigine(copiaLibro(rimasto, false, 'carlo'), copia)).toBe(true);
});
