import { describe, expect, it } from 'vitest';
import { trovaAngoli } from './bordi';
import {
  type Angoli,
  applica,
  FOTO_INTERA,
  giraAngoli,
  type Immagine,
  misure,
  nomiNellaFoto,
  ORDINE_ANGOLI,
  omografia,
  proporzione,
  RIENTRATI,
  raddrizza,
  ruota,
  sposta,
  validi,
} from './prospettiva';

type Colore = [number, number, number];

/** Una foto inventata: il libro è dipinto dentro i quattro angoli, il resto è il tavolo. */
function fotografa(
  larghezza: number,
  altezza: number,
  angoli: Angoli,
  libro: (u: number, v: number) => Colore,
  tavolo: (x: number, y: number) => Colore = () => [120, 70, 35],
): Immagine {
  const dati = new Uint8ClampedArray(larghezza * altezza * 4);
  const inverso = inverti(omografia(angoli));
  for (let y = 0; y < altezza; y++) {
    for (let x = 0; x < larghezza; x++) {
      const { x: u, y: v } = applica(inverso, { x: (x + 0.5) / larghezza, y: (y + 0.5) / altezza });
      const dentro = u >= 0 && u <= 1 && v >= 0 && v <= 1;
      dati.set([...(dentro ? libro(u, v) : tavolo(x, y)), 255], (y * larghezza + x) * 4);
    }
  }
  return { dati, larghezza, altezza };
}

function inverti(m: number[]): number[] {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0] = m;
  return [
    ...[e * i - f * h, c * h - b * i, b * f - c * e],
    ...[f * g - d * i, a * i - c * g, c * d - a * f],
    ...[d * h - e * g, b * g - a * h, a * e - b * d],
  ];
}

const DI_SBIECO: Angoli = {
  'alto-sinistra': { x: 0.24, y: 0.16 },
  'alto-destra': { x: 0.79, y: 0.11 },
  'basso-destra': { x: 0.88, y: 0.9 },
  'basso-sinistra': { x: 0.13, y: 0.84 },
};

describe('omografia', () => {
  it('porta il quadrato sui quattro angoli', () => {
    const m = omografia(DI_SBIECO);
    const quadrato = ORDINE_ANGOLI.map((nome) => FOTO_INTERA[nome]);
    quadrato.forEach((punto, i) => {
      const atteso = DI_SBIECO[ORDINE_ANGOLI[i] ?? 'alto-sinistra'];
      expect(applica(m, punto).x).toBeCloseTo(atteso.x, 10);
      expect(applica(m, punto).y).toBeCloseTo(atteso.y, 10);
    });
  });
});

describe('raddrizza', () => {
  it('su un’immagine deformata riporta ogni segno al suo posto, entro 2 pixel', () => {
    // Un quadratino nero vicino a ogni angolo e uno al centro.
    const segni = [0.05, 0.95].flatMap((u) => [0.05, 0.95].map((v) => [u, v] as const));
    const tutti = [...segni, [0.5, 0.5] as const];
    const foto = fotografa(900, 1200, DI_SBIECO, (u, v) =>
      tutti.some(([a, b]) => Math.abs(u - a) < 0.02 && Math.abs(v - b) < 0.02)
        ? [0, 0, 0]
        : [240, 240, 240],
    );
    const [w, h] = [400, 600];
    const dritta = raddrizza(foto, DI_SBIECO, { larghezza: w, altezza: h });
    for (const [u, v] of tutti) {
      let [sx, sy, peso] = [0, 0, 0];
      for (let y = Math.round((v - 0.04) * h); y < (v + 0.04) * h; y++) {
        for (let x = Math.round((u - 0.04) * w); x < (u + 0.04) * w; x++) {
          const buio = 240 - (dritta.dati[(y * w + x) * 4] ?? 0);
          sx += buio * (x + 0.5);
          sy += buio * (y + 0.5);
          peso += buio;
        }
      }
      expect(Math.hypot(sx / peso - u * w, sy / peso - v * h)).toBeLessThan(2);
    }
    // Del tavolo non resta nulla, nemmeno negli angoli.
    for (const i of [0, w - 1, (h - 1) * w, h * w - 1]) {
      expect(dritta.dati[i * 4 + 2]).toBeGreaterThan(200);
    }
  });

  it('con la foto intera e le stesse misure non cambia nulla', () => {
    const foto = fotografa(40, 60, RIENTRATI, (u, v) => [255 * u, 255 * v, 90]);
    expect(raddrizza(foto, FOTO_INTERA, foto)).toEqual(foto);
  });
});

