import { useMemo } from 'react';
import {
  annoDaProporre,
  daProporre,
  GIORNI_PIU_TARDI,
  libriDellAnno,
  ricordoDi,
} from '../../dominio/anno';
import { fraGiorni } from '../../dominio/date';
import { useAltriAvvisi } from '../avvisi';
import { sessione, useSessione } from '../dati';
import { useFinite } from '../diario/letture';
import { indirizzoAnno } from '../rotte';
import { ricorda, useOggi, useRicordo } from './ricordo';
import '../amici/amici.css';

/**
 * Tra il 15 dicembre e il 15 gennaio, in Libreria, propone di guardare il proprio anno. Mai con un
 * altro avviso, né mentre c'è un libro a metà.
 */
export function InvitoAnno() {
  const oggi = useOggi();
  const anno = annoDaProporre(oggi);
  const { finite, io } = useFinite();
  const letto = useRicordo();
  const altri = useAltriAvvisi();
  useSessione();
  const libri = useMemo(
    () => (anno && finite ? libriDellAnno(finite, anno).map(({ libro }) => libro.id) : []),
    [finite, anno],
  );
  if (!anno || !letto || altri || sessione.aMeta() !== false) return null;
  const mio = ricordoDi(letto.ricordo, io, anno);
  if (!daProporre(oggi, anno, libri, mio)) return null;
  const finito = !oggi.startsWith(String(anno));
  return (
    <section className="scheda da-sapere" aria-label={`Il tuo ${anno} in libri`}>
      <p>
        <strong>Il tuo {anno} in libri.</strong>{' '}
        {mio.visto && finito
          ? 'Da quando l’hai guardato hai finito altri libri. '
          : `${finito ? 'L’anno scorso' : 'Quest’anno'} hai finito ${libri.length} libri. `}
        Guarda le copertine in un’immagine sola, da tenere o da condividere.
      </p>
      <div className="azioni">
        <a className="bottone" href={indirizzoAnno(anno)}>
          Guardalo
        </a>
        <button
          type="button"
          className="secondario"
          onClick={() => ricorda(io, anno, { dopo: fraGiorni(oggi, GIORNI_PIU_TARDI) })}
        >
          Più tardi
        </button>
        <button
          type="button"
          className="secondario"
          onClick={() => ricorda(io, anno, { mai: true })}
        >
          Non quest’anno
        </button>
      </div>
    </section>
  );
}
