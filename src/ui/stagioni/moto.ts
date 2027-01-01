import type { Effetto } from '../../dominio/stagioni';

// Forme, quantità e traiettorie degli effetti di stagione: numeri scelti dall'utente guardandoli
// muoversi, da non ritoccare. I colori sono in `variabili.css`, sotto `[data-stagione]`.

const BRACCIO = 'M0-9V9M0-5.6L-2.4-8M0-5.6L2.4-8M0 5.6L-2.4 8M0 5.6L2.4 8';
const colore = (k: number) => `var(--c${k % 2 ? 1 : 2})`;

const cristallo = (k: number) =>
  `<g fill="none" stroke="${colore(k)}" stroke-width="1.3" stroke-linecap="round">${[0, 60, 120]
    .map((gradi) => `<path transform="rotate(${gradi})" d="${BRACCIO}"/>`)
    .join('')}</g>`;

/** Il pezzo numero `k`, in un quadro da -10 a 10. Nella neve uno su quattro è un cristallo. */
const FORME: Record<Effetto, (k: number) => string> = {
  neve: (k) => (k % 4 ? '<circle r="3.4" fill="var(--c1)"/>' : cristallo((k / 4) % 2)),
  petali: (k) => `<path fill="${colore(k)}" d="M0-9C6-6 7 3 0 9C-7 3-6-6 0-9Z"/>`,
  foglie: (k) =>
    `<path fill="${colore(k)}" d="M0-10C7-5 7 4 0 9C-7 4-7-5 0-10Z"/><path d="M0-7V12" stroke="var(--fondo)" stroke-width="1" fill="none"/>`,
  lucciole: () =>
    '<circle r="8" fill="var(--c2)" opacity=".18"/><circle r="4.6" fill="var(--c2)" opacity=".3"/><circle r="2.1" fill="var(--c1)"/>',
};
export const disegno = (effetto: Effetto, k: number): string =>
  `<svg viewBox="-10 -10 20 20">${FORME[effetto](k)}</svg>`;

const tra = (a: number, b: number) => a + Math.random() * (b - a);

/** Quanto è largo il pezzo numero `k`, in pixel. */
export function lato(effetto: Effetto, k: number): number {
  if (effetto === 'neve') return k % 4 ? tra(3, 7) : tra(13, 20);
  return effetto === 'lucciole' ? tra(18, 30) : tra(11, 19);
}

const QUANTI: Record<Effetto, number> = { neve: 80, petali: 28, foglie: 22, lucciole: 24 };
/** Sugli schermi larghi ce ne sono di più, fino a 1,7 volte. */
export const quanti = (effetto: Effetto, larghezza: number): number =>
  Math.round(QUANTI[effetto] * Math.min(1.7, Math.max(1, larghezza / 600)));

/** Ciò che si sorteggia a ogni passaggio. Le posizioni sono parti dello schermo: girandolo valgono ancora. */
export function sorteggia(effetto: Effetto) {
  const neve = effetto === 'neve';
  return {
    x: tra(-0.05, 1),
    y: tra(0.12, 0.95),
    onda: tra(14, neve ? 30 : 60),
    fase: tra(0, 6.28),
    giri: (Math.random() < 0.5 ? -1 : 1) * (neve ? tra(40, 120) : tra(160, 420)),
    largo: tra(30, 90),
    alto: tra(20, 60),
  };
}
export type Sorte = ReturnType<typeof sorteggia>;

export const durata = (effetto: Effetto): number =>
  tra(9_000, 15_000) * (effetto === 'lucciole' ? 0.8 : 1);

/** Dopo quanto entra la prima volta: un terzo subito, gli altri a poco a poco. */
export const attesa = (k: number, totale: number): number =>
  tra(0, k < totale / 3 ? 1_500 : 11_000);

const PASSI = 16;

/** Un passaggio intero: le lucciole vagano accendendosi, tutto il resto attraversa lo schermo. */
export function passaggio(
  effetto: Effetto,
  forza: number,
  s: Sorte,
  larghezza: number,
  altezza: number,
): Keyframe[] {
  const x = s.x * larghezza;
  return Array.from({ length: PASSI + 1 }, (_, n) => {
    const t = n / PASSI;
    if (effetto === 'lucciole') {
      const dx = x + s.largo * Math.sin(s.fase + t * 5);
      const dy = s.y * altezza + s.alto * Math.sin(s.fase * 2 + t * 7) - 40 * t;
      const luce = 0.25 + 0.75 * Math.max(0, Math.sin(s.fase + t * 16));
      return {
        transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`,
        opacity: n === 0 || n === PASSI ? 0 : forza * luce,
      };
    }
    const dx = x + s.onda * Math.sin(s.fase + t * 6.3) + larghezza * 0.06 * t;
    const dy = -30 + (altezza + 60) * t;
    return {
      transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(${(s.giri * t).toFixed(0)}deg)`,
      opacity: forza * Math.min(1, t * 8, (1 - t) * 5),
    };
  });
}
