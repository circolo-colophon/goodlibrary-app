import { useEffect, useState, useSyncExternalStore } from 'react';
import { Archivio } from '../archivio/archivio';
import type { NomeTabella } from '../archivio/deposito';
import { DepositoDexie } from '../archivio/depositoDexie';
import { COLORI, DepositoOsservato } from '../archivio/depositoOsservato';
import { giraFoto, normalizza, ritagliaFoto } from '../ocr/foto';
import { nuovoLettore } from '../ocr/lettore';
import { Servizio, type StatoServizio } from '../sync/servizio';
import { Sessione, type StatoSessione } from './aggiungi/sessione';
import { cercaAngoli, preparaCopertina } from './copertina/elabora';
import { RegistroColori, SCHEMA_COLORI } from './libreria/colori';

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
  cercaAngoli,
  preparaCopertina,
});

/** I colori dei dorsi: restano su questo dispositivo, mai tra i dati condivisi. */
export const colori = new RegistroColori({
  leggi: () => archivio.leggiMeta(COLORI, SCHEMA_COLORI),
  scrivi: (valore) => archivio.scriviMeta(COLORI, valore),
});

export function useSessione(): StatoSessione {
  return useSyncExternalStore(sessione.osserva, sessione.leggiStato);
}

export function useSync(): StatoServizio {
  return useSyncExternalStore(servizio.osserva, servizio.leggiStato);
}

/**
 * Legge dall'archivio e rilegge a ogni cambiamento, da qualunque parte arrivi. `undefined` finché
 * la prima lettura non è finita. `carica` va definita fuori dal componente o con `useCallback`, e
 * così `tabelle`: con quelle si rilegge solo se è cambiata una di loro.
 */
export function useDati<V>(
  carica: () => Promise<V>,
  tabelle?: readonly NomeTabella[],
): V | undefined {
  const [valore, setValore] = useState<V>();
  useEffect(() => {
    let attiva = true;
    let inCorso = false;
    let daRifare = false;
    // Cento cambiamenti ravvicinati, come durante uno scaricamento, non fanno cento letture.
    const rileggi = async () => {
      if (inCorso) {
        daRifare = true;
        return;
      }
      inCorso = true;
      do {
        daRifare = false;
        try {
          const nuovo = await carica();
          if (attiva && !daRifare) setValore(() => nuovo);
        } catch {
          // l'archivio che non si apre lo segnala già l'indicatore
        }
      } while (daRifare && attiva);
      inCorso = false;
    };
    void rileggi();
    const smetti = deposito.osserva((cambiate) => {
      if (!tabelle || tabelle.some((nome) => cambiate.has(nome))) void rileggi();
    });
    return () => {
      attiva = false;
      smetti();
    };
  }, [carica, tabelle]);
  return valore;
}
