import { ALTA, LARGA } from './impronta';
import type { Immagine } from './prospettiva';

// Copertine disegnate a caso, per i test. Non entra nel sito: nessun file dell'app la importa.

/** Un generatore di numeri sempre uguale a parità di seme. */
export function casuale(seme: number): () => number {
  let s = seme * 2654435761;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9;
    return ((s ^ (s >>> 13)) >>> 0) / 2 ** 32;
  };
}

/**
 * Fondo, un riquadro con dentro delle forme e qualche riga di titolo. Con la stessa `collana` cambia
 * solo ciò che c'è nelle righe, come nei libri della stessa collana.
 */
export function copertinaInventata(seme: number, collana = seme): Immagine {
  const grafica = casuale(collana + 1);
  const testo = casuale(seme + 1000);
  const colore = () => [0, 1, 2].map(() => 30 + grafica() * 210);
  const forme = [{ x: 0, y: 0, w: LARGA, h: ALTA, c: colore() }];
  for (let i = 0; i < 7; i++) {
    const [w, h] = [6 + grafica() * 26, 6 + grafica() * 30];
    forme.push({ x: grafica() * (LARGA - w), y: grafica() * (ALTA - h), w, h, c: colore() });
  }
  const [x, y] = [3 + grafica() * 12, 4 + grafica() * 48];
  for (let i = 0; i < 3; i++) {
    forme.push({ x, y: y + i * 5, w: 10 + testo() * 28, h: 2, c: [20, 20, 20] });
  }
  const dati = new Uint8ClampedArray(LARGA * ALTA * 4).fill(255);
  for (const { x, y, w, h, c } of forme) {
    for (let r = Math.floor(y); r < Math.min(ALTA, y + h); r++) {
      for (let k = Math.floor(x); k < Math.min(LARGA, x + w); k++) {
        for (const i of [0, 1, 2]) dati[(r * LARGA + k) * 4 + i] = c[i] ?? 0;
      }
    }
  }
  return { dati, larghezza: LARGA, altezza: ALTA };
}

/** La stessa copertina fotografata di nuovo. `scala` sopra 1: più lontana, con il tavolo intorno. */
export function rifotografata(
  { dati }: Immagine,
  {
    gradi = 0,
    scala = 1,
    dx = 0,
    luce = [1, 1, 1],
  }: { gradi?: number; scala?: number; dx?: number; luce?: readonly number[] },
): Immagine {
  const nuovi = new Uint8ClampedArray(dati.length).fill(255);
  const giro = (gradi * Math.PI) / 180;
  for (let y = 0; y < ALTA; y++) {
    for (let x = 0; x < LARGA; x++) {
      const [u, v] = [(x + 0.5 - LARGA / 2) * scala, (y + 0.5 - ALTA / 2) * scala];
      const X = Math.floor(Math.cos(giro) * u - Math.sin(giro) * v + LARGA * (0.5 + dx));
      const Y = Math.floor(Math.sin(giro) * u + Math.cos(giro) * v + ALTA / 2);
      const fuori = X < 0 || Y < 0 || X >= LARGA || Y >= ALTA;
      for (const i of [0, 1, 2]) {
        const valore = fuori ? 120 : (dati[(Y * LARGA + X) * 4 + i] ?? 0);
        nuovi[(y * LARGA + x) * 4 + i] = valore * (luce[i] ?? 1);
      }
    }
  }
  return { dati: nuovi, larghezza: LARGA, altezza: ALTA };
}
