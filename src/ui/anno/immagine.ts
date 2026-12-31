import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Formato } from '../../dominio/mosaico';
import type { Libro } from '../../dominio/schemi';
import { apriFoto } from '../../ocr/prepara';
import { useAspetto, useTinta } from '../aspetto';
import { colori, servizio, visibili } from '../dati';
import type { Fonte } from '../libreria/colori';
import { type Copertina, disegnaAnno, type Immagine, type Testi } from './disegna';
import { Raccolta, type Strumenti } from './raccolta';

const STRUMENTI: Strumenti = {
  qui: (id) => visibili.immagine(id),
  scarica: (id) => servizio.cercaCopertina(id),
  inRete: () => navigator.onLine !== false,
  misura: async (foto) => {
    const aperta = await apriFoto(foto);
    const misure = { larghezza: aperta.naturalWidth, altezza: aperta.naturalHeight };
    aperta.src = '';
    return misure;
  },
  fondo: (libro) => colori.di(libro)?.fondo ?? null,
};

/**
 * Le copertine e le loro misure. Quelle che non sono qui si scaricano prima di disegnare; se non ci
 * si riesce si riprova da soli quando torna la rete, o con `riprova`.
 */
export function useCopertine(libri: Libro[]) {
  const [giro, setGiro] = useState(0);
  const chiave = `${giro} ${libri.map(({ id, modificatoIl }) => `${id} ${modificatoIl}`).join()}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `chiave` dice già se i libri cambiano, e se si riprova.
  const raccolta = useMemo(() => new Raccolta(libri, STRUMENTI), [chiave]);
  useEffect(() => {
    void raccolta.avvia();
    return () => raccolta.ferma();
  }, [raccolta]);
  const stato = useSyncExternalStore(raccolta.osserva, raccolta.leggiStato);
  const riprova = useCallback(() => setGiro((n) => n + 1), []);
  const daRiprovare = stato.fase === 'pronta' && stato.mancanti.size > 0;
  useEffect(() => {
    if (!daRiprovare) return;
    window.addEventListener('online', riprova);
    return () => window.removeEventListener('online', riprova);
  }, [daRiprovare, riprova]);
  const fonte = useMemo<Fonte>(() => ({ copertina: raccolta.copertina, colori }), [raccolta]);
  return { stato, fonte, riprova };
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
  const tinta = useTinta();
  const temaScuro = useSyncExternalStore(osservaScuro, () => scuro.matches);
  const chiave = JSON.stringify([
    copertine?.map(({ libro: { id, modificatoIl }, foto }) => [id, modificatoIl, foto !== null]),
    testi,
    formato,
    aspetto,
    tinta,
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
