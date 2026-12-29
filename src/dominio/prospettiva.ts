import type { Angolo } from './riquadro';

/** Raddrizza una superficie piana fotografata di sbieco. Codice puro: gira anche in Node. */

export interface Punto {
  x: number;
  y: number;
}
/** I quattro angoli di un libro in una foto, con misure da 0 a 1 relative alla foto. */
export type Angoli = Record<Angolo, Punto>;

export const ORDINE_ANGOLI = [
  'alto-sinistra',
  'alto-destra',
  'basso-destra',
  'basso-sinistra',
] as const satisfies Angolo[];

export const FOTO_INTERA: Angoli = {
  'alto-sinistra': { x: 0, y: 0 },
  'alto-destra': { x: 1, y: 0 },
  'basso-destra': { x: 1, y: 1 },
  'basso-sinistra': { x: 0, y: 1 },
};

/** Da dove partire se gli angoli non si trovano: dentro la foto, così si vedono e si afferrano. */
export const RIENTRATI: Angoli = {
  'alto-sinistra': { x: 0.1, y: 0.1 },
  'alto-destra': { x: 0.9, y: 0.1 },
  'basso-destra': { x: 0.9, y: 0.9 },
  'basso-sinistra': { x: 0.1, y: 0.9 },
};

/** Sotto questa area, rispetto alla foto, non c'è una copertina da ritagliare. */
const AREA_MINIMA = 0.01;

const inFila = (angoli: Angoli): Punto[] => ORDINE_ANGOLI.map((nome) => angoli[nome]);

/** Un quadrilatero convesso, percorso in senso orario: l'unico che una prospettiva può dare. */
export function validi(angoli: Angoli): boolean {
  const punti = inFila(angoli);
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [punti[i], punti[(i + 1) % 4], punti[(i + 2) % 4]];
    if (!a || !b || !c) return false;
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 1e-4) return false;
    area += (a.x * b.y - b.x * a.y) / 2;
  }
  return area >= AREA_MINIMA;
}

/** Sposta un angolo restando nella foto. Se il quadrilatero si rovescerebbe, non si muove. */
export function sposta(angoli: Angoli, angolo: Angolo, dx: number, dy: number): Angoli {
  const entro = (valore: number) => Math.min(1, Math.max(0, valore));
  const { x, y } = angoli[angolo];
  const nuovi = { ...angoli, [angolo]: { x: entro(x + dx), y: entro(y + dy) } };
  return validi(nuovi) ? nuovi : angoli;
}

/** Gira il risultato di 90 gradi in senso orario: la foto è la stessa, cambia quale angolo è quale. */
export const ruota = (angoli: Angoli): Angoli => ({
  'alto-sinistra': angoli['basso-sinistra'],
  'alto-destra': angoli['alto-sinistra'],
  'basso-destra': angoli['alto-destra'],
  'basso-sinistra': angoli['basso-destra'],
});

/** Gli stessi angoli dopo aver girato la foto di 90 gradi in senso orario. */
export function giraAngoli(angoli: Angoli): Angoli {
  const g = ({ x, y }: Punto): Punto => ({ x: 1 - y, y: x });
  const { 'alto-sinistra': a, 'alto-destra': b, 'basso-destra': c, 'basso-sinistra': d } = angoli;
  return ruota({
    'alto-sinistra': g(a),
    'alto-destra': g(b),
    'basso-destra': g(c),
    'basso-sinistra': g(d),
  });
}

/** Per ogni angolo del libro, quale appare nella foto: se il libro è girato non coincidono. */
export function nomiNellaFoto(angoli: Angoli): Record<Angolo, Angolo> {
  const distanza = (giri: number) =>
    ORDINE_ANGOLI.reduce((somma, nome, i) => {
      const vero = FOTO_INTERA[ORDINE_ANGOLI[(i + giri) % 4] ?? nome];
      return somma + Math.hypot(angoli[nome].x - vero.x, angoli[nome].y - vero.y);
    }, 0);
  const giri = [0, 1, 2, 3].reduce((a, b) => (distanza(b) < distanza(a) ? b : a));
  const nome = (i: number) => ORDINE_ANGOLI[(i + giri) % 4] ?? 'alto-sinistra';
  return {
    'alto-sinistra': nome(0),
    'alto-destra': nome(1),
    'basso-destra': nome(2),
    'basso-sinistra': nome(3),
  };
}

/**
 * La trasformazione che porta il quadrato da (0,0) a (1,1) sui quattro punti: nove numeri, da
 * usare con `applica`.
 */
