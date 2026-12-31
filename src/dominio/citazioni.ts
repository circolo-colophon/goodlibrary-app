import { type Cercabile, cerca, cercabile, type Trovati, testoDi } from './cerca';
import type { Citazione, Libro } from './schemi';

/** In ordine di pagina; quelle senza numero in fondo, nell'ordine in cui si sono aggiunte. */
export const perPagina = (citazioni: Citazione[]): Citazione[] =>
  citazioni.toSorted(
    (a, b) =>
      (a.pagina ?? Number.POSITIVE_INFINITY) - (b.pagina ?? Number.POSITIVE_INFINITY) ||
      (a.id < b.id ? -1 : 1),
  );

/** Una citazione con il libro da cui viene. */
export interface Citata {
  citazione: Citazione;
  libro: Libro;
}

/** Quelle dei libri dati, dall'ultima aggiunta. Ognuna deve essere di chi ha il libro. */
export function citateDa(libri: Libro[], citazioni: Citazione[], utente: string | null): Citata[] {
  const perId = new Map(libri.map((libro) => [libro.id, libro]));
  return citazioni
    .filter((citazione) => citazione.utente === utente)
    .flatMap((citazione) => {
      const libro = perId.get(citazione.libroId);
      return libro ? [{ citazione, libro }] : [];
    })
    .sort((a, b) => (a.citazione.id < b.citazione.id ? 1 : -1));
}

const pronti = new WeakMap<Citazione, Cercabile>();
/** Una citazione si cerca dal suo testo e da ciò che si sa del libro. */
function testiDi({ citazione, libro }: Citata): Cercabile[] {
  const pronto = pronti.get(citazione) ?? cercabile([citazione.testo]);
  pronti.set(citazione, pronto);
  return [pronto, testoDi(libro)];
}

export const preparaCitate = (citate: Citata[]): void => {
  for (const una of citate) testiDi(una);
};

export const cercaCitate = (citate: Citata[], cercato: string): Trovati<Citata> =>
  cerca(citate, cercato, testiDi);

/** `12` da ciò che si è scritto nella casella; `null` se è vuota, `undefined` se non è un numero. */
export function paginaScritta(testo: string): number | null | undefined {
  const pulito = testo.trim();
  if (!pulito) return null;
  return /^\d{1,5}$/.test(pulito) && Number(pulito) > 0 ? Number(pulito) : undefined;
}
