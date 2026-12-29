import { useState } from 'react';
import type { Lettura } from '../../dominio/schemi';
import { BottoneConferma } from '../BottoneConferma';

const elenco = new Intl.ListFormat('it');

/**
 * Se il libro lo ha segnato solo chi usa l'app, si cancella per tutti. Altrimenti si può soltanto
 * togliere la propria lettura, e si spiega perché.
 */
export function CancellaLibro({
  titolo,
  altri,
  mie,
  cancella,
  togli,
}: {
  titolo: string;
  /** Nomi di chi altro l'ha letto o lo possiede. */
  altri: string[];
  mie: Lettura[];
  cancella: () => void;
  togli: () => void;
}) {
  const [spiega, setSpiega] = useState(false);
  if (!altri.length) {
    const compreso = mie.length ? ' Sparisce anche la tua lettura, con la recensione.' : '';
    return (
      <BottoneConferma
        domanda={`Cancellare «${titolo}» dalla libreria di tutti?${compreso}`}
        conferma="Sì, cancella"
        esegui={cancella}
      >
        Cancella il libro
      </BottoneConferma>
    );
  }
  if (!spiega) {
    return (
      <button type="button" className="secondario" onClick={() => setSpiega(true)}>
        Cancella il libro
      </button>
    );
  }
  const soli = altri.length === 1;
  return (
    <div className="conferma" role="alert">
      <p>
        «{titolo}» non si può cancellare: {soli ? 'lo ha' : 'lo hanno'} tra i propri libri anche{' '}
        {elenco.format(altri)}. La libreria è in comune, e cancellandolo{' '}
        {soli ? 'perderebbe la sua lettura' : 'perderebbero le loro letture'}.
      </p>
      <p>
        {mie.length
          ? 'Puoi togliere solo la tua lettura, con date, voto e recensione: il libro resta in libreria.'
          : 'Tu non hai una lettura da togliere.'}
      </p>
      <div className="azioni">
        {mie.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSpiega(false);
              togli();
            }}
          >
            Togli la mia lettura
          </button>
        )}
        <button type="button" className="secondario" onClick={() => setSpiega(false)}>
          Chiudi
        </button>
      </div>
    </div>
  );
}
