import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ritrova, type Trovato } from '../../dominio/ritrova';
import { eMio } from '../../dominio/stesso';
import { impronteDaFoto } from '../copertina/elabora';
import { RITOCCO_INIZIALE, type Ritocco } from '../copertina/ritocco';
import { impronte } from '../dati';
import { desideratiDi, useVisibili } from '../visibili';
import { daLeggere, incollato } from './bozza';
import { lettoDa } from './confronto';
import type { Lettura } from './modulo';
import type { StatoSessione } from './sessione';

const NESSUNO: Trovato[] = [];

/** Calcola in sottofondo le impronte che mancano, finché la pagina è aperta. */
export function useImpronte(): void {
  const dati = useVisibili();
  useEffect(() => {
    if (dati) void impronte.aggiorna(dati.libri, dati.io);
  }, [dati]);
}

/** Le impronte della foto appena fatta; `null` finché non sono pronte. */
function useImpronteFoto(foto: Blob | undefined, ritocco: Ritocco | null): Int8Array[] | null {
  const [pronte, setPronte] = useState<{ foto: Blob; valori: Int8Array[] } | null>(null);
  useEffect(() => {
    if (!foto) return;
    let attivo = true;
    impronteDaFoto(foto, ritocco ?? RITOCCO_INIZIALE).then(
      (valori) => attivo && setPronte({ foto, valori }),
      () => {}, // resta il confronto sul testo
    );
    return () => {
      attivo = false;
    };
  }, [foto, ritocco]);
  return pronte && pronte.foto === foto ? pronte.valori : null;
}

/**
 * I libri, miei e degli amici, che sembrano quello che si sta aggiungendo. Si ricalcola quando
 * cambiano la copertina, il titolo o gli autori, e appena un'amicizia finisce.
 */
export function useRitrovati(stato: StatoSessione, lettura: Lettura): Trovato[] {
  const { bozza, immagini, inArrivo } = stato;
  const dati = useVisibili();
  const foto = useImpronteFoto(immagini.copertina, bozza.ritocco);
  const versione = useSyncExternalStore(impronte.osserva, impronte.versione);
  const { scelte } = bozza;
  const copertina = bozza.foto.copertina;
  const frontespizio = bozza.foto.frontespizio;
  // Prima della lettura la foto può essere girata, e manca ciò che esclude i libri della stessa collana.
  const pronta = !inArrivo.includes('copertina') && !daLeggere(copertina);
  const attiva = pronta && !bozza.risposto && bozza.passo !== 'copia' && stato.fase === 'aperta';
  const letto = useMemo(
    () =>
      lettoDa(
        {
          ...(copertina && { copertina: copertina.righe }),
          ...(frontespizio && { frontespizio: frontespizio.righe }),
        },
        lettura.estrazione,
        { titolo: scelte.titolo, autori: scelte.autori },
      ),
    [copertina, frontespizio, lettura.estrazione, scelte.titolo, scelte.autori],
  );
  const serve = Boolean(copertina || letto.titolo.trim() || incollato(bozza));
  // Mentre si scrive un titolo la tastiera viene prima.
  const cercato = useDeferredValue(letto);
  // Un amico che lo desidera soltanto non ce l'ha. Il mio desiderio invece va ritrovato: ora ce l'ho.
  const libri = useMemo(() => {
    if (!dati) return null;
    const voluti = desideratiDi(dati);
    return dati.libri.filter((libro) => eMio(libro, dati.io) || !voluti.has(libro.id));
  }, [dati]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `versione` dice che c'è un'impronta nuova.
  return useMemo(
    () =>
      attiva && serve && dati && libri
        ? ritrova(cercato, foto, libri, dati.io, impronte.di)
        : NESSUNO,
    [attiva, serve, dati, libri, cercato, foto, versione],
  );
}
