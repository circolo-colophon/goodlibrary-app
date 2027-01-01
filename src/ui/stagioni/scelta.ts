import { useSyncExternalStore } from 'react';

// Come l'aspetto, vale per questo dispositivo e non si sincronizza. All'inizio gli effetti ci sono.

const CHIAVE = 'effetti-stagione';
const ascoltatori = new Set<() => void>();
const osserva = (avvisa: () => void) => {
  ascoltatori.add(avvisa);
  return () => ascoltatori.delete(avvisa);
};

function conservata(): boolean {
  try {
    return localStorage.getItem(CHIAVE) !== 'no';
  } catch {
    return true;
  }
}
let accesi = conservata();

export const useEffettiAccesi = (): boolean => useSyncExternalStore(osserva, () => accesi);

export function accendiEffetti(si: boolean): void {
  accesi = si;
  try {
    localStorage.setItem(CHIAVE, si ? 'si' : 'no');
  } catch {
    // Senza spazio o in navigazione privata la scelta vale finché la pagina è aperta.
  }
  for (const avvisa of ascoltatori) avvisa();
}

const ridotto = matchMedia('(prefers-reduced-motion: reduce)');
const osservaRidotto = (avvisa: () => void) => {
  ridotto.addEventListener('change', avvisa);
  return () => ridotto.removeEventListener('change', avvisa);
};
/** Se sul dispositivo è attivo «Riduci movimento». */
export const useRidotto = (): boolean =>
  useSyncExternalStore(osservaRidotto, () => ridotto.matches);
