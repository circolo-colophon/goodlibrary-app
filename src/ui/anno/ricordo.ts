import { useSyncExternalStore } from 'react';
import {
  cambiaRicordo,
  RICORDO,
  type Ricordo,
  type RicordoAnno,
  SCHEMA_RICORDO,
} from '../../dominio/anno';
import { oggi } from '../../dominio/date';
import { archivio, sessione, useDati } from '../dati';

const TABELLE = ['meta'] as const;

const leggi = () => archivio.leggiMeta(RICORDO, SCHEMA_RICORDO);
const carica = async (): Promise<{ ricordo: Ricordo | null }> => {
  // Serve all'invito, che non deve comparire se c'è un libro a metà.
  await sessione.guarda();
  return { ricordo: await leggi() };
};

/** `undefined` finché non si è letto. */
export const useRicordo = () => useDati(carica, TABELLE);

let coda: Promise<void> = Promise.resolve();

/** Una alla volta: due scelte veloci non devono cancellarsi a vicenda. */
export function ricorda(io: string | null, anno: number, parte: Partial<RicordoAnno>): void {
  coda = coda
    .then(async () => archivio.scriviMeta(RICORDO, cambiaRicordo(await leggi(), io, anno, parte)))
    // Senza spazio la scelta non si ricorda, ma l'immagine si fa lo stesso.
    .catch(() => {});
}

const osservaGiorno = (avvisa: () => void) => {
  document.addEventListener('visibilitychange', avvisa);
  return () => document.removeEventListener('visibilitychange', avvisa);
};
/** Il giorno di oggi: un'app installata resta aperta per giorni e si riprende dov'era. */
export const useOggi = (): string => useSyncExternalStore(osservaGiorno, () => oggi());
