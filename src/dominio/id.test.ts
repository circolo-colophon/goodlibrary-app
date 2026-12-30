import { describe, expect, it } from 'vitest';
import { ID_LETTURA, ID_LIBRO, nuovoIdLettura, nuovoIdLibro } from './id';

describe('nuovoIdLibro', () => {
  it('unisce cognome, titolo e anno', () => {
    const libro = { titolo: 'Il faro di carta', autori: ['Anna Verdi'], annoEdizione: 1994 };
    expect(nuovoIdLibro(libro)).toMatch(/^verdi-il-faro-di-carta-1994-[a-z0-9]{6}$/);
    expect(nuovoIdLibro({ ...libro, autori: ['Verdi, Anna'] })).toMatch(/^verdi-il-faro/);
  });

  it('resta valido con titoli difficili', () => {
    const titoli = ['Perché?', '1984', '…', '罪と罰', 'x', 'parola '.repeat(80), 'a'.repeat(300)];
    for (const titolo of titoli) {
      expect(nuovoIdLibro({ titolo }), titolo).toMatch(ID_LIBRO);
      const id = nuovoIdLibro({ titolo, autori: ['Ù'.repeat(200)], annoEdizione: 2026 });
      expect(id, titolo).toMatch(ID_LIBRO);
    }
    expect(nuovoIdLibro({ titolo: '…' })).toMatch(/^libro-/);
  });

  it('non si ripete', () => {
    const id = Array.from({ length: 2000 }, () => nuovoIdLibro({ titolo: 'Uguale' }));
    // Con 6 caratteri casuali, una volta su 500 due di questi 2.000 id coincidono: non è un guasto.
    expect(new Set(id).size).toBeGreaterThanOrEqual(1999);
  });
});

it('nuovoIdLettura è un ULID ordinato nel tempo', () => {
  const prima = nuovoIdLettura(new Date('2026-12-28T10:00:00Z'));
  const dopo = nuovoIdLettura(new Date('2026-12-28T10:00:01Z'));
  expect(prima).toMatch(ID_LETTURA);
  expect(prima < dopo).toBe(true);
  // Valore noto dalla specifica ULID.
  expect(nuovoIdLettura(new Date(1469918176385)).slice(0, 10)).toBe('01ARYZ6S41');
});
