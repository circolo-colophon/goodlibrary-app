import { describe, expect, it } from 'vitest';
import {
  capovolto,
  type Immagine,
  latoA,
  nellaFoto,
  nellaPagina,
  quartoDiGiro,
  spiana,
} from './spiana';

// Pagine inventate, senza lettere: ogni parola è una fila di trattini, che per il profilo di una riga
// valgono come il testo.

const [W, H] = [600, 800];
const RIGHE = 24;
const MARGINE = 60;
const altezzaRiga = (i: number) => 90 + i * 26;
/**
 * Se in una colonna c'è inchiostro: gambe ogni 6 pixel, e tra le parole uno spazio. Cambiano da riga a
 * riga, come le lettere: allineate, la pagina sarebbe regolare anche girata.
 */
const vuoto = (x: number, i: number) =>
  (x + i * i * 5) % 6 > 2 || (x + i * 17 + ((i * i * 7) % 23)) % 53 < 9;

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
      if (vuoto(x, i)) continue;
      const y = altezzaRiga(i) + sposta(x, altezzaRiga(i));
      for (let k = Math.floor(y); k <= y + 11; k++) {
        if (k >= 0 && k < H) nero(x, k, Math.min(1, k + 1 - y, y + 11 - k));
      }
    }
    if (accanto) {
      for (let x = MARGINE; x < destra; x++) {
        if (vuoto(x, i)) continue;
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
    const { w } = spiana(pagina(() => 0, true)).pagina;
    expect(w).toBeGreaterThan(400);
    expect(w).toBeLessThanOrEqual(480);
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

/**
 * Un libro aperto: a sinistra della piega una pagina con le righe alte `d` punti in più dell'altra. In
 * rosso quella a sinistra, in blu quella a destra: per l'inchiostro conta solo quanto sono scure.
 */
function aperto(
  piega: (y: number) => number,
  [w, h] = [W, H],
  righe = RIGHE,
  righeADestra = righe,
): Immagine {
  const dati = new Uint8ClampedArray(w * h * 4).fill(235);
  for (let i = 0; i < righe; i++) {
    for (let x = 6; x < w - 6; x++) {
      const y0 = 60 + i * 26;
      const lontano = x - piega(y0);
      if (Math.abs(lontano) < 18 || (lontano > 0 && i >= righeADestra)) continue;
      const y = y0 + (lontano < 0 ? 11 : 0);
      // La parola comincia a contare dal margine, come in una pagina vera.
      const colonna = Math.abs(Math.round(lontano)) + (lontano < 0 ? 31 : 0);
      if (vuoto(colonna, i)) continue;
      for (let k = y; k < y + 11; k++) {
        const o = (k * w + x) * 4;
        dati.set(lontano < 0 ? [140, 30, 30] : [30, 30, 140], o);
      }
    }
  }
  return { dati, w, h };
}

/** Quanti punti rossi e blu ci sono nel ritaglio da leggere. */
function colori({ dati }: Immagine): { rossi: number; blu: number } {
  let [rossi, blu] = [0, 0];
  for (let o = 0; o < dati.length; o += 4) {
    const di = (dati[o] as number) - (dati[o + 2] as number);
    if (di > 60) rossi++;
    if (di < -60) blu++;
  }
  return { rossi, blu };
}

describe('la pagina accanto', () => {
  const pieghe: [string, (y: number) => number][] = [
    ['diritta', () => 190],
    ['obliqua', (y) => 230 - y * 0.12],
    ['curva', (y) => 150 + 60 * Math.sin((y / H) * Math.PI)],
  ];
  for (const [nome, piega] of pieghe) {
    it(`con la piega ${nome} resta solo la pagina più grande, a destra o a sinistra`, () => {
      const destra = spiana(aperto(piega));
      const suoi = colori(destra.pagina);
      expect(suoi.rossi).toBeLessThan(suoi.blu * 0.002);
      expect(suoi.blu).toBeGreaterThan(colori(destra).blu * 0.99);
      expect(destra.accanto).toEqual({ sinistra: true, destra: false });
      expect(destra.incerti).toBe(false);
      expect(destra.dubbie).toEqual([]);

      const sinistra = spiana(aperto((y) => W - piega(y)));
      const altri = colori(sinistra.pagina);
      expect(altri.blu).toBeLessThan(altri.rossi * 0.002);
      expect(altri.rossi).toBeGreaterThan(colori(sinistra).rossi * 0.99);
      expect(sinistra.accanto).toEqual({ sinistra: false, destra: true });
    });
  }

  it('toccando l’altra si legge quella, anche se è la più piccola', () => {
    const { pagina: letta } = spiana(
      aperto(() => 190),
      { punto: { x: 0.15, y: 0.5 } },
    );
    const { rossi, blu } = colori(letta);
    expect(blu).toBeLessThan(rossi * 0.002);
    expect(rossi).toBeGreaterThan(1000);
  });

  it('la pagina inquadrata è la più larga, anche se ha poche righe', () => {
    const { rossi, blu } = colori(spiana(aperto(() => 150, [W, H], RIGHE, 6)).pagina);
    expect(rossi).toBeLessThan(blu * 0.002);
  });

  it('i lati messi a mano valgono così come sono, e senza dubbi', () => {
    const verticale = (x: number) => [0, 0.5, 1].map((y) => ({ x, y }));
    const { bordi, dubbie, incerti } = spiana(
      aperto(() => 190),
      {
        lati: { sinistra: verticale(0.5), destra: verticale(0.9) },
      },
    );
    expect(latoA(bordi.sinistra, 0.5)).toBeCloseTo(0.5, 1);
    expect(latoA(bordi.destra, 0.5)).toBeCloseTo(0.9, 1);
    expect([dubbie, incerti]).toEqual([[], false]);
  });

  it('con poche righe può essere un caso, e lo dice', () => {
    expect(spiana(aperto(() => 190, [W, H], 5)).incerti).toBe(true);
  });

  it('una foto più larga che alta non si corica', () => {
    const { gradi, w, h } = spiana(aperto(() => -100, [900, 500], 15));
    expect([gradi, h]).toEqual([0, 500]);
    expect(w).toBeGreaterThan(850);
  });

  it('una pagina sola non ha nulla accanto', () => {
    const sola = spiana(pagina(curva));
    expect(sola.accanto).toEqual({ sinistra: false, destra: false });
    expect(sola.incerti).toBe(false);
  });

  it('capovolgendo la foto i lati si scambiano', () => {
    const { bordi, tratto, accanto, dubbie, incerti } = spiana(aperto((y) => 230 - y * 0.12));
    const girato = capovolto({ bordi, tratto, accanto, dubbie, incerti });
    expect(latoA(girato.bordi.destra, 0.2)).toBeCloseTo(1 - latoA(bordi.sinistra, 0.8), 5);
    expect(girato.accanto).toEqual({ sinistra: false, destra: true });
    expect(girato.tratto.da).toBeCloseTo(1 - tratto.a, 5);
  });

  it('da un punto della pagina spianata si torna a quello della foto', () => {
    for (const foto of [pagina(curva), quartoDiGiro(pagina(curva))]) {
      const { griglia } = spiana(foto);
      for (const punto of [
        { x: 0.2, y: 0.3 },
        { x: 0.5, y: 0.5 },
        { x: 0.8, y: 0.7 },
      ]) {
        const dopo = nellaFoto(griglia, nellaPagina(griglia, punto));
        expect(dopo.x).toBeCloseTo(punto.x, 2);
        expect(dopo.y).toBeCloseTo(punto.y, 2);
      }
    }
  });
});
