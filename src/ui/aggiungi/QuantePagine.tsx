import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { numeroScritto } from '../../dominio/numeriPagina';
import { useSessioneAttuale } from './contesto';
import './aggiungi.css';

const SBAGLIATO = 'Scrivi solo il numero, per esempio 312. Non è salvato.';

/**
 * Il numero di pagine di un libro già salvato. Si salva da solo quando si è finito di scrivere:
 * lasciando la casella, la pagina o l'app. Mai a ogni cifra: un invio già in corso si porterebbe
 * via un pezzo di numero, e ne servirebbe un altro per correggerlo.
 */
export function QuantePagine({
  libroId,
  note,
  nascosto = false,
}: {
  libroId: string;
  /** Se il numero si sa già si mostra soltanto, e si può correggere. */
  note: number | null;
  /** Non serve, ma il suo posto resta. */
  nascosto?: boolean;
}) {
  const sessione = useSessioneAttuale();
  const id = useId();
  // Come si è aperto: mentre si scrive il libro cambia, la domanda no.
  const [iniziali] = useState(note);
  const [testo, setTesto] = useState(iniziali === null ? '' : String(iniziali));
  const [problema, setProblema] = useState<string | null>(null);

  /** Ciò che è scritto ma non ancora nell'archivio. */
  const inSospeso = useRef<string | null>(null);
  const salva = useCallback(() => {
    const scritto = inSospeso.current;
    if (scritto === null) return;
    inSospeso.current = null;
    // Un numero impossibile non cancella quello che c'era.
    const pagine = scritto.trim() ? (numeroScritto(scritto) ?? iniziali) : null;
    sessione.scriviPagine(libroId, pagine).then(
      () => setProblema(null),
      (motivo) => {
        // Si riprova alla prossima occasione, se intanto non si è scritto altro.
        inSospeso.current ??= scritto;
        setProblema(`Non salvato. ${motivo instanceof Error ? motivo.message : 'Riprova.'}`);
      },
    );
  }, [sessione, libroId, iniziali]);

  // Un iPhone può non togliere il fuoco alla casella toccando un pulsante: conta anche uscire.
  useEffect(() => {
    const nascosta = () => {
      if (document.visibilityState === 'hidden') salva();
    };
    document.addEventListener('visibilitychange', nascosta);
    window.addEventListener('pagehide', salva);
    return () => {
      document.removeEventListener('visibilitychange', nascosta);
      window.removeEventListener('pagehide', salva);
      salva();
    };
  }, [salva]);
  // Una casella che sparisce mentre ci si scrive non sempre dice di aver perso il fuoco.
  useEffect(() => {
    if (nascosto) salva();
  }, [nascosto, salva]);

  const valido = !testo.trim() || numeroScritto(testo) !== null;
  const errore = valido ? problema : SBAGLIATO;

  return (
    <div className="quante-pagine" data-nascosto={nascosto || undefined}>
      <label htmlFor={id}>
        {iniziali === null ? 'Quante pagine ha?' : 'Pagine'} <small>facoltativo</small>
      </label>
      <div className="quante-pagine-casella">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={12}
          value={testo}
          onChange={(evento) => {
            setTesto(evento.target.value);
            inSospeso.current = evento.target.value;
          }}
          onBlur={salva}
          onKeyDown={(evento) => evento.key === 'Enter' && evento.currentTarget.blur()}
          aria-invalid={!valido}
          aria-describedby={`${id}-nota`}
        />
      </div>
      <div className="quante-pagine-note" id={`${id}-nota`}>
        <p className="nota" data-spento={errore !== null || undefined}>
          L’ultima pagina con il numero stampato. Se ha più volumi, la somma.
        </p>
        <p role="alert" className="errore">
          {errore}
        </p>
      </div>
    </div>
  );
}
