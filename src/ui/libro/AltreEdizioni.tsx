import type { Uguale } from '../../dominio/confronta';
import { dettaglioEdizione } from '../libreria/testi';
import { indirizzoLibro } from '../rotte';

/** Lo stesso libro, altre volte nella mia libreria. */
export function AltreEdizioni({
  altre,
  desiderati,
  doppione,
}: {
  altre: Uguale[];
  desiderati: ReadonlySet<string>;
  doppione: boolean;
}) {
  if (!altre.length) return null;
  return (
    <section aria-labelledby="altre-edizioni">
      <h2 id="altre-edizioni">Altre edizioni</h2>
      <ul>
        {altre.map(({ libro }) => (
          <li key={libro.id}>
            <a href={indirizzoLibro(libro.id)}>{libro.titolo}</a>
            {dettaglioEdizione(libro) && `, ${dettaglioEdizione(libro)}`}
            {desiderati.has(libro.id) && ' (nella lista dei desideri)'}
          </li>
        ))}
      </ul>
      {doppione && (
        <p>
          Una sembra proprio la stessa. <a href="#/doppioni">Guarda i doppioni</a>
        </p>
      )}
    </section>
  );
}
