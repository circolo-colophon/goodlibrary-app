import { describe, expect, it } from 'vitest';
import { finezza, Passo } from './gesto';

/** Trascina in orizzontale di `lungo` pixel, `alla` velocità data. */
function trascina(lungo: number, alla: number, fine = true) {
  const passo = new Passo({ x: 0, y: 0, t: 0 }, fine);
  let fatto = 0;
  for (let x = 1; x <= lungo; x++) fatto += passo.muovi({ x, y: 0, t: x / alla }).x;
  return fatto;
}

describe('trascinamento', () => {
  it('piano è più fine, svelto segue il dito', () => {
    expect(finezza(0)).toBeCloseTo(0.35);
    expect(finezza(5)).toBe(1);
    expect(trascina(100, 1)).toBeCloseTo(100);
    expect(trascina(20, 0.02)).toBeLessThan(12);
    expect(trascina(20, 0.02)).toBeGreaterThan(5);
  });

  it('l’angolo non resta mai troppo indietro', () => {
    expect(trascina(400, 0.02)).toBeGreaterThanOrEqual(400 - 36.01);
  });

  it('con il mouse resta sotto il puntatore', () => {
    expect(trascina(20, 0.02, false)).toBeCloseTo(20);
  });
});
