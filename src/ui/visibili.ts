import { useCallback } from 'react';
import type { NomeTabella } from '../archivio/deposito';
import type { Visibile } from '../archivio/visibili';
import { desiderati } from '../dominio/libreria';
import { colori, useDati, useSync, visibili } from './dati';

const TUTTE: NomeTabella[] = ['libri', 'letture', 'citazioni', 'utenti'];
const PERSONE: NomeTabella[] = ['libri', 'utenti'];

/**
 * I libri, le letture e le citazioni che chi usa l'app può vedere, con le persone del circolo; `undefined`
 * finché non si è letto. È l'unico modo in cui l'interfaccia conosce i libri degli altri.
 */
export function useVisibili(): Visibile | undefined {
  const { io, circolo } = useSync();
  const gestisce = circolo?.gestisce;
  // biome-ignore lint/correctness/useExhaustiveDependencies: chi si è e chi amministra non stanno in quelle tabelle, ma cambiano ciò che si vede.
  const carica = useCallback(async () => {
    await colori.carica();
    return visibili.tutto();
  }, [io, gestisce]);
  const dati = useDati(carica, TUTTE);
  // Appena cambia chi usa l'app, ciò che vedeva chi c'era prima non si mostra nemmeno un attimo.
  return dati?.io === io ? dati : undefined;
}

const pronti = new WeakMap<Visibile, ReadonlySet<string>>();
/** I libri, miei o degli amici, che chi li ha in libreria desidera soltanto. */
export function desideratiDi(dati: Visibile): ReadonlySet<string> {
  const voluti = pronti.get(dati) ?? desiderati(dati.libri, dati.letture);
  pronti.set(dati, voluti);
  return voluti;
}

/** Quante persone aspettano una risposta da me. */
export function useRichieste(): number {
  const { login, circolo } = useSync();
  const gestisce = circolo?.gestisce;
  // biome-ignore lint/correctness/useExhaustiveDependencies: come sopra.
  const carica = useCallback(() => visibili.relazioni(), [login, gestisce]);
  const relazioni = useDati(carica, PERSONE);
  if (!login || !relazioni) return 0;
  return [...relazioni].filter(
    ([altro, relazione]) => relazione === 'ricevuta' && !circolo?.usciti.includes(altro),
  ).length;
}
