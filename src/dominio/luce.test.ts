import { describe, expect, it } from 'vitest';
import { correggi } from './luce';

type Colore = [number, number, number];

/** Un'immagine fatta di fasce, ognuna con la sua quota di pixel. */
function fasce(...parti: [Colore, number][]): Uint8ClampedArray<ArrayBuffer> {
  return new Uint8ClampedArray(
    parti
      .flatMap(([colore, quanti]) => Array.from({ length: quanti }, () => [...colore, 255]))
      .flat(),
  );
}
const primo = (dati: Uint8ClampedArray): Colore => [dati[0] ?? 0, dati[1] ?? 0, dati[2] ?? 0];
const ultimo = (dati: Uint8ClampedArray): Colore => primo(dati.slice(-4));
const saturazione = (c: Colore) => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
const tinta = ([r, g, b]: Colore) =>
  (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI;

describe('correggi', () => {
  it('una copertina uniforme molto colorata non perde il suo colore', () => {
    const colori: Colore[] = [
      [246, 196, 69],
      [181, 69, 47],
      [31, 58, 95],
      [47, 107, 87],
      [240, 150, 90],
      [250, 220, 60],
    ];
    for (const colore of colori) {
      const dopo = primo(correggi(fasce([colore, 5000])));
      expect(Math.abs(tinta(dopo) - tinta(colore)), String(colore)).toBeLessThan(2);
      expect(Math.abs(saturazione(dopo) - saturazione(colore))).toBeLessThan(0.03);
      for (let c = 0; c < 3; c++) {
        expect(Math.abs((dopo[c] ?? 0) - (colore[c] ?? 0))).toBeLessThan(15);
      }
    }
  });

  it('la carta ingiallita dalla lampada torna più bianca, e più chiara', () => {
    const gialla: Colore = [205, 185, 155];
    const dopo = primo(correggi(fasce([gialla, 2000], [[60, 45, 35], 3000])));
    expect(saturazione(dopo)).toBeLessThan(saturazione(gialla) / 2);
    expect(Math.min(...dopo)).toBeGreaterThan(200);
  });

  it('una carta tutta color crema resta crema', () => {
    const crema: Colore = [235, 220, 190];
    expect(saturazione(primo(correggi(fasce([crema, 5000]))))).toBeGreaterThan(0.1);
  });

  it('un colore vivo accanto alla carta bianca non cambia tinta', () => {
    const rosso: Colore = [190, 40, 35];
    const dopo = ultimo(correggi(fasce([[225, 222, 218], 2500], [rosso, 2500])));
    expect(Math.abs(tinta(dopo) - tinta(rosso))).toBeLessThan(3);
    expect(saturazione(dopo)).toBeGreaterThan(0.78);
  });

  it('un’immagine già buona resta quasi uguale', () => {
    const prima = fasce([[242, 241, 240], 2000], [[20, 20, 20], 2000], [[60, 90, 160], 1000]);
    const dopo = correggi(prima);
    expect(Math.max(...prima.map((v, i) => Math.abs(v - (dopo[i] ?? 0))))).toBeLessThan(12);
  });
});
