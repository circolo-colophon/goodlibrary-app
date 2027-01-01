import { describe, expect, it } from 'vitest';
import { oggi } from './date';
import { type Effetto, effettoDi } from './stagioni';

describe('effettoDi', () => {
  it.each<[string, Effetto | null]>([
    ['2026-12-07', null],
    ['2026-12-08', 'neve'],
    ['2026-12-31', 'neve'],
    ['2027-01-01', 'neve'],
    ['2027-01-06', 'neve'],
    ['2027-01-07', null],
    ['2027-03-20', null],
    ['2027-03-21', 'petali'],
    ['2027-04-20', 'petali'],
    ['2027-04-21', null],
    ['2027-05-31', null],
    ['2027-06-01', 'lucciole'],
    ['2027-06-30', 'lucciole'],
    ['2027-07-01', null],
    ['2027-09-30', null],
    ['2027-10-01', 'foglie'],
    ['2027-11-02', 'foglie'],
    ['2027-11-03', null],
  ])('%s: %s', (giorno, atteso) => {
    expect(effettoDi(giorno)).toBe(atteso);
  });

  it('in un anno intero dura quanto deve, anche se è bisestile', () => {
    for (const [anno, giorni] of [
      [2027, 365],
      [2028, 366],
    ] as const) {
      const conti: Record<string, number> = {};
      for (let g = 1; g <= giorni; g++) {
        const effetto = String(effettoDi(oggi(new Date(anno, 0, g))));
        conti[effetto] = (conti[effetto] ?? 0) + 1;
      }
      const { null: niente, ...effetti } = conti;
      expect(effetti).toEqual({ neve: 30, petali: 31, lucciole: 30, foglie: 33 });
      expect(niente).toBe(giorni - 124);
    }
  });
});
