import { useEffect, useId, useRef, useState } from 'react';
import type { Visibile } from '../../archivio/visibili';
import { GENERI_MASSIMI, generiDaProporre, haGenere, stessoGenere } from '../../dominio/generi';
import type { Libro } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { NuovoGenere } from './NuovoGenere';
import './generi.css';

/**
 * I generi di un libro, un pulsante per ognuno. L'ordine si decide una volta sola, quando compare:
 * scegliendo, nulla si sposta sotto il dito.
 */
export function SceltaGeneri({
  titolo,
  dati,
  libro,
  scelti,
  cambia,
}: {
  titolo: string;
  /** Li ha già la pagina: chiedendoli qui i pulsanti comparirebbero dopo, spostando ciò che segue. */
  dati: Visibile | undefined;
  /** Com'è quando la scelta compare. Senza `id` se non è ancora salvato. */
  libro: Pick<Libro, 'autori' | 'generi'> & { id: string | null };
  scelti: string[];
  /** Mette o toglie un genere. */
  cambia: (genere: string, presente: boolean) => void;
}) {
  const id = useId();
  const riga = useRef<HTMLDivElement>(null);
  const [elenco, setElenco] = useState<string[] | null>(null);
  const [nuovo, setNuovo] = useState(false);
  const [aggiunto, setAggiunto] = useState<string | null>(null);

  if (!elenco && dati) {
    const miei = dati.libri.filter((altro) => altro.id !== libro.id && eMio(altro, dati.io));
    setElenco(generiDaProporre(miei, libro));
  }

  // Chiusa la finestra il genere scelto può essere fuori dalla riga: il fuoco lo porta in vista.
  useEffect(() => {
    if (aggiunto === null) return;
    const pulsanti = riga.current?.querySelectorAll<HTMLElement>('button[data-genere]') ?? [];
    [...pulsanti].find((uno) => stessoGenere(uno.dataset.genere ?? '', aggiunto))?.focus();
    setAggiunto(null);
  }, [aggiunto]);

  const quanti = scelti.length;
  const pieno = quanti >= GENERI_MASSIMI;
  const usa = (genere: string) => {
    if (elenco && !haGenere(elenco, genere)) setElenco([...elenco, genere]);
    if (!haGenere(scelti, genere)) cambia(genere, true);
    setNuovo(false);
    setAggiunto(genere);
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset non si dispone su una riga.
    <div
      role="group"
      aria-labelledby={`${id}-nome`}
      aria-describedby={`${id}-quanti`}
      className="generi"
    >
      <div className="generi-nome">
        <span id={`${id}-nome`}>{titolo}</span>{' '}
        <small id={`${id}-quanti`}>
          {quanti === 0
            ? 'facoltativo'
            : quanti > GENERI_MASSIMI
              ? `sono ${quanti}`
              : `${quanti} di ${GENERI_MASSIMI}`}
        </small>
      </div>
      <p role="status" className="nascosto">
        {pieno && 'Hai scelto tre generi. Per metterne un altro, prima togline uno.'}
      </p>
      <div ref={riga} className="generi-riga">
        {elenco?.map((genere) => {
          const scelto = haGenere(scelti, genere);
          return (
            <button
              key={genere}
              type="button"
              data-genere={genere}
              aria-pressed={scelto}
              disabled={pieno && !scelto}
              onClick={() => cambia(genere, !scelto)}
            >
              {genere}
            </button>
          );
        })}
        {elenco && (
          <button
            type="button"
            className="generi-nuovo"
            disabled={pieno}
            onClick={() => setNuovo(true)}
          >
            + Nuovo genere
          </button>
        )}
      </div>
      {nuovo && <NuovoGenere noti={elenco ?? []} usa={usa} chiudi={() => setNuovo(false)} />}
    </div>
  );
}
