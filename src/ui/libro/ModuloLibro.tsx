import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { Visibile } from '../../archivio/visibili';
import { conGeneri } from '../../dominio/generi';
import { type Libro, TESTO_MASSIMO } from '../../dominio/schemi';
import {
  CAMPI_SCHEDA,
  type CampoScheda,
  etichettaDi,
  genereDi,
  inTesto,
  interpreta,
  separa,
  type Valori,
} from '../aggiungi/scheda';
import { SceltaGeneri } from '../generi/SceltaGeneri';

type Testi = Record<CampoScheda, string>;

const testiDi = (libro: Libro) =>
  Object.fromEntries(CAMPI_SCHEDA.map((campo) => [campo, inTesto(libro[campo])])) as Testi;

/** Tutti i dati del libro. A `salva` arrivano solo i campi cambiati. */
export function ModuloLibro({
  dati,
  libro,
  salva,
  annulla,
}: {
  dati: Visibile;
  libro: Libro;
  salva: (cambiati: Valori) => void;
  annulla: () => void;
}) {
  // I valori di quando si è aperto: se intanto ne arrivano altri da un amico, non si toccano.
  const [iniziali] = useState(() => testiDi(libro));
  const [testi, setTesti] = useState(iniziali);
  const [errori, setErrori] = useState<{ [C in CampoScheda]?: string }>({});
  const modulo = useRef<HTMLFormElement>(null);
  const titolo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titolo.current?.focus({ preventScroll: true }), []);

  function invia(evento: FormEvent) {
    evento.preventDefault();
    const cambiati = CAMPI_SCHEDA.filter((c) => testi[c].trim() !== iniziali[c].trim());
    const letti = interpreta(CAMPI_SCHEDA.map((campo) => ({ campo, testo: testi[campo] })));
    // Un vecchio valore strano non deve impedire di correggere il resto.
    const sbagliati = cambiati.filter((campo) => letti.errori[campo]);
    setErrori(Object.fromEntries(sbagliati.map((campo) => [campo, letti.errori[campo]])));
    if (sbagliati[0]) {
      modulo.current?.querySelector<HTMLElement>(`#dato-${sbagliati[0]}`)?.focus();
      return;
    }
    salva(Object.fromEntries(cambiati.map((campo) => [campo, letti.valori[campo]])));
  }

  return (
    <form ref={modulo} className="modulo dati-libro" onSubmit={invia} noValidate>
      <h2 ref={titolo} tabIndex={-1}>
        Modifica i dati
      </h2>
      <p className="nota">
        Gli amici vedono le modifiche, ma se hanno una loro copia quella non cambia.
      </p>
      {CAMPI_SCHEDA.map((campo) => {
        const genere = genereDi(campo);
        const errore = errori[campo];
        const testo = testi[campo];
        const scrivi = (nuovo: string) => setTesti((prima) => ({ ...prima, [campo]: nuovo }));
        if (campo === 'generi') {
          const generi = separa(testo);
          return (
            <SceltaGeneri
              key={campo}
              titolo={etichettaDi(campo)}
              dati={dati}
              libro={libro}
              scelti={generi}
              cambia={(genere, presente) =>
                scrivi(conGeneri(generi, [[genere, presente]]).join(', '))
              }
            />
          );
        }
        const comuni = {
          id: `dato-${campo}`,
          value: testo,
          autoComplete: 'off',
          'aria-invalid': errore ? true : undefined,
          'aria-describedby': errore ? `dato-${campo}-errore` : undefined,
        };
        return (
          <div key={campo}>
            <label htmlFor={comuni.id}>
              <span>
                {etichettaDi(campo)}
                {genere === 'elenco' && <small> separati da virgole</small>}
                {campo === 'titolo' && <small> obbligatorio</small>}
              </span>
            </label>
            {genere === 'anno' || genere === 'numero' ? (
              <input {...comuni} inputMode="numeric" onChange={(e) => scrivi(e.target.value)} />
            ) : (
              // Più righe, così un titolo lungo si vede tutto.
              <textarea
                {...comuni}
                maxLength={TESTO_MASSIMO}
                rows={Math.min(4, Math.max(1, Math.ceil(testo.length / 34)))}
                onChange={(e) => scrivi(e.target.value.replace(/\s*\n\s*/g, ' '))}
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              />
            )}
            {errore && (
              <p id={`dato-${campo}-errore`} className="errore">
                {errore}
              </p>
            )}
          </div>
        );
      })}
      {Object.keys(errori).length > 0 && (
        <p role="alert" className="errore">
          Prima di salvare correggi i campi segnati.
        </p>
      )}
      <div className="azioni">
        <button type="submit">Salva le modifiche</button>
        <button type="button" className="secondario" onClick={annulla}>
          Annulla
        </button>
      </div>
    </form>
  );
}
