import { useAvviso } from './avvisi';
import { useSync } from './dati';
import { oraDi } from './ora';
import './amici/amici.css';

/** Chi è appena entrato in un circolo grande può dover aspettare: gli si dice perché, e fino a quando. */
export function InArrivo() {
  const { pausa } = useSync();
  useAvviso('in-arrivo', pausa !== null);
  if (!pausa) return null;
  return (
    <section className="scheda da-sapere" aria-label="Libri in arrivo">
      <p>
        <strong>I libri del circolo stanno arrivando.</strong> Sono tanti e serve una pausa: si
        riprende da soli alle {oraDi(pausa)}. Quelli già arrivati restano.
      </p>
      <p>Intanto puoi usare l’app. Se la chiudi, riaprila dopo quell’ora.</p>
    </section>
  );
}
