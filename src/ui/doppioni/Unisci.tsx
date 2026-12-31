import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import type { Lettura, Libro } from '../../dominio/schemi';
import { type CampoUnito, daDecidere, type Lato, type ScelteUnione } from '../../dominio/unisci';
import { DatiEdizione } from '../aggiungi/GiaPresente';
import { etichettaDi, inTesto } from '../aggiungi/scheda';
import { archivio, fonte, servizio } from '../dati';
import { Copertina } from '../libreria/Copertina';
import { ricorda } from './unioni';

const LATI: Lato[] = ['tieni', 'togli'];

/** Due doppioni a confronto, campo per campo. Si chiede solo dove dicono cose diverse. */
export function Unisci({
  tieni,
  togli,
  letture,
  conCitazioni,
  chiudi,
}: {
  tieni: Libro;
  togli: Libro;
  /** Le mie, dell'uno e dell'altro. */
  letture: Lettura[];
  /** Se ne ho salvate, dall'uno o dall'altro. */
  conCitazioni: boolean;
  chiudi: (unito: boolean) => void;
}) {
  const [scelte, setScelte] = useState<ScelteUnione>({});
  const [manca, setManca] = useState(false);
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const titolo = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    titolo.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);

  const { diversi, aggiunti, copertina } = daDecidere(tieni, togli);
  const libri = { tieni, togli };
  const scegli = (campo: CampoUnito | 'copertina', lato: Lato) =>
    setScelte((prima) => ({ ...prima, [campo]: lato }));
  const daScegliere = [...(copertina ? (['copertina'] as const) : []), ...diversi].filter(
    (campo) => !scelte[campo],
  );

  async function unisci(evento: FormEvent) {
    evento.preventDefault();
    if (daScegliere[0]) {
      setManca(true);
      document.getElementById(`${id}-${daScegliere[0]}`)?.focus();
      return;
    }
    setOccupato(true);
    setErrore(null);
    try {
      // Le immagini possono essere solo su GitHub: servono per spostarle e per poter annullare.
      if (togli.copertina) {
        for (const libro of [tieni, togli]) await servizio.copertina(libro.id).catch(() => null);
      }
      ricorda(await archivio.unisci({ tieni, togli }, scelte));
      chiudi(true);
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
      setOccupato(false);
    }
  }

  return (
    <form className="unisci" onSubmit={(evento) => void unisci(evento)} aria-busy={occupato}>
      <h2 ref={titolo} tabIndex={-1}>
        Unisci in un libro solo
      </h2>
      {copertina ? (
        <fieldset
          className="scelta-copertina"
          id={`${id}-copertina`}
          tabIndex={-1}
          data-manca={(manca && !scelte.copertina) || undefined}
        >
          <legend>Quale copertina?</legend>
          {LATI.map((lato) => (
            <label key={lato}>
              <Copertina libro={libri[lato]} fonte={fonte} />
              <span>
                <input
                  type="radio"
                  name={`${id}-copertina`}
                  checked={scelte.copertina === lato}
                  onChange={() => scegli('copertina', lato)}
                />{' '}
                {lato === 'tieni' ? 'La prima' : 'La seconda'}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <div className="due-copertine">
          <figure>
            <Copertina libro={tieni.copertina ? tieni : togli} fonte={fonte} />
          </figure>
          <DatiEdizione libro={tieni} />
        </div>
      )}
      {diversi.length > 0 && (
        <section aria-labelledby={`${id}-diversi`}>
          <h3 id={`${id}-diversi`}>Quale valore tenere?</h3>
          {diversi.map((campo) => (
            <fieldset
              key={campo}
              className="scegli-valore"
              id={`${id}-${campo}`}
              tabIndex={-1}
              data-manca={(manca && !scelte[campo]) || undefined}
            >
              <legend>{etichettaDi(campo)}</legend>
              <div className="azioni">
                {LATI.map((lato) => (
                  <button
                    key={lato}
                    type="button"
                    className="secondario"
                    aria-pressed={scelte[campo] === lato}
                    onClick={() => scegli(campo, lato)}
                  >
                    {inTesto(libri[lato][campo])}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </section>
      )}
      {aggiunti.length > 0 && (
        <p>
          Li ha uno solo dei due, e restano:{' '}
          {aggiunti
            .map((campo) => `${etichettaDi(campo).toLowerCase()} «${inTesto(togli[campo])}»`)
            .join(', ')}
          .
        </p>
      )}
      {letture.length > 0 && (
        <p>
          {letture.length === 1
            ? 'La tua lettura resta, con voto, recensione ed etichette.'
            : `Le tue ${letture.length} letture restano tutte, con voti, recensioni ed etichette. Se una è ripetuta, puoi toglierla dalla scheda.`}
        </p>
      )}
      {conCitazioni && <p>Le tue citazioni restano tutte.</p>}
      <p className="nota">Le copie che ne hanno fatto gli amici non cambiano.</p>
      {manca && daScegliere.length > 0 && (
        <p role="alert" className="errore">
          Prima di unire scegli quali valori tenere.
        </p>
      )}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <div className="azioni">
        <button type="submit" disabled={occupato}>
          Unisci i due libri
        </button>
        <button type="button" className="secondario" onClick={() => chiudi(false)}>
          Lascia stare
        </button>
      </div>
    </form>
  );
}
