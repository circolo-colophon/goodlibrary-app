import { useEffect, useSyncExternalStore } from 'react';

// Chi mostra un avviso lo dice qui, così l'invito a guardare il proprio anno non compare mai
// insieme a un altro. `undefined` vuol dire che ancora non si sa: nel dubbio si aspetta.

const presenti = new Map<string, boolean | undefined>();
const ascoltatori = new Set<() => void>();

function segna(nome: string, presente: boolean | undefined, togli = false): void {
  if (togli) presenti.delete(nome);
  else presenti.set(nome, presente);
  for (const avvisa of ascoltatori) avvisa();
}

/** Da chiamare in ogni componente che mostra un avviso, prima di decidere se disegnarlo. */
export function useAvviso(nome: string, presente: boolean | undefined): void {
  useEffect(() => segna(nome, presente), [nome, presente]);
  useEffect(() => () => segna(nome, false, true), [nome]);
}

const osserva = (avvisa: () => void) => {
  ascoltatori.add(avvisa);
  return () => ascoltatori.delete(avvisa);
};

/** Se nella pagina c'è già un avviso oltre a `mio`, o potrebbe comparire tra un attimo. */
export const useAltriAvvisi = (mio?: string): boolean =>
  useSyncExternalStore(osserva, () =>
    [...presenti].some(([nome, presente]) => nome !== mio && presente !== false),
  );
