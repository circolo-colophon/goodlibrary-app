/** Un rettangolo dentro una foto, con misure da 0 a 1 relative alla foto. */
export interface Riquadro {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Angolo = 'alto-sinistra' | 'alto-destra' | 'basso-sinistra' | 'basso-destra';

export const INTERO: Riquadro = { x: 0, y: 0, w: 1, h: 1 };
/** Il lato più corto che un ritaglio può avere. */
export const LATO_MINIMO = 0.1;

const tra = (minimo: number, valore: number, massimo: number) =>
  Math.min(massimo, Math.max(minimo, valore));

/** Trascina un angolo: quello opposto resta fermo, e il riquadro non esce dalla foto. */
export function spostaAngolo(r: Riquadro, angolo: Angolo, dx: number, dy: number): Riquadro {
  let [sinistra, destra, sopra, sotto] = [r.x, r.x + r.w, r.y, r.y + r.h];
  if (angolo.endsWith('sinistra')) sinistra = tra(0, sinistra + dx, destra - LATO_MINIMO);
  else destra = tra(sinistra + LATO_MINIMO, destra + dx, 1);
  if (angolo.startsWith('alto')) sopra = tra(0, sopra + dy, sotto - LATO_MINIMO);
  else sotto = tra(sopra + LATO_MINIMO, sotto + dy, 1);
  return { x: sinistra, y: sopra, w: destra - sinistra, h: sotto - sopra };
}

/** Allarga di un margine per lato, senza uscire dalla foto. */
export function allarga(r: Riquadro, orizzontale: number, verticale: number): Riquadro {
  const x = Math.max(0, r.x - orizzontale);
  const y = Math.max(0, r.y - verticale);
  return {
    x,
    y,
    w: Math.min(1, r.x + r.w + orizzontale) - x,
    h: Math.min(1, r.y + r.h + verticale) - y,
  };
}

/** Lo stesso riquadro dopo aver girato la foto di 90 gradi in senso orario. */
export const gira = ({ x, y, w, h }: Riquadro): Riquadro => ({ x: 1 - y - h, y: x, w: h, h: w });

/**
 * Le zone della foto da mostrare per far vedere queste righe. Righe vicine stanno in una zona
 * sola; quelle lontane, come nome e cognome ai due lati del titolo, in zone separate, così ognuna
 * si vede grande.
 */
export function zone(righe: Riquadro[]): Riquadro[] {
  const unite: Riquadro[] = [];
  for (const riga of righe.toSorted((a, b) => a.y - b.y)) {
    const sopra = unite.at(-1);
    if (!sopra || riga.y - (sopra.y + sopra.h) > 2 * riga.h) {
      unite.push(riga);
      continue;
    }
    const x = Math.min(sopra.x, riga.x);
    const w = Math.max(sopra.x + sopra.w, riga.x + riga.w) - x;
    const h = Math.max(sopra.y + sopra.h, riga.y + riga.h) - sopra.y;
    unite[unite.length - 1] = { x, y: sopra.y, w, h };
  }
  const corpo = Math.min(...righe.map((r) => r.h));
  return unite.map((zona) => allarga(zona, 0.02, Math.max(0.006, corpo * 0.35)));
}
