import { useRef, useState } from 'react';
import { creaLettura } from '../../dominio/crea';
import { oggi } from '../../dominio/date';
import type { Lettura, Libro, Stato } from '../../dominio/schemi';
import { archivio } from '../dati';
import { NOMI_STATI } from '../libreria/testi';

const SCELTE: [Stato, string][] = [
  ['da-leggere', 'Voglio leggerlo'],
  ['in-lettura', 'Lo sto leggendo'],
  ['letto', 'L’ho letto'],
];

/** Mette tra i miei un libro già inserito da un amico: niente foto, niente dati da ricopiare. */
export function AnchIo({
  libro,
  login,
  mio,
  poi,
}: {
  libro: Libro;
  login: string;
  /** A che punto sono con questo libro; `null` se non è ancora tra i miei. */
  mio: Stato | null;
  /** Se c'è, dopo la scelta pensa lui a mostrare il risultato. */
  poi?: () => void;
}) {
  const [aperto, setAperto] = useState(false);
  const [aggiunta, setAggiunta] = useState<Lettura | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const occupato = useRef(false);
  const zona = useRef<HTMLDivElement>(null);

  const prova = async (lavoro: () => Promise<void>) => {
    // Due tocchi veloci farebbero due letture.
    if (occupato.current) return;
    occupato.current = true;
    setErrore(null);
    try {
      await lavoro();
      // Il pulsante toccato sparisce: la tastiera riparte da qui.
      if (poi) poi();
      else zona.current?.focus({ preventScroll: true });
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    } finally {
      occupato.current = false;
    }
  };
  const scegli = (stato: Stato) =>
    prova(async () => {
      const inizio = stato === 'in-lettura' ? oggi() : null;
      const lettura = creaLettura({ libroId: libro.id, utente: login, stato, inizio });
      await archivio.salva('letture', lettura);
      setAperto(false);
      setAggiunta(lettura);
    });
  const annulla = (lettura: Lettura) =>
    prova(async () => {
      await archivio.cancellaLettura(lettura.id);
      setAggiunta(null);
    });

  return (
    <div className="anch-io" ref={zona} tabIndex={-1}>
      <div role="status">
        {aggiunta ? (
          <p>
            Aggiunto ai tuoi libri: {NOMI_STATI[aggiunta.stato].toLowerCase()}.{' '}
            <button type="button" className="secondario" onClick={() => void annulla(aggiunta)}>
              Annulla
            </button>
          </p>
        ) : (
          mio && <p className="nota">Nei tuoi libri: {NOMI_STATI[mio].toLowerCase()}</p>
        )}
      </div>
      {!aggiunta && !mio && (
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
