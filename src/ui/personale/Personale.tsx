import { exlibrisDi } from '../../dominio/personale';
import type { Libro } from '../../dominio/schemi';
import { fonte } from '../dati';
import type { Persona } from '../emblemi/Medaglione';
import { Copertina } from '../libreria/Copertina';
import { autoriDi } from '../libreria/testi';
import { indirizzoLibro } from '../rotte';
import { ExLibris } from './ExLibris';
import './personale.css';

/**
 * Ciò che una persona mette in cima alla sua pagina. Finché non sceglie nulla non c'è nulla: nessuna
 * mensola vuota, nessun invito a riempirla.
 */
export function Personale({
  persona,
  cinque,
}: {
  persona: Persona & { exlibris?: unknown };
  cinque: Libro[];
}) {
  const { mostra, disegno } = exlibrisDi(persona);
  if (!cinque.length && !mostra) return null;
  return (
    <div className="personale">
      {cinque.length > 0 && (
        <section>
          <h2>
            {cinque.length === 1 ? 'Il libro che rappresenta' : 'I libri che rappresentano'}{' '}
            {persona.nome}
          </h2>
          <ul className="cinque">
            {cinque.map((libro) => (
              <li key={libro.id}>
                <a
                  href={indirizzoLibro(libro.id)}
                  aria-label={[libro.titolo, autoriDi(libro)].filter(Boolean).join(', ')}
                >
                  <Copertina libro={libro} fonte={fonte} />
                </a>
              </li>
            ))}
          </ul>
          <div className="ripiano" aria-hidden="true" />
        </section>
      )}
      {mostra && (
        <div className="exlibris-pagina">
          <ExLibris persona={persona} disegno={disegno} />
        </div>
      )}
    </div>
  );
}
