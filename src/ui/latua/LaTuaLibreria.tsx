import { type ReactNode, useState } from 'react';
import type { Visibile } from '../../archivio/visibili';
import { eMio } from '../../dominio/stesso';
import { archivio } from '../dati';
import { AnnullaImportazione } from '../importa/AnnullaImportazione';
import { Cancella } from './Cancella';
import { ricorda, useCancellata } from './cancellata';
import { Ripristina } from './Ripristina';
import { SalvaCopia } from './SalvaCopia';
import '../libreria/libreria.css';
import './latua.css';

/**
 * In Impostazioni: copie di sicurezza e cancellazione di tutto, che sta per ultima. `children` è ciò
 * che c'è da mettere in ordine tra i propri libri.
 */
export function LaTuaLibreria({
  dati,
  children,
}: {
  /** Li legge la pagina, una volta per tutti: ciò che arrivasse dopo sposterebbe i pulsanti. */
  dati: Visibile;
  children?: ReactNode;
}) {
  const cancellata = useCancellata();
  const [errore, setErrore] = useState<string | null>(null);
  const libri = dati.libri.filter((libro) => eMio(libro, dati.io));
  const letture = dati.letture.filter(({ utente }) => utente === dati.io);
  const citazioni = dati.citazioni.filter(({ utente }) => utente === dati.io);
  const annulla = async () => {
    if (!cancellata) return;
    setErrore(null);
    try {
      await archivio.annullaCancellaLibreria(cancellata);
      ricorda(null);
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
  };
  // Chi è entrato al posto di un altro non può rimettere i suoi libri.
  const daAnnullare = cancellata?.io === dati.io ? cancellata : null;
  return (
    <section className="la-tua gruppo" aria-labelledby="la-tua-libreria">
      <h2 id="la-tua-libreria">La tua libreria</h2>
      <div role="status">
        {daAnnullare && (
          <p className="appena-finito">
            <span>
              {daAnnullare.libri.length === 1
                ? 'Hai cancellato il tuo libro.'
                : `Hai cancellato i tuoi ${daAnnullare.libri.length} libri.`}{' '}
              Si può annullare finché non chiudi l’app.
            </span>
            <button type="button" className="secondario" onClick={() => void annulla()}>
              Annulla la cancellazione
            </button>
          </p>
        )}
      </div>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <p>
        Una copia contiene i tuoi libri, le copertine, le letture, le recensioni e le citazioni.
        Ripristinarla aggiunge ciò che manca; se qualcosa è diverso, scegli tu.
      </p>
      {libri.length > 0 && (
        <div className="azioni">
          <SalvaCopia />
        </div>
      )}
      <div className="azioni">
        <Ripristina />
      </div>
      <p>Se usavi Goodreads, puoi portare qui i tuoi libri con voti, date e recensioni.</p>
      <AnnullaImportazione io={dati.io} />
      <div className="azioni">
        <a className="bottone secondario" href="#/importa">
          Importa da Goodreads
        </a>
      </div>
      {children}
      {libri.length > 0 && (
        <div className="azioni">
          <Cancella libri={libri} letture={letture} citazioni={citazioni.length} />
        </div>
      )}
    </section>
  );
}
