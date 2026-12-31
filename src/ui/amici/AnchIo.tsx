import { useRef, useState } from 'react';
import type { Uguale } from '../../dominio/confronta';
import { oggi } from '../../dominio/date';
import type { Destinazione, Libro } from '../../dominio/schemi';
import { archivio } from '../dati';
import { NOMI_STATI } from '../libreria/testi';
import { indirizzoLibro } from '../rotte';

const SCELTE: [Destinazione, string][] = [
  ['da-leggere', 'Ce l’ho, da leggere'],
  ['in-lettura', 'Lo sto leggendo'],
  ['letto', 'L’ho letto'],
  ['desiderato', 'Lo vorrei'],
];

/** Copia nella mia libreria il libro di un amico: niente foto, niente dati da riscrivere. */
export function AnchIo({
  libro,
  mio,
  desiderato,
}: {
  libro: Libro;
  /** Lo stesso libro nella mia libreria, o un'altra edizione; `null` se non ce l'ho. */
  mio: Uguale | null;
  /** Quello che ho è solo nella mia lista dei desideri. */
  desiderato: boolean;
}) {
  const [aperto, setAperto] = useState(false);
  const [aggiunta, setAggiunta] = useState<{ id: string; stato: Destinazione } | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const altra = mio?.classe === 'altra-edizione';
  const occupato = useRef(false);
  const zona = useRef<HTMLDivElement>(null);

  const prova = async (lavoro: () => Promise<void>) => {
    // Due tocchi veloci farebbero due copie.
    if (occupato.current) return;
    occupato.current = true;
    setErrore(null);
    try {
      await lavoro();
      // Il pulsante toccato sparisce: la tastiera riparte da qui.
      zona.current?.focus({ preventScroll: true });
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    } finally {
      occupato.current = false;
    }
  };
  const scegli = (stato: Destinazione) =>
    prova(async () => {
      const inizio = stato === 'in-lettura' ? oggi() : null;
      const copia = await archivio.copiaLibro(libro.id, { stato, inizio });
      setAperto(false);
      setAggiunta({ id: copia.libro.id, stato });
    });
  const annulla = (id: string) =>
    prova(async () => {
      await archivio.cancellaLibro(id);
      setAggiunta(null);
    });

  return (
    <div className="anch-io" ref={zona} tabIndex={-1}>
      <div role="status">
        {aggiunta ? (
          <p>
            {aggiunta.stato === 'desiderato'
              ? 'Aggiunto alla tua lista dei desideri.'
              : `Aggiunto ai tuoi libri: ${NOMI_STATI[aggiunta.stato].toLowerCase()}.`}{' '}
            <a href={indirizzoLibro(aggiunta.id)}>Apri la tua scheda</a>{' '}
            <button type="button" className="secondario" onClick={() => void annulla(aggiunta.id)}>
              Annulla
            </button>
          </p>
        ) : (
          mio && (
            <p>
              <a href={indirizzoLibro(mio.libro.id)}>
                {desiderato
                  ? altra
                    ? 'Desideri un’altra edizione'
                    : 'È nella tua lista dei desideri'
                  : altra
                    ? 'Hai un’altra edizione'
                    : 'Ce l’hai già'}
              </a>
            </p>
          )
        )}
      </div>
      {!aggiunta && (!mio || altra) && (
        <>
          <button
            type="button"
            className="secondario"
            aria-expanded={aperto}
            aria-label={`Anch’io: ${libro.titolo}`}
            onClick={() => setAperto(!aperto)}
          >
            Anch’io
          </button>
          {aperto && (
            // biome-ignore lint/a11y/useSemanticElements: un fieldset è per i moduli.
            <div role="group" aria-label="A che punto sei" className="azioni">
              {SCELTE.map(([stato, testo]) => (
                <button
                  key={stato}
                  type="button"
                  className="secondario"
                  onClick={() => void scegli(stato)}
                >
                  {testo}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </div>
  );
}
