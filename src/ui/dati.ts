import { useEffect, useState, useSyncExternalStore } from 'react';
import { Archivio } from '../archivio/archivio';
import { type Esportazione, esporta, importa } from '../archivio/copia';
import type { NomeTabella } from '../archivio/deposito';
import { DepositoDexie } from '../archivio/depositoDexie';
import { COLORI, DepositoOsservato, IMPRONTE } from '../archivio/depositoOsservato';
import { Visibili } from '../archivio/visibili';
import { eMio } from '../dominio/stesso';
import { giraFoto, normalizza, ritagliaFoto } from '../ocr/foto';
import { nuovoLettore } from '../ocr/lettore';
import { spianaFoto } from '../ocr/pagina';
import { Servizio, type StatoServizio } from '../sync/servizio';
import { RegistroImpronte, SCHEMA_IMPRONTE } from './aggiungi/impronte';
import { Sessione, type StatoSessione, type Strumenti } from './aggiungi/sessione';
import { SessioneCitazione, type StatoCitazione } from './citazioni/sessione';
import { cercaBordi, improntaSalvata, preparaCopertina } from './copertina/elabora';
import { type Fonte, RegistroColori, SCHEMA_COLORI } from './libreria/colori';
import { quiete } from './movimento';

const canale =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('goodlibrary-dati');
const deposito = new DepositoOsservato(new DepositoDexie(), canale);

const interno = new Archivio(deposito);
/** I modi di leggere tutto ciò che c'è sul dispositivo, anche di chi non è un amico. */
type Letture = 'elenca' | 'leggi' | 'voci' | 'leggiCopertina' | 'vociCopertine';
/** Per scrivere. Per leggere libri, letture e persone c'è solo `visibili`. */
export const archivio: Omit<Archivio, Letture> = interno;
export const visibili = new Visibili(deposito);
export const esportaLibreria = () => esporta(interno);
export const servizio = new Servizio(deposito);

/**
 * Come `esportaLibreria`, ma prima scarica le copertine che non si sono ancora mai viste qui. Se la
 * rete non c'è lascia perdere subito: una copia senza qualche copertina vale più di nessuna copia.
 */
export async function salvaCopia(
  avanzamento: (fatte: number, tutte: number) => void,
): Promise<Esportazione> {
  const { io, libri } = await visibili.tutto();
  const mancano: string[] = [];
  for (const libro of libri) {
    if (!eMio(libro, io) || !libro.copertina) continue;
    if (!(await visibili.immagine(libro.id))) mancano.push(libro.id);
  }
  let [prossima, fatte, fallite] = [0, 0, 0];
  const scarica = async () => {
    while (prossima < mancano.length && fallite < 3 && navigator.onLine !== false) {
      const id = mancano[prossima++] as string;
      if (!(await servizio.copertina(id))) fallite++;
      avanzamento(++fatte, mancano.length);
    }
  };
  if (servizio.leggiStato().login) await Promise.all([scarica(), scarica(), scarica(), scarica()]);
  return esportaLibreria();
}

/** Aggiunge ciò che manca. Ciò che è diverso lo restituisce, senza toccarlo. */
export const ripristinaCopia = (zip: Blob) => importa(interno, zip);
/** Un motore solo per tutta l'app: due insieme riempirebbero la memoria del telefono. */
export const lettore = nuovoLettore();
const strumenti: Strumenti = {
  archivio: interno,
  lettore,
  normalizza,
  giraFoto,
  ritagliaFoto,
  cercaBordi,
  preparaCopertina,
};
/** Il libro che si sta aggiungendo: uno solo, anche cambiando pagina. */
export const sessione = new Sessione(strumenti);
/** Quello già in libreria di cui si stanno fotografando le pagine che mancavano. */
export const completamento = new Sessione(strumenti, 'completa');

/** La citazione che si sta aggiungendo: anche questa una sola, qualunque sia il libro. */
export const citazione = new SessioneCitazione({
  archivio: interno,
  lettore,
  spianaFoto,
  giraFoto,
});

/** I colori dei dorsi: restano su questo dispositivo, mai tra i dati condivisi. */
export const colori = new RegistroColori({
  leggi: () => archivio.leggiMeta(COLORI, SCHEMA_COLORI),
  scrivi: (valore) => archivio.scriviMeta(COLORI, valore),
});

/** Le copertine dei libri che si possono vedere, scaricate quando servono. */
export const fonte: Fonte = { copertina: (id) => servizio.copertina(id), colori };

/** Le impronte delle copertine: anche queste solo su questo dispositivo. */
export const impronte = new RegistroImpronte({
  leggi: () => archivio.leggiMeta(IMPRONTE, SCHEMA_IMPRONTE),
  scrivi: (valore) => archivio.scriviMeta(IMPRONTE, valore),
  mia: (id) => servizio.copertina(id),
  diAmico: (id) => visibili.immagine(id),
  calcola: improntaSalvata,
  quiete,
});

export function useSessione(quale = sessione): StatoSessione {
  return useSyncExternalStore(quale.osserva, quale.leggiStato);
}

export function useCitazione(): StatoCitazione {
  return useSyncExternalStore(citazione.osserva, citazione.leggiStato);
}

export function useSync(): StatoServizio {
  return useSyncExternalStore(servizio.osserva, servizio.leggiStato);
}

/** Mentre si scarica, quante volte la durata dell'ultima lettura si aspetta prima della prossima. */
const RILETTURE = 8;
/** In millisecondi: quanto può restare indietro una pagina. */
const PAUSA_MASSIMA = 3_000;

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
    let durata = 0;
    // Cento cambiamenti ravvicinati, come durante uno scaricamento, non fanno cento letture.
    const rileggi = async () => {
      if (inCorso) {
        daRifare = true;
        return;
      }
      inCorso = true;
      do {
        // Mentre arrivano molti libri chi scrive aspetta chi legge: senza una pausa, in un circolo
        // grande, il primo ingresso durerebbe quattro volte tanto. Nell'uso di ogni giorno non c'è attesa.
        if (servizio.leggiStato().avanzamento && durata) {
          const pausa = Math.min(RILETTURE * durata, PAUSA_MASSIMA);
          await new Promise((fatto) => setTimeout(fatto, pausa));
        }
        daRifare = false;
        const inizio = performance.now();
        try {
          const nuovo = await carica();
          if (attiva && !daRifare) setValore(() => nuovo);
        } catch {
          // l'archivio che non si apre lo segnala già l'indicatore
        }
        durata = performance.now() - inizio;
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
