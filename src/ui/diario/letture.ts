import { useMemo } from 'react';
import { type Finita, lettureFinite } from '../../dominio/diario';
import type { Utente } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { useSync } from '../dati';
import { useVisibili } from '../visibili';

/** Le letture finite di chi usa l'app, `undefined` finché non si sono lette, e il suo profilo. */
export function useFinite(): {
  finite: Finita[] | undefined;
  io: string | null;
  /** `null` anche per chi non si è ancora mai sincronizzato. */
  profilo: Utente | null;
} {
  const { io, fase } = useSync();
  const dati = useVisibili();
  const pronti = fase === 'avvio' ? undefined : dati;
  const finite = useMemo(
    () =>
      pronti &&
      lettureFinite(
        pronti.libri.filter((libro) => eMio(libro, io)),
        pronti.letture,
        io,
      ),
    [pronti, io],
  );
  const profilo = (io && pronti?.utenti.find(({ login }) => login === io)) || null;
  return { io, finite, profilo };
}
