import type { NomeTabella } from '../../archivio/deposito';
import { type Finita, lettureFinite } from '../../dominio/diario';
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
export function useFinite(): { finite: Finita[] | undefined; login: string | null } {
  const { login, fase } = useSync();
  const dati = useDati(carica, TABELLE);
  const pronte = dati && fase !== 'avvio';
  return { login, finite: pronte ? lettureFinite(dati.libri, dati.letture, login) : undefined };
}
