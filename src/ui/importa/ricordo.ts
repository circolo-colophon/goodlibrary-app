import { useSyncExternalStore } from 'react';
import type { Importazione } from '../../archivio/archivio';

/** Le importazioni da quando l'app è aperta: finché restano in memoria si annullano, dall'ultima. */
let fatte: readonly Importazione[] = [];
const ascoltatori = new Set<() => void>();

function cambia(nuove: readonly Importazione[]): void {
  fatte = nuove;
  for (const ascoltatore of ascoltatori) ascoltatore();
}
export const ricorda = (importazione: Importazione) => cambia([...fatte, importazione]);
export const dimentica = (importazione: Importazione) =>
  cambia(fatte.filter((una) => una !== importazione));

const osserva = (ascoltatore: () => void) => {
  ascoltatori.add(ascoltatore);
  return () => ascoltatori.delete(ascoltatore);
};
/** L'ultima di `io`: chi è entrato al posto di un altro non può annullare ciò che ha fatto lui. */
export const useImportata = (io: string | null): Importazione | null =>
  useSyncExternalStore(osserva, () => fatte).findLast((una) => una.io === io) ?? null;
