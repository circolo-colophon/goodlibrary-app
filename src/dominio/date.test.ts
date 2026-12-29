import { describe, expect, it } from 'vitest';
import {
  componiData,
  confrontaDate,
  dataInParole,
  dataParzialeValida,
  dividiData,
  istante,
  MESI,
  oggi,
} from './date';

describe('dataParzialeValida', () => {
  it('accetta anno, mese e giorno', () => {
    for (const data of ['2026', '2026-12', '2026-12-28', '2024-02-29', '1450']) {
      expect(dataParzialeValida(data), data).toBe(true);
    }
  });

  it('rifiuta date inesistenti, implausibili o scritte in altro modo', () => {
    const errate = ['', '26', '2026-13', '2026-00', '2026-02-29', '2026-04-31', '2026-01-00'];
    for (const data of [...errate, '1449', '3000', '2026-1', '28/12/2026', '2026-12-28T10:00']) {
      expect(dataParzialeValida(data), data).toBe(false);
    }
  });
});

describe('confrontaDate', () => {
  it('confronta solo la parte nota di entrambe', () => {
    expect(confrontaDate('2026', '2026-12-20')).toBe(0);
    expect(confrontaDate('2026-12', '2026-12-20')).toBe(0);
    expect(confrontaDate('2025', '2026-01-01')).toBe(-1);
    expect(confrontaDate('2026-12-20', '2026-11')).toBe(1);
    expect(confrontaDate('2026-12-20', '2026-12-21')).toBe(-1);
  });
});

it('istante è in UTC e senza millisecondi', () => {
  expect(istante(new Date('2026-12-28T20:10:00.123+01:00'))).toBe('2026-12-28T19:10:00Z');
});

it('oggi è il giorno del luogo, non quello in UTC', () => {
  expect(oggi(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  expect(oggi(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
});

describe('date scritte a mano', () => {
  it('si dicono in parole, fin dove sono note', () => {
    expect(dataInParole('2026-12-28')).toBe('28 dicembre 2026');
    expect(dataInParole('2026-01-01')).toBe('1º gennaio 2026');
    expect(dataInParole('2026-12')).toBe('dicembre 2026');
    expect(dataInParole('2026')).toBe('2026');
    expect(MESI[0]).toBe('gennaio');
    expect(MESI).toHaveLength(12);
  });

  it('dividere e ricomporre dà la stessa data', () => {
    for (const data of ['2026-12-28', '2026-01-05', '2026-12', '2026', null]) {
      expect(componiData(dividiData(data))).toEqual({ data, errore: null });
    }
    expect(dividiData('2026-01-05')).toEqual({ anno: '2026', mese: '01', giorno: '5' });
  });

  it('spiega che cosa manca o non esiste', () => {
    const errore = (giorno: string, mese: string, anno: string) =>
      componiData({ giorno, mese, anno }).errore;
    expect(errore('', '03', '')).toMatch(/anno/);
    expect(errore('', '', '26')).toMatch(/quattro cifre/);
    expect(errore('', '', '1200')).toMatch(/anno/);
    expect(errore('5', '', '2026')).toMatch(/mese/);
    expect(errore('30', '02', '2026')).toMatch(/non esiste/);
    expect(errore('x', '02', '2026')).toMatch(/non esiste/);
  });
});
