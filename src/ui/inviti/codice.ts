import { useSyncExternalStore } from 'react';

// Un invito contiene la chiave del circolo. Dall'indirizzo passa subito qui, in memoria: non resta
// nella barra, e chiudendo la pagina sparisce. La cronologia generale del browser invece può tenere il
// link così com'è stato aperto (Chrome lo fa), e una pagina non può impedirlo.

let ricevuto: string | null = null;
const ascoltatori = new Set<() => void>();

export function mettiCodice(codice: string | null): void {
  ricevuto = codice;
  for (const avvisa of ascoltatori) avvisa();
}

function ritira(): void {
  const codice = /^#\/?invito\/(.+)$/.exec(window.location.hash)?.[1];
  if (!codice) return;
  const { pathname, search } = window.location;
  history.replaceState(history.state, '', `${pathname}${search}#/invito`);
  mettiCodice(codice);
}

/**
 * Da chiamare prima di disegnare la pagina. Così ascolta anche prima di `usePosizione`, che quando
 * un invito arriva ad app già aperta trova l'indirizzo già ripulito.
 */
export function ascoltaInviti(): void {
  window.addEventListener('hashchange', ritira);
  ritira();
}

const osserva = (avvisa: () => void) => {
  ascoltatori.add(avvisa);
  return () => ascoltatori.delete(avvisa);
};
/** L'ultimo invito ricevuto, com'è arrivato: può anche non essere valido. */
export const useCodice = (): string | null => useSyncExternalStore(osserva, () => ricevuto);

export const linkInvito = (codice: string): string =>
  `${window.location.origin}${import.meta.env.BASE_URL}#/invito/${codice}`;
