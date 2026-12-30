import { describe, expect, it } from 'vitest';
import { aggancia, mappaContorni } from './bordi';
import type { Angoli, Immagine } from './prospettiva';

const [W, H] = [240, 320];
/** Un libro chiaro e dritto su un tavolo scuro, da (40,50) a (200,270). */
function tavolo(libro = true): Immagine {
  const dati = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dentro = libro && x >= 40 && x < 200 && y >= 50 && y < 270;
      dati.set(dentro ? [232, 226, 208, 255] : [107, 66, 38, 255], (y * W + x) * 4);
    }
  }
  return { dati, larghezza: W, altezza: H };
}
const angoli = (dx: number, dy: number): Angoli => ({
  'alto-sinistra': { x: 40 / W, y: 50 / H },
  'alto-destra': { x: 200 / W, y: 50 / H },
  'basso-destra': { x: (200 + dx) / W, y: (270 + dy) / H },
  'basso-sinistra': { x: 40 / W, y: 270 / H },
});
const prova = (dx: number, dy: number, foto = tavolo()) =>
  aggancia(mappaContorni(foto), angoli(dx, dy), 'basso-destra');

describe('aggancio di un angolo ai bordi', () => {
  it('va all’incrocio dei due bordi, un filo dentro', () => {
    for (const [dx, dy] of [
      [4, 3],
      [-4, 4],
      [-3, -5],
    ] as const) {
      const punto = prova(dx, dy);
      expect(Math.abs((punto?.x ?? 0) * W - 199.5)).toBeLessThan(1.5);
      expect(Math.abs((punto?.y ?? 0) * H - 269.5)).toBeLessThan(1.5);
    }
  });

  it('lontano dal bordo, o senza bordi, resta dov’è', () => {
    expect(prova(-20, -25)).toBeNull();
    expect(prova(0, 0, tavolo(false))).toBeNull();
  });
});
