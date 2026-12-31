import { describe, expect, it } from 'vitest';
import { type Immagine, nellaPagina, quartoDiGiro, spiana } from './spiana';

// Pagine inventate, senza lettere: ogni parola è una fila di trattini, che per il profilo di una riga
// valgono come il testo.

const [W, H] = [600, 800];
const RIGHE = 24;
const MARGINE = 60;
const altezzaRiga = (i: number) => 90 + i * 26;

/** `sposta` dice di quanto è più in basso il foglio a quella colonna. */
function pagina(sposta: (x: number, y: number) => number, accanto = false): Immagine {
  const dati = new Uint8ClampedArray(W * H * 4).fill(235);
  const nero = (x: number, y: number, forza: number) => {
    const o = (y * W + x) * 4;
    for (let i = 0; i < 3; i++) dati[o + i] = Math.min(dati[o + i] as number, 235 - 190 * forza);
  };
  const destra = accanto ? 470 : W - MARGINE;
  for (let i = 0; i < RIGHE; i++) {
    for (let x = accanto ? 500 : MARGINE; x < W; x++) {
      if (x >= destra && x < 500) continue;
      if (!accanto && x >= destra) break;
      // Gambe ogni 6 pixel, e uno spazio tra le parole che cambia da riga a riga.
      if (x % 6 > 2 || (x + i * 17) % 53 < 9) continue;
      const y = altezzaRiga(i) + sposta(x, altezzaRiga(i));
      for (let k = Math.floor(y); k <= y + 11; k++) {
        if (k >= 0 && k < H) nero(x, k, Math.min(1, k + 1 - y, y + 11 - k));
      }
    }
    if (accanto) {
      for (let x = MARGINE; x < destra; x++) {
        if (x % 6 > 2 || (x + i * 17) % 53 < 9) continue;
        const y = altezzaRiga(i) + sposta(x, altezzaRiga(i));
        for (let k = Math.floor(y); k <= y + 11; k++) if (k >= 0 && k < H) nero(x, k, 1);
      }
    }
  }
  return { dati, w: W, h: H };
}

/** Quanto sono nette le righe: tra l'una e l'altra non deve restare inchiostro. */
function nettezza({ dati, w, h }: Immagine): number {
  const profilo = Array.from({ length: h }, (_, y) => {
    let scuri = 0;
    for (let x = 0; x < w; x++) if ((dati[(y * w + x) * 4] as number) < 140) scuri++;
    return scuri;
  });
  const alte = profilo.filter((n) => n > w * 0.2).length;
  const vuote = profilo.slice(90, 700).filter((n) => n < w * 0.02).length;
  return Math.min(alte / (RIGHE * 9), vuote / (RIGHE * 9));
}

/** Verso la rilegatura le righe scendono sempre più in fretta. */
const curva = (x: number) => 70 * Math.max(0, (x - 250) / 350) ** 2;

describe('spianare una pagina', () => {
  it('le righe che si incurvano tornano diritte', () => {
    const storta = pagina(curva);
    expect(nettezza(storta)).toBeLessThan(0.2);
    expect(nettezza(spiana(storta))).toBeGreaterThan(0.8);
  });

  it('anche se la piega è dall’altra parte, o se la foto è un po’ girata', () => {
    expect(nettezza(spiana(pagina((x) => curva(W - x))))).toBeGreaterThan(0.8);
    const inclinata = spiana(pagina((x) => (x - 300) * 0.12));
    expect(inclinata.gradi).toBeCloseTo(-7, 0);
    expect(nettezza(inclinata)).toBeGreaterThan(0.8);
  });

  it('una pagina già diritta resta com’è', () => {
    const { gradi, w, dati } = spiana(pagina(() => 0));
    expect(gradi).toBe(0);
    expect(nettezza({ dati, w, h: H })).toBeGreaterThan(0.8);
  });

  it('toglie la pagina accanto', () => {
    const { w } = spiana(pagina(() => 0, true));
    expect(w).toBeGreaterThan(400);
    expect(w).toBeLessThan(480);
  });

  it('mette in piedi una foto coricata', () => {
    const coricata = quartoDiGiro(quartoDiGiro(quartoDiGiro(pagina(curva))));
    expect([coricata.w, coricata.h]).toEqual([H, W]);
    const { h, gradi } = spiana(coricata);
    expect([h, gradi]).toEqual([H, 90]);
  });

  it('un foglio bianco non è una pagina di testo, e non si rompe', () => {
    const dati = new Uint8ClampedArray(W * H * 4).fill(240);
    expect(spiana({ dati, w: W, h: H }).zone).toBe(0);
  });

  it('ritrova nella pagina spianata il punto toccato sulla foto', () => {
    const { griglia, dati, w, h } = spiana(pagina(curva));
    for (const [riga, x] of [
      [3, 120],
      [12, 400],
      [20, 520],
    ] as const) {
      const y = altezzaRiga(riga) + curva(x) + 6;
      const punto = nellaPagina(griglia, { x: x / W, y: y / H });
      const qui = Math.round(punto.y * (h - 1));
      // Lì la pagina spianata ha una riga scritta.
      let scuri = 0;
      for (let k = 0; k < w; k++) if ((dati[(qui * w + k) * 4] as number) < 140) scuri++;
      expect(scuri, `riga ${riga}`).toBeGreaterThan(w * 0.2);
      expect(punto.y * (h - 1)).toBeCloseTo(altezzaRiga(riga) + 6, -1);
    }
  });
});
