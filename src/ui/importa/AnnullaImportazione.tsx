import { type RefObject, useState } from 'react';
import type { ImportazioneAnnullata } from '../../archivio/archivio';
import { archivio } from '../dati';
import { elenca, libri, quanti } from './parole';
import { dimentica, useImportata } from './ricordo';

const date = (n: number) => quanti(n, 'data', 'date');

function annullata({
  libri: tolti,
  date: tornate,
  libriRimasti,
  dateRimaste,
}: ImportazioneAnnullata) {
  const fatto = [
    tolti > 0 && `${libri(tolti)} ${tolti === 1 ? 'tolto' : 'tolti'}`,
    tornate > 0 && `${date(tornate)} ${tornate === 1 ? 'tornata' : 'tornate'} com’era prima`,
  ].filter((parte) => parte !== false);
  const resta = [
    libriRimasti > 0 && libri(libriRimasti),
    dateRimaste > 0 && date(dateRimaste),
  ].filter((parte) => parte !== false);
  return (
    <p>
      {fatto.length ? `Annullato: ${elenca(fatto)}.` : 'Non c’era più nulla da togliere.'}
      {resta.length > 0 &&
        ` ${libriRimasti + dateRimaste === 1 ? 'Resta' : 'Restano'} ${elenca(resta)}: nel frattempo li hai modificati.`}
    </p>
  );
}

/** Che cosa si è importato, e come tornare indietro. Sta nella pagina e in Impostazioni. */
export function AnnullaImportazione({
  io,
  zona,
  children,
}: {
  io: string | null;
  /** Riceve il fuoco dopo ogni passo: il pulsante che si è toccato sparisce. */
  zona?: RefObject<HTMLDivElement | null>;
  children?: React.ReactNode;
}) {
  const mia = useImportata(io);
  const [esito, setEsito] = useState<ImportazioneAnnullata | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState(false);
  const annulla = async () => {
    if (!mia) return;
    setErrore(null);
    setAttesa(true);
    try {
      setEsito(await archivio.annullaImportazione(mia));
      dimentica(mia);
      zona?.current?.focus({ preventScroll: true });
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
    setAttesa(false);
  };
  const fatto =
    mia &&
    [
      mia.nuovi.length > 0 && `${libri(mia.nuovi.length)} da Goodreads`,
      mia.date.length > 0 &&
        `${date(mia.date.length)} più ${mia.date.length === 1 ? 'precisa' : 'precise'}`,
    ].filter((parte) => parte !== false);
  return (
    <>
      <div role="status" ref={zona} tabIndex={-1} className="esito-importazione">
        {esito && annullata(esito)}
        {fatto && (
          <section className="scheda">
            <p>
              <strong>
                {esito ? 'Importazione di prima' : 'Importazione riuscita'}: {elenca(fatto)}.
              </strong>
            </p>
            {children}
            <div className="azioni">
              <button
                type="button"
                className="secondario"
                disabled={attesa}
                onClick={() => void annulla()}
              >
                Annulla l’importazione
              </button>
            </div>
            <p className="nota">
              Si può annullare finché non chiudi l’app. Ciò che modifichi nel frattempo resta.
            </p>
          </section>
        )}
      </div>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </>
  );
}
