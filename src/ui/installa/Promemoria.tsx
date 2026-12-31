import { useState } from 'react';
import { eMio } from '../../dominio/stesso';
import { useAltriAvvisi, useAvviso } from '../avvisi';
import { sessione, useSessione } from '../dati';
import { ambiente, type Modo, modo, useInstalla } from '../inviti/dispositivo';
import { useVisibili } from '../visibili';
import { ricorda, useRicordo } from './ricordo';
import '../amici/amici.css';

/** Dopo quanti libri si propone di installarla. */
const LIBRI = 3;

/** Dove non c'è un pulsante, ma i passi sono pochi. Su iPhone lo dice già `AvvisoSafari`. */
const CON_I_PASSI: readonly Modo[] = ['mac', 'firefox-windows', 'firefox-android'];

/**
 * In Libreria, una volta sola, e mai con un altro avviso: qualunque tocco lo chiude per sempre.
 * Con Chrome compare solo se la proposta c'è, cioè se l'app non è installata di sicuro.
 */
export function Promemoria() {
  const { proponi } = useInstalla();
  // Si decide aprendo la pagina: comparendo dopo sposterebbe i libri sotto il dito.
  const [possibile] = useState(
    () => ambiente() !== 'installata' && (proponi !== null || CON_I_PASSI.includes(modo())),
  );
  const dati = useVisibili();
  const ricordo = useRicordo();
  useSessione();
  const altri = useAltriAvvisi('installa');
  const serve =
    possibile &&
    (dati && ricordo && sessione.aMeta() !== null
      ? !ricordo.installata &&
        !ricordo.chiuso &&
        sessione.aMeta() === false &&
        dati.libri.filter(
          (libro) => eMio(libro, dati.io) && (!ricordo.dal || (libro.creatoIl ?? '') > ricordo.dal),
        ).length >= LIBRI
      : undefined);
  useAvviso('installa', serve);
  if (!serve || altri) return null;
  const chiudi = () => void ricorda({ chiuso: true });
  return (
    <section className="scheda da-sapere" aria-label="Installa l’app">
      <p>
        <strong>Metti GoodLibrary tra le tue app.</strong> Si apre dalla sua icona, anche senza
        rete. Se cambi idea, la proposta resta in Impostazioni.
      </p>
      <div className="azioni">
        {proponi ? (
          <button
            type="button"
            onClick={() => {
              void proponi();
              chiudi();
            }}
          >
            Installa
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              chiudi();
              window.location.hash = '#/impostazioni';
            }}
          >
            Come si fa
          </button>
        )}
        <button type="button" className="secondario" onClick={chiudi}>
          No, grazie
        </button>
      </div>
    </section>
  );
}
