import type { NomeTabella } from '../../archivio/deposito';
import { type Finita, lettureFinite } from '../../dominio/diario';
import { eMio } from '../../dominio/stesso';
import { archivio, useDati, useSync } from '../dati';

const TABELLE: NomeTabella[] = ['libri', 'letture'];
const carica = async () => {
  const [libri, letture] = await Promise.all([
    archivio.elenca('libri'),
    archivio.elenca('letture'),
  ]);
  return { libri: libri.dati, letture: letture.dati };
};

/** Le letture finite di chi usa l'app; `undefined` finché non si sono lette. */
export function useFinite(): { finite: Finita[] | undefined; io: string | null } {
  const { io, fase } = useSync();
  const dati = useDati(carica, TABELLE);
  if (!dati || fase === 'avvio') return { io, finite: undefined };
  const miei = dati.libri.filter((libro) => eMio(libro, io));
  return { io, finite: lettureFinite(miei, dati.letture, io) };
}
