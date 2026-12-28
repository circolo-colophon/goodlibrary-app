import type { Libro } from '../../dominio/schemi';
import { archivio, useDati } from '../dati';

const carica = async (): Promise<Libro[]> =>
  (await archivio.elenca('libri')).dati.sort((a, b) => a.titolo.localeCompare(b.titolo, 'it'));

/** Un elenco essenziale, in ordine di titolo: la libreria vera arriva con il piano 6. */
export function Libreria() {
  const libri = useDati(carica);
  if (!libri) return null;
  if (!libri.length) {
    return (
      <p>
        Non c’è ancora nessun libro. <a href="#/aggiungi">Aggiungi il primo</a>
      </p>
    );
  }
  return (
    <>
      <p className="nota">{libri.length === 1 ? '1 libro' : `${libri.length} libri`}</p>
      <ul className="elenco-libri">
        {libri.map((libro) => (
          <li key={libro.id}>
            <strong>{libro.titolo}</strong>
            <span className="nota">
              {[libro.autori.join(', '), libro.editore, libro.annoEdizione]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
