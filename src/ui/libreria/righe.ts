import { type RefObject, useLayoutEffect, useState } from 'react';

/** Quanto si disegna oltre i bordi dello schermo, in pixel: chi scorre veloce non vede vuoti. */
const MARGINE = 700;

/**
 * Quali righe, tutte alte uguali, stanno sullo schermo o appena fuori: `[prima, dopo l'ultima]`.
 * Le altre non si disegnano, così duemila libri costano quanto una trentina.
 */
export function useRigheVisibili(
  contenitore: RefObject<HTMLElement | null>,
  righe: number,
  altezza: number,
): [number, number] {
  const [fascia, setFascia] = useState<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    let atteso = 0;
    const calcola = () => {
      atteso = 0;
      const nodo = contenitore.current;
      if (!nodo || !altezza) return;
      const sopra = nodo.getBoundingClientRect().top;
      const limita = (n: number) => Math.min(righe, Math.max(0, n));
      const prima = limita(Math.floor((-sopra - MARGINE) / altezza));
      const dopo = limita(Math.ceil((window.innerHeight - sopra + MARGINE) / altezza));
      setFascia((f) => (f[0] === prima && f[1] === dopo ? f : [prima, dopo]));
    };
    const chiedi = () => {
      atteso ||= requestAnimationFrame(calcola);
    };
    calcola();
    window.addEventListener('scroll', chiedi, { passive: true });
    window.addEventListener('resize', chiedi);
    // Ciò che sta sopra può cambiare altezza e spostare l'elenco senza che si scorra.
    const osservatore = new ResizeObserver(chiedi);
    osservatore.observe(document.body);
    return () => {
      cancelAnimationFrame(atteso);
      window.removeEventListener('scroll', chiedi);
      window.removeEventListener('resize', chiedi);
      osservatore.disconnect();
    };
  }, [contenitore, righe, altezza]);
  return fascia;
}

/** Richiama `misura` subito e ogni volta che il nodo cambia larghezza. */
export function useMisura<M>(
  contenitore: RefObject<HTMLElement | null>,
  misura: (nodo: HTMLElement) => M,
  uguali: (a: M, b: M) => boolean,
): M | null {
  const [valore, setValore] = useState<M | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `misura` e `uguali` sono fisse.
  useLayoutEffect(() => {
    const nodo = contenitore.current;
    if (!nodo) return;
    const aggiorna = () => {
      const nuovo = misura(nodo);
      setValore((prima) => (prima !== null && uguali(prima, nuovo) ? prima : nuovo));
    };
    aggiorna();
    const osservatore = new ResizeObserver(aggiorna);
    osservatore.observe(nodo);
    return () => osservatore.disconnect();
  }, [contenitore]);
  return valore;
}
