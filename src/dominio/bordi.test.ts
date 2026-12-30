import { describe, expect, it } from 'vitest';
import { trovaBordi } from './bordi';
import { type Angoli, type Immagine, ORDINE_ANGOLI, raddrizza } from './prospettiva';

type Colore = [number, number, number];
type Punti = [number, number][];
/** In parti della foto, in senso orario dall'angolo in alto a sinistra. */
const LIBRO: Punti = [
  [0.2, 0.14],
  [0.82, 0.16],
  [0.85, 0.87],
  [0.16, 0.85],
];
const [W, H] = [480, 640];

/** Grana ripetibile, da -1 a 1. */
const grana = (x: number, y: number) => {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43_758.5453;
  return 2 * (n - Math.floor(n)) - 1;
};
const legno = (x: number, y: number): Colore => {
  const v = 10 * grana(x, y) + 12 * Math.sin(y / 9 + x / 60);
  return [120 + v, 76 + v, 44 + v];
};
/** Un tessuto chiaro a quadretti: è pieno di contorni quasi netti come quello del libro. */
const quadretti =
  (forza: number) =>
  (x: number, y: number): Colore => {
    const v = (Math.floor(x / 7) + Math.floor(y / 7)) % 2 ? forza : -forza;
    return [196 + v, 190 + v, 176 + v];
  };
const trama = quadretti(12);
/** Una copertina chiara con una cornice stampata molto più netta del suo bordo. */
const incorniciata = (u: number, v: number): Colore => {
  const dalBordo = Math.min(u, 1 - u, (v * 4) / 3, ((1 - v) * 4) / 3);
  if (dalBordo > 0.055 && dalBordo < 0.075) return [30, 30, 40];
  if (v > 0.3 && v < 0.36 && u > 0.25 && u < 0.75) return [150, 30, 30];
  return [238, 234, 224];
};

/** Coordinate da 0 a 1 dentro un quadrilatero quasi rettangolare, o fuori se non ci sono. */
function dentro(punti: Punti, x: number, y: number): [number, number] {
  let [u, v] = [0.5, 0.5];
  const [a, b, c, d] = punti;
  if (!a || !b || !c || !d) throw new Error('quattro punti');
  for (let i = 0; i < 6; i++) {
    const [sx, dx] = [a[0] + v * (d[0] - a[0]), b[0] + v * (c[0] - b[0])];
    u = (x - sx) / (dx - sx);
    const [sy, gy] = [a[1] + u * (b[1] - a[1]), d[1] + u * (c[1] - d[1])];
    v = (y - sy) / (gy - sy);
  }
  return [u, v];
}
const sta = ([u, v]: [number, number]) => u >= 0 && u <= 1 && v >= 0 && v <= 1;

function fotografa(
  tavolo: (x: number, y: number) => Colore,
  { libro = LIBRO, copertina = incorniciata, ombra = [0, 0], w = W, h = H } = {},
): Immagine {
  const dati = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [px, py] = [(x + 0.5) / w, (y + 0.5) / h];
      const uv = dentro(libro, px, py);
      const [dx = 0, dy = 0] = ombra;
      const buio = (dx || dy) && sta(dentro(libro, px - dx, py - dy)) ? 0.55 : 1;
      const colore = sta(uv) ? copertina(...uv) : tavolo(x, y).map((c) => c * buio);
      dati.set([...colore, 255], (y * w + x) * 4);
    }
  }
  return { dati, larghezza: w, altezza: h };
}

const cambia = (
  foto: Immagine,
  pixel: (x: number, y: number, c: number) => number,
  { larghezza, altezza } = foto,
): Immagine => {
  const dati = new Uint8ClampedArray(larghezza * altezza * 4).fill(255);
  for (let i = 0; i < dati.length; i++) {
    const [p, c] = [i >> 2, i & 3];
    if (c < 3) dati[i] = pixel(p % larghezza, Math.floor(p / larghezza), c);
  }
  return { dati, larghezza, altezza };
};
const letto = ({ dati, larghezza, altezza }: Immagine, x: number, y: number, c: number) => {
  const entro = (v: number, fine: number) => Math.min(fine - 1, Math.max(0, v));
  return dati[(entro(y, altezza) * larghezza + entro(x, larghezza)) * 4 + c] ?? 0;
};

/** L'angolo più lontano dal suo vero posto, in parti del lato lungo. */
function errore(angoli: Angoli | undefined, vero: Punti, { larghezza: w, altezza: h }: Immagine) {
  if (!angoli) return 9;
  const scarti = ORDINE_ANGOLI.map((nome, i) => {
    const [x = 9, y = 9] = vero[i] ?? [];
    return Math.hypot((angoli[nome].x - x) * w, (angoli[nome].y - y) * h);
  });
  return Math.max(...scarti) / Math.max(w, h);
}
const GIUSTO = 0.012;

