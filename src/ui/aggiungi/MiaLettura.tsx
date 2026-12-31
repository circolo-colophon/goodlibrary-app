import { destinazioneDi } from '../../dominio/libreria';
import { sessione, useSync } from '../dati';
import { SceltaLettura } from './SceltaLettura';
import type { Salvato } from './sessione';

/** Si chiede quando il libro è già salvato: chi non vuole rispondere non perde tempo. */
export function MiaLettura({ salvato, errore }: { salvato: Salvato; errore: string | null }) {
  const { io } = useSync();
  const { lettura } = salvato;
  return (
    <section aria-labelledby="mia-lettura" className="modulo">
      <h2 id="mia-lettura">La tua lettura</h2>
      {io ? (
        <>
          <SceltaLettura
            stato={lettura && destinazioneDi(lettura)}
            voto={lettura?.voto ?? null}
            scegli={(stato, voto) => void sessione.valuta(stato, voto, io)}
          />
          <p className="nota">Si salva appena scegli.</p>
        </>
      ) : (
        <p>
          Per indicare a che punto sei e dare un voto, <a href="#/invito">usa il tuo invito</a>: poi
          lo scrivi nella scheda del libro.
        </p>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </section>
  );
}
