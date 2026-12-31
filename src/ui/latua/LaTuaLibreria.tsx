import { useState } from 'react';
import { eMio } from '../../dominio/stesso';
import { archivio } from '../dati';
import { useVisibili } from '../visibili';
import { Cancella } from './Cancella';
import { ricorda, useCancellata } from './cancellata';
import { Ripristina } from './Ripristina';
import { SalvaCopia } from './SalvaCopia';
import '../libreria/libreria.css';
import './latua.css';

/** In Impostazioni: copie di sicurezza e cancellazione di tutto. */
export function LaTuaLibreria() {
  const dati = useVisibili();
  const cancellata = useCancellata();
  const [errore, setErrore] = useState<string | null>(null);
  if (!dati) return null;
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
    <section className="la-tua" aria-labelledby="la-tua-libreria">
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
      {libri.length > 0 && (
        <div className="azioni">
          <Cancella libri={libri} letture={letture} citazioni={citazioni.length} />
        </div>
      )}
    </section>
  );
}
