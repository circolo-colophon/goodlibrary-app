import type { Sfondo } from '../../dominio/emblemi';

// I motivi di sfondo di un medaglione, in una cornice di 100 x 100 con il centro a 50. Sono disegni
// regolari: qui ci sono le loro misure, non centinaia di forme uguali.

export interface Motivo {
  d: string;
  /** Una linea, tante forme piccole, oppure forme larghe, che vogliono un colore più leggero. */
  tipo: 'linea' | 'fine' | 'largo';
}

/** Un disegnino ripetuto sulle righe. `dove` dà le posizioni in orizzontale di ogni riga. */
function righe(
  { da, passo, quante }: { da: number; passo: number; quante: number },
  dove: (riga: number) => { da: number; passo: number },
  forma: (x: number, y: number) => string,
): string {
  let d = '';
  for (let riga = 0; riga < quante; riga++) {
    const y = da + riga * passo;
    const orizzontale = dove(riga);
    for (let x = orizzontale.da; x < 100; x += orizzontale.passo) {
      // Fuori dal cerchio non si vedrebbe.
      if (Math.hypot(x + 6 - 50, y - 50) < 56) d += forma(Number(x.toFixed(1)), y);
    }
  }
  return d;
}

const pari = (riga: number) => riga % 2 === 0;

function raggi(): string {
  const punto = (gradi: number) => {
    const angolo = (gradi * Math.PI) / 180;
    return `${(50 + 50 * Math.cos(angolo)).toFixed(1)} ${(50 + 50 * Math.sin(angolo)).toFixed(1)}`;
  };
  let d = '';
  for (let gradi = 0; gradi < 360; gradi += 15) {
    d += `M50 50L${punto(gradi)}A50 50 0 0 1 ${punto(gradi + 7.5)}Z`;
  }
  return d;
}

export const MOTIVI: Record<Exclude<Sfondo, 'unita'>, Motivo> = {
  raggi: { d: raggi(), tipo: 'largo' },
  squame: {
    d: righe(
      { da: 0, passo: 7, quante: 16 },
      (riga) => ({ da: pari(riga) ? -13.6 : -6.6, passo: 14 }),
      (x, y) => `M${x} ${y}a6.6 6.6 0 0 1 13.2 0m-10.2 0a3.6 3.6 0 0 1 7.2 0`,
    ),
    tipo: 'linea',
  },
  stelle: {
    d: righe(
      { da: 2.4, passo: 9, quante: 11 },
      (riga) => ({ da: pari(riga) ? 1 : 8, passo: 14 }),
      (x, y) => `M${x} ${y}l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7Z`,
    ),
    tipo: 'fine',
  },
  gradini: {
    d: righe(
      { da: -2, passo: 8, quante: 14 },
      () => ({ da: 2, passo: 12 }),
      (x, y) => `M${x} ${y}h4v-4h4v4h4M${x + 2} ${y + 3}h4v-4`,
    ),
    tipo: 'linea',
  },
};

/** Le 48 tacche del bordo. */
export const TACCHE = Array.from({ length: 48 }, (_, i) => {
  const angolo = (i * Math.PI) / 24;
  const punto = (raggio: number) =>
    `${(50 + raggio * Math.cos(angolo)).toFixed(2)} ${(50 + raggio * Math.sin(angolo)).toFixed(2)}`;
  return `M${punto(42.5)}L${punto(46)}`;
}).join('');
