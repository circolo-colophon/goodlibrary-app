import { useEffect, useState, useSyncExternalStore } from 'react';
import { Archivio } from '../archivio/archivio';
import { DepositoDexie } from '../archivio/depositoDexie';
import { DepositoOsservato } from '../archivio/depositoOsservato';
import { creaMiniatura } from '../archivio/miniatura';
import { giraFoto, normalizza, ritagliaFoto } from '../ocr/foto';
import { nuovoLettore } from '../ocr/lettore';
import { Servizio, type StatoServizio } from '../sync/servizio';
import { Sessione, type StatoSessione } from './aggiungi/sessione';

const canale =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('goodlibrary-dati');
const deposito = new DepositoOsservato(new DepositoDexie(), canale);

export const archivio = new Archivio(deposito);
export const servizio = new Servizio(deposito);
/** Il libro che si sta aggiungendo: uno solo, anche cambiando pagina. */
export const sessione = new Sessione({
  archivio,
  lettore: nuovoLettore(),
  normalizza,
  giraFoto,
  ritagliaFoto,
  creaMiniatura,
});

export function useSessione(): StatoSessione {
  return useSyncExternalStore(sessione.osserva, sessione.leggiStato);
}

export function useSync(): StatoServizio {
  return useSyncExternalStore(servizio.osserva, servizio.leggiStato);
}

/**
 * Legge dall'archivio e rilegge a ogni cambiamento, da qualunque parte arrivi. `undefined` finché
 * la prima lettura non è finita. `carica` va definita fuori dal componente o con `useCallback`.
 */
export function useDati<V>(carica: () => Promise<V>): V | undefined {
  const [valore, setValore] = useState<V>();
  useEffect(() => {
    let attuale = 0;
    const rileggi = () => {
      const questa = ++attuale;
      carica().then(
        (nuovo) => questa === attuale && setValore(() => nuovo),
        () => {}, // l'archivio che non si apre lo segnala già l'indicatore
      );
    };
    rileggi();
    const smetti = deposito.osserva(rileggi);
    return () => {
      attuale = -1;
      smetti();
    };
  }, [carica]);
  return valore;
}
