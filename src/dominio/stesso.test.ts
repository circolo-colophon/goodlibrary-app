import { describe, expect, it } from 'vitest';
import { copiaLibro, creaLibro, modificaLibro } from './crea';
import type { Libro } from './schemi';
import { eMio, trovaStesso } from './stesso';

const libro = (titolo: string, autori: string[] = [], da: string | null = 'bea') =>
  creaLibro({ titolo, autori }, da);
const stesso = (a: Libro, b: Libro) => trovaStesso([a])(b).length > 0;

it('un libro è di chi lo ha creato; senza nome, di chi usa il dispositivo', () => {
  expect(eMio(libro('A'), 'bea')).toBe(true);
  expect(eMio(libro('A'), 'anna')).toBe(false);
  expect(eMio(libro('A'), null)).toBe(false);
  expect(eMio(libro('A', [], null), 'anna')).toBe(true);
  expect(eMio(libro('A', [], null), null)).toBe(true);
});

describe('lo stesso libro in due librerie', () => {
  it('stesso titolo e un autore in comune, comunque scritti', () => {
    const uno = libro('L’età del sale', ['Šárka Dvořák', 'Ada Moro']);
    expect(stesso(uno, libro("L'ETA DEL SALE", ['Sarka Dvorak'], 'anna'))).toBe(true);
    expect(stesso(uno, libro('L’età del sale', ['Anna Verdi'], 'anna'))).toBe(false);
    expect(stesso(uno, libro('L’età del sale', [], 'anna'))).toBe(false);
    expect(stesso(uno, libro('Il sale', ['Ada Moro'], 'anna'))).toBe(false);
    expect(stesso(libro('Mare'), libro('mare', [], 'anna'))).toBe(true);
    expect(stesso(libro('?!'), libro('...', [], 'anna'))).toBe(false);
  });

  it('una copia, e la copia di una copia, restano legate al primo anche se corrette', () => {
    const primo = libro('Il faro di carta', ['Anna Verdi']);
    const copia = modificaLibro(copiaLibro(primo, false, 'anna'), { titolo: 'Altro' }, 'anna');
    const seconda = copiaLibro(copia, false, 'carlo');
    expect([copia.copiaDi, seconda.copiaDi]).toEqual([primo.id, primo.id]);
    expect(stesso(primo, copia)).toBe(true);
    // Le due copie si riconoscono anche se il primo non c'è più.
    const altra = modificaLibro(seconda, { titolo: 'Diverso' }, 'carlo');
    expect(stesso(copia, altra)).toBe(true);
    expect(modificaLibro(copia, { copiaDi: null }, 'anna').copiaDi).toBe(primo.id);
  });
});
