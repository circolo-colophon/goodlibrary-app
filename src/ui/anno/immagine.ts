import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Formato } from '../../dominio/mosaico';
import type { Libro } from '../../dominio/schemi';
import { apriFoto } from '../../ocr/prepara';
import { useAspetto } from '../aspetto';
import type { Fonte } from '../libreria/colori';
import {
  type Copertina,
  disegnaAnno,
  type Immagine,
  MISURE_CARTONCINO,
  type Testi,
} from './disegna';

/** Quante copertine si leggono insieme. */
const INSIEME = 4;

export interface Copertine {
  perId: ReadonlyMap<string, Copertina>;
  lette: number;
  /** Hanno una foto, ma non è su questo dispositivo e non si è potuta scaricare. */
  mancanti: number;
}

/** Le copertine e le loro misure. Restano compresse: aperte tutte insieme sarebbero troppe. */
export function useCopertine(
  libri: Libro[],
  fonte: Fonte,
): { pronte: Copertine | null; lette: number } {
  const chiave = libri.map(({ id, modificatoIl }) => `${id} ${modificatoIl}`).join();
  const [stato, setStato] = useState<{ chiave: string; pronte: Copertine | null; lette: number }>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: `chiave` dice già se i libri cambiano.
  useEffect(() => {
    let attiva = true;
    const perId = new Map<string, Copertina>();
    let [prossimo, mancanti] = [0, 0];
    const leggi = async () => {
      while (attiva && prossimo < libri.length) {
        const libro = libri[prossimo++] as Libro;
        const foto = libro.copertina ? await fonte.copertina(libro.id).catch(() => null) : null;
        const aperta = foto && (await apriFoto(foto).catch(() => null));
        if (libro.copertina && !aperta) mancanti++;
        const misure = aperta
          ? { larghezza: aperta.naturalWidth, altezza: aperta.naturalHeight }
          : MISURE_CARTONCINO;
        if (aperta) aperta.src = '';
        const fondo = fonte.colori.di(libro)?.fondo ?? null;
        perId.set(libro.id, { libro, foto: aperta ? foto : null, ...misure, fondo });
        if (attiva) setStato({ chiave, pronte: null, lette: perId.size });
      }
    };
    void Promise.all(Array.from({ length: INSIEME }, leggi)).then(() => {
      if (attiva) {
        const pronte = { perId, lette: perId.size, mancanti };
        setStato({ chiave, pronte, lette: perId.size });
      }
    });
    return () => {
      attiva = false;
    };
  }, [chiave, fonte]);
  return stato?.chiave === chiave ? stato : { pronte: null, lette: 0 };
}

const scuro = matchMedia('(prefers-color-scheme: dark)');
const osservaScuro = (avvisa: () => void) => {
  scuro.addEventListener('change', avvisa);
  return () => scuro.removeEventListener('change', avvisa);
};

export interface Pronta extends Immagine {
  /** Preparato prima del tocco: su iPhone la condivisione deve partire subito. */
  file: File;
}

/**
 * L'immagine, ridisegnata a ogni cambiamento. Finché la nuova non è pronta resta quella di prima, con
 * `aggiornata` falso: non si deve poter condividere una cosa diversa da quella scelta.
 */
export function useImmagine(
  copertine: Copertina[] | null,
  testi: Testi,
  formato: Formato,
): { immagine: Pronta | null; aggiornata: boolean; errore: string | null } {
  const aspetto = useAspetto();
  const temaScuro = useSyncExternalStore(osservaScuro, () => scuro.matches);
  const chiave = JSON.stringify([
    copertine?.map(({ libro: { id, modificatoIl } }) => [id, modificatoIl]),
    testi,
    formato,
    aspetto,
    temaScuro,
  ]);
  const [stato, setStato] = useState<{
    chiave: string;
    immagine: Pronta | null;
    errore: string | null;
  }>({ chiave: '', immagine: null, errore: null });
  // biome-ignore lint/correctness/useExhaustiveDependencies: `chiave` riassume tutto ciò che si disegna.
  useEffect(() => {
    if (!copertine?.length) return;
    const controllo = new AbortController();
    disegnaAnno(copertine, testi, formato, controllo.signal).then(
      (fatta) => {
        if (!fatta || controllo.signal.aborted) return;
        const nome = `il-mio-${testi.anno}-in-libri${formato === 'storia' ? '-storia' : ''}.jpg`;
        const file = new File([fatta.jpeg], nome, { type: 'image/jpeg' });
        setStato({ chiave, immagine: { ...fatta, file }, errore: null });
      },
      () => {
        if (controllo.signal.aborted) return;
        const errore = 'Non riesco a creare l’immagine. Chiudi altre app e riprova.';
        setStato({ chiave, immagine: null, errore });
      },
    );
    return () => controllo.abort();
  }, [chiave, copertine === null]);
  if (!copertine?.length) return { immagine: null, aggiornata: false, errore: null };
  return { ...stato, aggiornata: stato.chiave === chiave && stato.immagine !== null };
}
