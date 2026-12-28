import { describe, expect, it } from 'vitest';
import { type Grigi, percentile, sfocatura } from './pixel';

/** Righe verticali di 8 pixel, con i bordi sfumati su `morbido` pixel. */
function righe(morbido: number, giu = false): Grigi {
  const lato = 160;
  const dati = new Uint8ClampedArray(lato * lato);
  for (let y = 0; y < lato; y++) {
    for (let x = 0; x < lato; x++) {
      const posto = ((giu ? y : x) % 40) - 20;
      dati[y * lato + x] = 120 + 100 * Math.max(-1, Math.min(1, posto / Math.max(0.5, morbido)));
    }
  }
  return { dati, larghezza: lato, altezza: lato };
}

describe('sfocatura', () => {
  it('cresce quando i bordi si sfumano, in qualunque direzione', () => {
    for (const giu of [false, true]) {
      const [nitida, appena, mossa] = [0.5, 3, 10].map((m) => sfocatura(righe(m, giu)));
      expect(nitida).toBeLessThan(appena ?? 0);
      expect(appena).toBeLessThan(mossa ?? 0);
    }
  });
});

describe('percentile', () => {
  it('trova il grigio sotto cui sta la quota richiesta', () => {
    const dati = Uint8ClampedArray.from({ length: 100 }, (_, i) => i);
    const immagine = { dati, larghezza: 10, altezza: 10 };
    expect(percentile(immagine, 0.5)).toBe(49);
    expect(percentile(immagine, 1)).toBe(99);
  });
});