describe('trovaBordi', () => {
  it('sceglie il bordo e non la cornice stampata, più netta', () => {
    for (const tavolo of [legno, trama, quadretti(24)]) {
      const foto = fotografa(tavolo);
      expect(errore(trovaBordi(foto)?.angoli, LIBRO, foto)).toBeLessThan(GIUSTO);
    }
  });

  it('non prende l’ombra per il bordo', () => {
    for (const ombra of [
      [0.03, 0.025],
      [-0.035, 0.02],
    ]) {
      const foto = fotografa(trama, { ombra });
      expect(errore(trovaBordi(foto)?.angoli, LIBRO, foto)).toBeLessThan(GIUSTO);
    }
  });

  it('gli angoli stanno sul bordo, non un filo dentro', () => {
    const foto = fotografa(legno);
    expect(errore(trovaBordi(foto)?.angoli, LIBRO, foto)).toBeLessThan(0.003);
  });

  it('regge la foto specchiata, coricata, scura, sfocata e con la grana', () => {
    const foto = fotografa(trama, { ombra: [0.03, 0.025] });
    const [a, b, c, d] = LIBRO as [Punti[0], Punti[0], Punti[0], Punti[0]];
    const s = ([x, y]: number[] = []): [number, number] => [1 - (x ?? 0), y ?? 0];
    const g = ([x, y]: number[] = []): [number, number] => [1 - (y ?? 0), x ?? 0];
    const sfoca = (x: number, y: number, canale: number) => {
      let somma = 0;
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) somma += letto(foto, x + i, y + j, canale);
      }
      return somma / 9;
    };
    const varianti: Record<string, [Immagine, Punti]> = {
      specchiata: [
        cambia(foto, (x, y, canale) => letto(foto, W - 1 - x, y, canale)),
        [s(b), s(a), s(d), s(c)],
      ],
      coricata: [
        cambia(foto, (x, y, canale) => letto(foto, y, H - 1 - x, canale), {
          ...foto,
          larghezza: H,
          altezza: W,
        }),
        [g(d), g(a), g(b), g(c)],
      ],
      scura: [cambia(foto, (x, y, canale) => letto(foto, x, y, canale) * 0.45), LIBRO],
      sfocata: [cambia(foto, sfoca), LIBRO],
      grana: [
        cambia(foto, (x, y, canale) => letto(foto, x, y, canale) + 14 * grana(x + 7 * canale, y)),
        LIBRO,
      ],
    };
    for (const [nome, [variante, vero]] of Object.entries(varianti)) {
      expect(errore(trovaBordi(variante)?.angoli, vero, variante), nome).toBeLessThan(GIUSTO);
    }
  });

  it('di un’immagine già pulita non propone la cornice', () => {
    const intero: Punti = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const pulita = fotografa(legno, { libro: intero });
    expect(trovaBordi(pulita)).toBeNull();
    // Anche se è stata ritagliata storta, e ai margini resta un filo di tavolo.
    const quasi = fotografa(legno, {
      libro: [
        [0.01, 0.012],
        [0.99, 0.008],
        [0.992, 0.99],
        [0.008, 0.988],
      ],
    });
    expect(trovaBordi(quasi)).toBeNull();
    const angoli = trovaBordi(fotografa(legno))?.angoli;
    if (!angoli) throw new Error('bordi');
    const dritta = raddrizza(fotografa(legno), angoli, { larghezza: 440, altezza: 640 });
    expect(trovaBordi(dritta)).toBeNull();
  });

  it('dove non c’è un libro non propone nulla', () => {
    const niente = (tavolo: typeof legno) =>
      fotografa(tavolo, { copertina: (u, v) => tavolo(u * W, v * H) });
    expect(trovaBordi(niente(() => [120, 70, 35]))).toBeNull();
    expect(trovaBordi(cambia(fotografa(legno), (x, y, c) => legno(x, y)[c] ?? 0))).toBeNull();
    expect(trovaBordi(fotografa(legno, { w: 8, h: 8 }))).toBeNull();
  });

  it('è affidabile solo se tutto il contorno si vede bene', () => {
    expect(trovaBordi(fotografa(legno, { copertina: () => [236, 230, 214] }))?.affidabile).toBe(
      true,
    );
    // Metà del lato in basso sfuma nel tavolo.
    const sfuma = (u: number, v: number): Colore =>
      v > 0.8 && u > 0.5 ? [124, 79, 46] : [236, 230, 214];
    expect(trovaBordi(fotografa(legno, { copertina: sfuma }))?.affidabile ?? false).toBe(false);
  });

  it('se il libro esce dalla foto da un lato lo trova, ma chiede di controllare', () => {
    const foto = fotografa(legno, {
      libro: [
        [0.1, 0.1],
        [0.9, 0.12],
        [0.93, 1.06],
        [0.07, 1.06],
      ],
      copertina: () => [236, 230, 214],
    });
    const bordi = trovaBordi(foto);
    expect(bordi?.affidabile).toBe(false);
    expect(bordi?.angoli['basso-destra'].y).toBeGreaterThan(0.98);
    expect(bordi?.angoli['alto-sinistra'].y).toBeCloseTo(0.1, 2);
  });
});
