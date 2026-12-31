import type { Lettura, Libro } from '../../dominio/schemi';
import { quanteCitazioni } from '../citazioni/quante';
import { indirizzoLibro } from '../rotte';
import { RecensioneDi } from './Recensione';
import { Etichette, riassunto } from './riassunto';

/** Lo stesso libro nella libreria di un amico, con le sue letture dalla più recente. */
export interface DiAmico {
  libro: Libro;
  nome: string;
  /** Se è la mia stessa edizione. */
  edizione: string;
  letture: Lettura[];
  /** Quante ne ha salvate: si leggono nella sua scheda. */
  citazioni: number;
}

/** Chi altro ha questo libro e come gli è andata: si legge soltanto. */
export function ChiAltro({ amici, ioNo }: { amici: DiAmico[]; ioNo: boolean }) {
  if (!amici.length) return null;
  return (
    <section aria-labelledby="chi-altro" className="letture-amici">
      <h2 id="chi-altro">{ioNo ? 'Chi ce l’ha' : 'Chi altro ce l’ha'}</h2>
      {amici.map(({ libro, nome, edizione, letture, citazioni }) => (
        <section key={libro.id} aria-label={nome}>
          <h3>
            <a href={indirizzoLibro(libro.id)}>{nome}</a>
          </h3>
          <p className="nota">{edizione}</p>
          <LettureDi nome={nome} letture={letture} />
          {citazioni > 0 && (
            <p>
              <a href={indirizzoLibro(libro.id)}>
                Leggi {quanteCitazioni(citazioni)} di {nome}
              </a>
            </p>
          )}
        </section>
      ))}
    </section>
  );
}

/** Le letture di un amico, in sola lettura. */
export function LettureDi({ nome, letture }: { nome: string; letture: Lettura[] }) {
  if (!letture.length) return <p>Non ha detto a che punto è.</p>;
  return letture.map((lettura) => (
    <div key={lettura.id} className="riga-lettura">
      <p>{riassunto(lettura)}</p>
      <Etichette etichette={lettura.etichette} />
      <RecensioneDi nome={nome} lettura={lettura} />
    </div>
  ));
}
