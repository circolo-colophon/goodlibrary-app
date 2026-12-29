import type { NomeTabella } from '../../archivio/deposito';
import { archivio, colori, useDati } from '../dati';

const TABELLE: NomeTabella[] = ['libri', 'letture', 'utenti'];
const carica = async () => {
  const [libri, letture, utenti] = await Promise.all([
    archivio.elenca('libri'),
    archivio.elenca('letture'),
    archivio.elenca('utenti'),
    colori.carica(),
  ]);
  return { libri: libri.dati, letture: letture.dati, utenti: utenti.dati };
};

/** Tutto ciò che serve per parlare degli amici; `undefined` finché non si è letto. */
export const useTutti = () => useDati(carica, TABELLE);
