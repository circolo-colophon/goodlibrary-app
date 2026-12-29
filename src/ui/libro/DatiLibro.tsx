import type { ReactNode, Ref } from 'react';
import { dataInParole, oggi } from '../../dominio/date';
import type { Libro } from '../../dominio/schemi';

const CAMPI: [string, (libro: Libro) => string | number | null][] = [
  ['Sottotitolo', (l) => l.sottotitolo],
  ['Editore', (l) => l.editore],
  ['Collana', (l) => [l.collana, l.numeroCollana].filter(Boolean).join(', ')],
  ['Anno dell’edizione', (l) => l.annoEdizione],
  ['Prima edizione', (l) => l.annoPrimaEdizione],
  ['Edizione', (l) => l.edizione],
  ['Ristampa', (l) => l.ristampa],
  ['Anno di stampa', (l) => l.annoStampa],
  ['Titolo originale', (l) => l.titoloOriginale],
  ['Traduzione', (l) => l.traduttori.join(', ')],
  ['A cura di', (l) => l.curatori.join(', ')],
  ['Pagine', (l) => l.pagine],
  ['Generi', (l) => l.generi.join(', ')],
  ['ISBN', (l) => l.isbn],
  ['Altro', (l) => l.altro],
];

/** I dati dell'edizione. I campi vuoti non si mostrano. */
export function DatiLibro({
  libro,
  titolo,
  children,
}: {
  libro: Libro;
  titolo?: Ref<HTMLHeadingElement>;
  /** I comandi, se il libro è mio. */
  children?: ReactNode;
}) {
  const campi = CAMPI.map(([nome, di]) => ({ nome, valore: di(libro) })).filter((c) => c.valore);
  const { creatoIl, modificatoIl } = libro;
  const intatto = modificatoIl === creatoIl;
  const quando = intatto ? creatoIl : modificatoIl;
  return (
    <section aria-labelledby="dati-libro">
      <h2 id="dati-libro" ref={titolo} tabIndex={-1}>
        Dati del libro
      </h2>
      <dl className="dati">
        {campi.map(({ nome, valore }) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valore}</dd>
          </div>
        ))}
      </dl>
      {quando && (
        <p className="nota">
          {intatto ? 'Aggiunto' : 'Modificato'} il {dataInParole(oggi(new Date(quando)))}
        </p>
      )}
      {children}
    </section>
  );
}
