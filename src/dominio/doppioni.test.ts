import { describe, expect, it } from 'vitest';
import { creaLibro } from './crea';
import { doppioni } from './doppioni';

describe('doppioni', () => {
  const faro = creaLibro(
    { titolo: 'Il faro di carta', autori: ['Anna Verdi', 'Elio Bruni'] },
    null,
  );
  const senza = creaLibro({ titolo: 'Senza autore' }, null);
  const trova = (titolo: string, ...autori: string[]) =>
    doppioni({ titolo, autori }, [faro, senza]).map((l) => l.id);

  it('ignora maiuscole, accenti e punteggiatura', () => {
    expect(trova('IL FARO, DI CARTA', 'anna verdi')).toEqual([faro.id]);
    expect(trova('Il faro di carta', 'Elio Bruni')).toEqual([faro.id]);
  });

  it('non confonde libri di autori diversi con lo stesso titolo', () => {
    expect(trova('Il faro di carta', 'Carlo Neri')).toEqual([]);
    expect(trova('Il faro', 'Anna Verdi')).toEqual([]);
    expect(trova('')).toEqual([]);
  });

  it('se mancano gli autori basta il titolo', () => {
    expect(trova('Il faro di carta')).toEqual([faro.id]);
    expect(trova('Senza autore', 'Anna Verdi')).toEqual([senza.id]);
  });
});
