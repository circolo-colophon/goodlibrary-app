import { fermo } from './movimento';

/*
 * Passando da una voce del menu all'altra la pagina nuova entra un poco di lato. Si muove il
 * contenuto vero, non una sua fotografia: così si può toccare subito.
 */

const ENTRATA: KeyframeAnimationOptions = {
  duration: 280,
  easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
};
let scorrimento: Animation | null = null;

/** `verso` è 1 se la voce nuova sta dopo quella di prima. */
export function scorri(contenuto: HTMLElement, verso: 1 | -1): void {
  scorrimento?.cancel();
  if (fermo()) return;
  scorrimento = contenuto.animate(
    [
      { opacity: 0, transform: `translateX(${verso * 1.75}rem)` },
      { opacity: 1, transform: 'none' },
    ],
    ENTRATA,
  );
}

/** Prima di misurare dove stanno le cose nella pagina. */
export const finisciScorrimento = (): void => scorrimento?.finish();

const SEGNO: KeyframeAnimationOptions = {
  duration: 320,
  easing: 'cubic-bezier(0.3, 0, 0.1, 1)',
  pseudoElement: '::after',
};

/** Il segno della voce attiva parte da quella di prima. È il suo `::after`, largo quanto lei. */
export function spostaSegno(prima: HTMLElement, dopo: HTMLElement): void {
  if (fermo()) return;
  const [da, a] = [prima.getBoundingClientRect(), dopo.getBoundingClientRect()];
  if (!da.width || !a.width) return;
  const sposta = `translate(${da.left - a.left}px, ${da.top - a.top}px)`;
  dopo.animate(
    [{ transform: `${sposta} scaleX(${da.width / a.width})` }, { transform: 'none' }],
    SEGNO,
  );
}
