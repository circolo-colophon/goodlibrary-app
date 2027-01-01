import { useEffect, useSyncExternalStore } from 'react';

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
/** Se la pagina aperta ha chiesto di non averne. */
let esclusi = false;
const avvisa = () => {
  for (const uno of ascoltatori) uno();
};

/** La scelta fatta in Impostazioni. */
export const useEffettiScelti = (): boolean => useSyncExternalStore(osserva, () => accesi);
/** Se adesso possono passare. */
export const useEffettiAccesi = (): boolean =>
  useSyncExternalStore(osserva, () => accesi && !esclusi);

/** Per una pagina che di solito ha gli effetti, finché `si` è vero. */
export function useSenzaEffetti(si: boolean): void {
  useEffect(() => {
    if (!si) return;
    esclusi = true;
    avvisa();
    return () => {
      esclusi = false;
      avvisa();
    };
  }, [si]);
}

export function accendiEffetti(si: boolean): void {
  accesi = si;
  try {
    localStorage.setItem(CHIAVE, si ? 'si' : 'no');
  } catch {
    // Senza spazio o in navigazione privata la scelta vale finché la pagina è aperta.
  }
  avvisa();
}

const ridotto = matchMedia('(prefers-reduced-motion: reduce)');
const osservaRidotto = (avvisa: () => void) => {
  ridotto.addEventListener('change', avvisa);
  return () => ridotto.removeEventListener('change', avvisa);
};
/** Se sul dispositivo è attivo «Riduci movimento». */
export const useRidotto = (): boolean =>
  useSyncExternalStore(osservaRidotto, () => ridotto.matches);
