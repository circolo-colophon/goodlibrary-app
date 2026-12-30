import { useSyncExternalStore } from 'react';
import type { Svuotata } from '../../archivio/archivio';

/** La libreria cancellata da quando l'app è aperta: finché resta in memoria si può annullare. */
let ultima: Svuotata | null = null;
const ascoltatori = new Set<() => void>();

export function ricorda(svuotata: Svuotata | null): void {
  ultima = svuotata;
  for (const ascoltatore of ascoltatori) ascoltatore();
}

const osserva = (ascoltatore: () => void) => {
  ascoltatori.add(ascoltatore);
  return () => ascoltatori.delete(ascoltatore);
};
export const useCancellata = (): Svuotata | null => useSyncExternalStore(osserva, () => ultima);