export function omografia(angoli: Angoli): number[] {
  const { 'alto-sinistra': a, 'alto-destra': b, 'basso-destra': c, 'basso-sinistra': d } = angoli;
  const [dx1, dy1, dx2, dy2] = [b.x - c.x, b.y - c.y, d.x - c.x, d.y - c.y];
  const [sx, sy] = [a.x - b.x + c.x - d.x, a.y - b.y + c.y - d.y];
  const determinante = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / determinante;
  const h = (dx1 * sy - sx * dy1) / determinante;
  return [
    ...[b.x - a.x + g * b.x, d.x - a.x + h * d.x, a.x],
    ...[b.y - a.y + g * b.y, d.y - a.y + h * d.y, a.y],
    ...[g, h, 1],
  ];
}

export function applica(m: number[], { x, y }: Punto): Punto {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 1] = m;
  const w = g * x + h * y + i;
  return { x: (a * x + b * y + c) / w, y: (d * x + e * y + f) / w };
}

/** Lunghezza focale tipica della fotocamera di un telefono, rispetto al lato lungo della foto. */
const FOCALE = 0.75;

/**
 * Larghezza su altezza del libro vero. Di sbieco il lato lontano sembra più corto: conoscendo, a
 * grandi linee, la focale si risale all'inclinazione (Zhang e He, 2007). Vista di fronte la focale
 * non conta, e il risultato è il rapporto tra i lati.
 */
export function proporzione(angoli: Angoli, larghezza: number, altezza: number): number {
  const f = FOCALE * Math.max(larghezza, altezza);
  type Vettore = [number, number, number];
  const v = ({ x, y }: Punto): Vettore => [(x - 0.5) * larghezza, (y - 0.5) * altezza, 1];
  const [m1, m2, m4, m3] = inFila(angoli).map(v) as [Vettore, Vettore, Vettore, Vettore];
  const misto = (a: Vettore, b: Vettore, c: Vettore) =>
    (a[1] * b[2] - a[2] * b[1]) * c[0] +
    (a[2] * b[0] - a[0] * b[2]) * c[1] +
    (a[0] * b[1] - a[1] * b[0]) * c[2];
  const k2 = misto(m1, m4, m3) / misto(m2, m4, m3);
  const k3 = misto(m1, m4, m2) / misto(m3, m4, m2);
  const lungo = (k: number, m: Vettore) =>
    Math.hypot((k * m[0] - m1[0]) / f, (k * m[1] - m1[1]) / f, k * m[2] - m1[2]);
  return lungo(k2, m2) / lungo(k3, m3);
}

/** Quanti pixel ha il libro raddrizzato, senza ingrandire oltre ciò che c'è nella foto. */
export function misure(
  angoli: Angoli,
  larghezza: number,
  altezza: number,
  massimo: number,
): { larghezza: number; altezza: number } {
  const punti = inFila(angoli);
  const lati = punti.map((p, i) => {
    const q = punti[(i + 1) % 4] ?? p;
    return Math.hypot((q.x - p.x) * larghezza, (q.y - p.y) * altezza);
  });
  const rapporto = proporzione(angoli, larghezza, altezza);
  const largo = Math.max(lati[0] ?? 0, lati[2] ?? 0);
  const alto = Math.max(lati[1] ?? 0, lati[3] ?? 0, largo / rapporto);
  const scala = Math.min(1, massimo / Math.max(alto, alto * rapporto));
  return {
    larghezza: Math.max(1, Math.round(alto * rapporto * scala)),
    altezza: Math.max(1, Math.round(alto * scala)),
  };
}

export interface Immagine {
  /** Quattro byte per pixel, come in un canvas. */
  dati: Uint8ClampedArray<ArrayBuffer>;
  larghezza: number;
  altezza: number;
}

/** La parte di foto tra i quattro angoli, vista di fronte. */
export function raddrizza(
  foto: Immagine,
  angoli: Angoli,
  { larghezza: w, altezza: h }: { larghezza: number; altezza: number },
): Immagine {
  const { dati, larghezza, altezza } = foto;
  const m = omografia(angoli);
  const esito = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const punto = applica(m, { x: (x + 0.5) / w, y: (y + 0.5) / h });
      // Media pesata dei quattro pixel più vicini.
      const px = Math.min(larghezza - 1, Math.max(0, punto.x * larghezza - 0.5));
      const py = Math.min(altezza - 1, Math.max(0, punto.y * altezza - 0.5));
      const [x0, y0] = [Math.floor(px), Math.floor(py)];
      const [fx, fy] = [px - x0, py - y0];
      const i = (y0 * larghezza + x0) * 4;
      const destra = x0 + 1 < larghezza ? 4 : 0;
      const sotto = y0 + 1 < altezza ? larghezza * 4 : 0;
      const j = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const sopra = (dati[i + c] ?? 0) * (1 - fx) + (dati[i + destra + c] ?? 0) * fx;
        const basso =
          (dati[i + sotto + c] ?? 0) * (1 - fx) + (dati[i + sotto + destra + c] ?? 0) * fx;
        esito[j + c] = sopra * (1 - fy) + basso * fy;
      }
      esito[j + 3] = 255;
    }
  }
  return { dati: esito, larghezza: w, altezza: h };
}
