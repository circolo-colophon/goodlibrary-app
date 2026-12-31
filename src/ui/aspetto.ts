import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export type Aspetto = 'vetrina' | 'scaffale';

export const ASPETTI: Record<Aspetto, { nome: string; descrizione: string }> = {
  vetrina: { nome: 'Vetrina', descrizione: 'Le copertine in griglia, chiara o scura.' },
  scaffale: { nome: 'Scaffale', descrizione: 'I libri di costa sulle mensole, sempre scuro.' },
};

const ascoltatori = new Set<() => void>();
const osserva = (avvisa: () => void) => {
  ascoltatori.add(avvisa);
  return () => ascoltatori.delete(avvisa);
};

/** Una preferenza di questo dispositivo: non si sincronizza. */
export function useAspetto(): Aspetto {
  return useSyncExternalStore(osserva, window.aspetto.leggi);
}

/** Anche questa vale solo qui, e ogni aspetto ha la sua. */
export function useTinta(): string {
  return useSyncExternalStore(osserva, window.aspetto.colore);
}

export function scegliTinta(tinta: string): void {
  window.aspetto.scegliColore(tinta);
  for (const avvisa of ascoltatori) avvisa();
}

/** Con `subito` niente dissolvenza: durante quella un pulsante radio tornerebbe indietro un attimo. */
export function scegliAspetto(aspetto: Aspetto, { subito = false } = {}): void {
  if (aspetto === window.aspetto.leggi()) return;
  const cambia = () =>
    flushSync(() => {
      window.aspetto.scegli(aspetto);
      for (const avvisa of ascoltatori) avvisa();
    });
  const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (subito || fermo || !document.startViewTransition) cambia();
  else document.startViewTransition(cambia);
}

/** Barra laterale o in alto al posto di quella in basso. In em: conta anche il testo ingrandito. */
const largo = matchMedia('(min-width: 56.25em)');
const osservaLargo = (avvisa: () => void) => {
  largo.addEventListener('change', avvisa);
  return () => largo.removeEventListener('change', avvisa);
};
export const useLargo = (): boolean => useSyncExternalStore(osservaLargo, () => largo.matches);
