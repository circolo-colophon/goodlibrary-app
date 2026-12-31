import { useMemo, useSyncExternalStore } from 'react';
import type { Unione } from '../../archivio/archivio';
import type { Visibile } from '../../archivio/visibili';
import { possibiliDoppioni } from '../../dominio/confronta';
import type { Libro } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';

/** Le unioni fatte da quando l'app è aperta, dall'ultima: si possono ancora annullare. */
let fatte: readonly Unione[] = [];
const ascoltatori = new Set<() => void>();

function cambia(nuove: readonly Unione[]): void {
  fatte = nuove;
  for (const ascoltatore of ascoltatori) ascoltatore();
}
export const ricorda = (unione: Unione): void => cambia([unione, ...fatte]);
export const dimentica = (unione: Unione): void =>
  cambia(fatte.filter((altra) => altra !== unione));

const osserva = (ascoltatore: () => void) => {
  ascoltatori.add(ascoltatore);
  return () => ascoltatori.delete(ascoltatore);
};
export const useUnioni = (): readonly Unione[] => useSyncExternalStore(osserva, () => fatte);

/** Coppie di miei libri che sembrano lo stesso; `undefined` finché non si è letto l'archivio. */
export function useDoppioni(dati: Visibile | undefined): [Libro, Libro][] | undefined {
  return useMemo(
    () => dati && possibiliDoppioni(dati.libri.filter((libro) => eMio(libro, dati.io))),
    [dati],
  );
}
