import { describe, expect, it } from 'vitest';
import {
  minuscoloDaTitolo,
  perConfronto,
  perConfrontoOcr,
  somiglianza,
  somiglianzaParole,
  somiglianzaParziale,
} from './normalizza';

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

describe('perConfrontoOcr', () => {
  it('unifica gli scambi tipici dell’OCR', () => {
    expect(perConfrontoOcr('5O1E')).toBe(perConfrontoOcr('S0lE'));
    expect(perConfrontoOcr('Inverno')).toBe(perConfrontoOcr('lnvemo'));
    expect(perConfrontoOcr('faro')).not.toBe(perConfrontoOcr('foro'));
  });
});

describe('somiglianza', () => {
  it('conta anche ciò che manca o avanza ai lati', () => {
    expect(somiglianza('anna', 'anna')).toBe(1);
    expect(somiglianza('', '')).toBe(1);
    expect(somiglianza('anna', '')).toBe(0);
    expect(somiglianza('anna', 'annalisa')).toBe(0.5);
  });

  it('tra insiemi di parole ignora l’ordine', () => {
    expect(somiglianzaParole('Verdi, Anna', 'ANNA VERDI')).toBe(1);
    expect(somiglianzaParole('Anna Verdi', 'Anna Bianchi')).toBe(0.5);
    expect(somiglianzaParole('', 'Anna')).toBe(0);
  });
});

describe('minuscoloDaTitolo', () => {
  it('lascia la maiuscola solo all’inizio e nei nomi già visti', () => {
    expect(minuscoloDaTitolo('IL FARO DI CARTA')).toBe('Il faro di carta');
    expect(minuscoloDaTitolo("L'ETÀ DI ANNA", ['Anna'])).toBe("L'età di Anna");
    expect(minuscoloDaTitolo('Il faro di Carta')).toBe('Il faro di Carta');
    expect(minuscoloDaTitolo('«PERCHÉ NO?»')).toBe('«Perché no?»');
  });
});
