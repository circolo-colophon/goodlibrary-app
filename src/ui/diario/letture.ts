import { type Finita, lettureFinite } from '../../dominio/diario';
import { eMio } from '../../dominio/stesso';
import { useSync } from '../dati';
import { useVisibili } from '../visibili';

/** Le letture finite di chi usa l'app; `undefined` finché non si sono lette. */
export function useFinite(): { finite: Finita[] | undefined; io: string | null } {
  const { io, fase } = useSync();
  const dati = useVisibili();
  if (!dati || fase === 'avvio') return { io, finite: undefined };
  const miei = dati.libri.filter((libro) => eMio(libro, io));
  return { io, finite: lettureFinite(miei, dati.letture, io) };
}
