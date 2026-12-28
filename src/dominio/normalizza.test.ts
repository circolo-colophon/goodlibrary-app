import { describe, expect, it } from 'vitest';
import { perConfronto, somiglianzaParziale } from './normalizza';

describe('perConfronto', () => {
  it('ignora maiuscole, accenti, punteggiatura e forma degli apostrofi', () => {
    expect(perConfronto('  Perché  no?!')).toBe('perche no');
    expect(perConfronto('L’ORA')).toBe(perConfronto("l'ora"));
    expect(perConfronto('Łukasz Weiß, Børge')).toBe('lukasz weiss borge');
    expect(perConfronto('Тень')).toBe('тень');
  });
});

describe('somiglianzaParziale', () => {
  it('trova un testo dentro un altro più lungo, anche con qualche errore', () => {
    const riga = 'traduzione di anna verdi milano';
    expect(somiglianzaParziale('anna verdi', riga)).toBe(1);
    expect(somiglianzaParziale('anna verdi', 'traduzione di annaverdi')).toBeCloseTo(0.9);
    expect(somiglianzaParziale('anna verdi', 'traduzione di anma vordi')).toBeCloseTo(0.8);
    expect(somiglianzaParziale('anna verdi', 'zzz')).toBe(0);
  });

  it('non trova nulla nel vuoto', () => {
    expect(somiglianzaParziale('', 'abc')).toBe(0);
    expect(somiglianzaParziale('abc', '')).toBe(0);
  });
});