describe('proporzione', () => {
  /** Proietta un libro di `largo` x `alto`, inclinato, con la focale di un telefono. */
  function proietta(largo: number, alto: number, gradi: number, focale = 0.75): Angoli {
    const [s, c] = [Math.sin((gradi * Math.PI) / 180), Math.cos((gradi * Math.PI) / 180)];
    const punto = (x: number, y: number) => {
      const z = 3 + y * s;
      // Foto di 1200 x 1600: la focale è rispetto al lato lungo.
      return { x: 0.5 + (focale * 1600 * x) / z / 1200, y: 0.5 + (focale * y * c) / z };
    };
    const [x, y] = [largo / 2, alto / 2];
    return {
      'alto-sinistra': punto(-x, -y),
      'alto-destra': punto(x, -y),
      'basso-destra': punto(x, y),
      'basso-sinistra': punto(-x, y),
    };
  }

  it('è quella vera anche con la foto inclinata', () => {
    for (const gradi of [0, 15, 30, 40]) {
      expect(proporzione(proietta(1.3, 2, gradi), 1200, 1600)).toBeCloseTo(0.65, 3);
    }
    // Con un'altra focale l'errore resta piccolo.
    const altra = proporzione(proietta(1.3, 2, 20, 0.95), 1200, 1600);
    expect(Math.abs(altra - 0.65)).toBeLessThan(0.03);
  });

  it('dà le misure in pixel senza ingrandire', () => {
    const { larghezza, altezza } = misure(proietta(1.3, 2, 0), 1200, 1600, 1200);
    expect(altezza).toBeCloseTo(800, -1);
    expect(larghezza / altezza).toBeCloseTo(0.65, 2);
    expect(misure(FOTO_INTERA, 3000, 4000, 1200)).toEqual({ larghezza: 900, altezza: 1200 });
  });
});

describe('angoli da spostare', () => {
  it('restano nella foto e non si incrociano', () => {
    expect(validi(FOTO_INTERA)).toBe(true);
    expect(sposta(RIENTRATI, 'alto-sinistra', -1, -1)['alto-sinistra']).toEqual({ x: 0, y: 0 });
    expect(sposta(RIENTRATI, 'alto-sinistra', 0.85, 0)).toBe(RIENTRATI);
    expect(sposta(RIENTRATI, 'alto-sinistra', 0.7, 0.7)).toBe(RIENTRATI);
  });

  it('ruotando il risultato la foto resta ferma e cambiano solo i nomi', () => {
    const girato = ruota(DI_SBIECO);
    expect(girato['alto-sinistra']).toBe(DI_SBIECO['basso-sinistra']);
    expect(validi(girato)).toBe(true);
    expect(nomiNellaFoto(DI_SBIECO)['alto-sinistra']).toBe('alto-sinistra');
    expect(nomiNellaFoto(girato)['alto-sinistra']).toBe('basso-sinistra');
    expect(nomiNellaFoto(girato)['alto-destra']).toBe('alto-sinistra');
  });

  it('seguono la foto quando si gira: quattro giri riportano al punto di partenza', () => {
    let girati = DI_SBIECO;
    for (let i = 0; i < 4; i++) {
      girati = giraAngoli(girati);
      expect(validi(girati)).toBe(true);
    }
    for (const nome of ORDINE_ANGOLI) {
      expect(girati[nome].x).toBeCloseTo(DI_SBIECO[nome].x, 10);
      expect(girati[nome].y).toBeCloseTo(DI_SBIECO[nome].y, 10);
    }
  });
});

describe('trovaAngoli', () => {
  /** Grana ripetibile, come quella di una foto. */
  const grana = (x: number, y: number) => ((x * 7919 + y * 104_729) % 17) - 8;
  const legno = (x: number, y: number): Colore => {
    const v = grana(x, y) + 10 * Math.sin(y / 9 + x / 60);
    return [130 + v, 78 + v, 40 + v];
  };
  const scarto = (a: Angoli | null, b: Angoli, w: number, h: number) =>
    Math.max(
      ...ORDINE_ANGOLI.map((n) =>
        a ? Math.hypot((a[n].x - b[n].x) * w, (a[n].y - b[n].y) * h) : 999,
      ),
    );

  it('trova un libro di sbieco, con una cornice stampata all’interno', () => {
    const foto = fotografa(
      240,
      320,
      DI_SBIECO,
      (u, v) =>
        Math.abs(Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) - 0.42) < 0.01
          ? [40, 40, 40]
          : [205, 200, 190],
      legno,
    );
    expect(scarto(trovaAngoli(foto), DI_SBIECO, 240, 320)).toBeLessThan(3);
  });

  it('dove non c’è un libro non propone nulla', () => {
    const vuota = fotografa(240, 320, DI_SBIECO, () => [120, 70, 35]);
    expect(trovaAngoli(vuota)).toBeNull();
    expect(trovaAngoli({ ...vuota, larghezza: 8, altezza: 8 })).toBeNull();
  });
});
