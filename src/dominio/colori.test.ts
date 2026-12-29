import { describe, expect, it } from 'vitest';
import { coloriDaFoto, contrasto, inchiostroSu, troppoChiaro } from './colori';

type Rgb = [number, number, number];

/** Una copertina di 64 x 96 punti: il colore di ognuno lo decide `dipingi`. */
function copertina(dipingi: (x: number, y: number) => Rgb): Uint8ClampedArray {
  const pixel = new Uint8ClampedArray(64 * 96 * 4);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 64; x++) pixel.set([...dipingi(x, y), 255], (y * 64 + x) * 4);
  }
  return pixel;
}

/** Tinta in gradi, per dire «è rimasto rosso» senza fissare il valore esatto. */
function tinta(esa: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => Number.parseInt(esa.slice(i, i + 2), 16));
  return ((Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180) / Math.PI + 360) % 360;
}

const ROSSO: Rgb = [190, 40, 35];
const BLU: Rgb = [35, 60, 140];

describe('coloriDaFoto', () => {
  it('mette per primo il colore più esteso e poi quello che spicca', () => {
    const colori = coloriDaFoto(copertina((_, y) => (y < 70 ? BLU : ROSSO)));
    expect(tinta(colori[0] ?? '')).toBeGreaterThan(200);
    expect(tinta(colori[0] ?? '')).toBeLessThan(250);
    expect(colori.slice(1).some((c) => tinta(c) < 20 || tinta(c) > 340)).toBe(true);
  });

  it('gli stessi pixel danno sempre gli stessi colori, con 3 o 4 canali', () => {
    const foto = copertina((x, y) => [(x * 7 + y) % 256, (y * 5) % 256, (x * y) % 256]);
    const rgb = foto.filter((_, i) => i % 4 !== 3);
    expect(coloriDaFoto(foto)).toEqual(coloriDaFoto(foto));
    expect(coloriDaFoto(rgb, 3)).toEqual(coloriDaFoto(foto));
  });

  it('una copertina bianca fotografata con luce gialla torna quasi bianca', () => {
    const [fondo = ''] = coloriDaFoto(copertina((x) => [225 + (x % 3), 215, 190]));
    expect(contrasto(fondo, '#ffffff')).toBeLessThan(1.2);
  });

  it('una copertina tutta colorata tiene il suo colore', () => {
    const [fondo = ''] = coloriDaFoto(copertina(() => [214, 160, 20]));
    expect(tinta(fondo)).toBeGreaterThan(35);
    expect(tinta(fondo)).toBeLessThan(55);
    // Un canale resta molto più basso degli altri: non è sbiadito verso il grigio.
    expect(Number.parseInt(fondo.slice(5), 16)).toBeLessThan(120);
  });

  it('regge i casi limite: nessun pixel, tutto nero, un pixel solo', () => {
    expect(coloriDaFoto([])).toEqual([]);
    for (const foto of [copertina(() => [0, 0, 0]), [10, 20, 30, 255]]) {
      const colori = coloriDaFoto(foto);
      expect(colori.length).toBeGreaterThan(0);
      for (const colore of colori) expect(colore).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('inchiostroSu', () => {
  it('ha un contrasto di almeno 4,5:1 su qualunque fondo', () => {
    let minimo = 21;
    for (let r = 0; r < 256; r += 15) {
      for (let g = 0; g < 256; g += 15) {
        for (let b = 0; b < 256; b += 15) {
          const fondo = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
          minimo = Math.min(minimo, contrasto(fondo, inchiostroSu(fondo)));
        }
      }
    }
    expect(minimo).toBeGreaterThanOrEqual(4.5);
  });
});

it('contrasto segue la formula WCAG', () => {
  expect(contrasto('#000000', '#ffffff')).toBeCloseTo(21);
  expect(contrasto('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
});

it('troppoChiaro distingue il bianco dai colori su cui il segnalibro bianco si vede', () => {
  expect(troppoChiaro(copertina(() => [250, 250, 246]))).toBe(true);
  for (const colore of [
    [246, 196, 69],
    [243, 198, 184],
    [31, 58, 95],
  ] as Rgb[]) {
    expect(troppoChiaro(copertina(() => colore))).toBe(false);
  }
});
