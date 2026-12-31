import { anniConLibri } from '../../dominio/anno';
import { useFinite } from '../diario/letture';
import { indirizzoAnno } from '../rotte';

/** In Impostazioni: un pulsante per ogni anno con almeno un libro finito. */
export function AnniInLibri() {
  const { finite } = useFinite();
  if (!finite?.length) return null;
  const anni = anniConLibri(finite);
  return (
    <section aria-labelledby="anni-in-libri">
      <h2 id="anni-in-libri">Il tuo anno in libri</h2>
      <p>Un’immagine con le copertine dei libri che hai finito, da tenere o da condividere.</p>
      <div className="azioni">
        {anni.map((anno) => (
          <a key={anno} className="bottone secondario" href={indirizzoAnno(anno)}>
            {anno}
          </a>
        ))}
        {!anni.length && (
          <a className="bottone secondario" href="#/anno">
            Aggiungi le date
          </a>
        )}
      </div>
    </section>
  );
}
