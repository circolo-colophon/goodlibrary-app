import { type ReactNode, useId, useState } from 'react';
import { emblemaDi, SIMBOLI } from '../../dominio/emblemi';
import { Medaglione, type Persona } from './Medaglione';

/** Il medaglione di un'altra persona nella sua pagina: toccandolo si legge da quale opera viene. */
export function EmblemaAmico({ persona, children }: { persona: Persona; children: ReactNode }) {
  const [aperto, setAperto] = useState(false);
  const id = useId();
  const { simbolo } = emblemaDi(persona);
  const medaglione = <Medaglione persona={persona} misura={72} />;
  return (
    <div className="con-emblema emblema-amico">
      {simbolo ? (
        <button
          type="button"
          className="tocca-emblema"
          aria-label={`L’emblema di ${persona.nome}: ${SIMBOLI[simbolo].nome}`}
          aria-expanded={aperto}
          aria-controls={id}
          onClick={() => setAperto(!aperto)}
        >
          {medaglione}
        </button>
      ) : (
        medaglione
      )}
      <div>
        {children}
        <p id={id} role="status" className="racconto-emblema">
          {simbolo && aperto && SIMBOLI[simbolo].racconto}
        </p>
      </div>
    </div>
  );
}
