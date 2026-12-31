import { useEffect, useId, useRef, useState } from 'react';
import { numeroScritto } from '../../dominio/numeriPagina';
import { servizio } from '../dati';
import { useSessioneAttuale } from './contesto';
import './aggiungi.css';

const SBAGLIATO = 'Scrivi solo il numero, per esempio 312. Non è salvato.';

/**
 * Il numero di pagine di un libro già salvato. Si salva a ogni cifra: chi scrive e tocca subito
 * altro, anche su un telefono che non toglie il fuoco alla casella, non perde nulla.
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

  // Finché si scrive non parte un invio a ogni cifra.
  const smetti = useRef<() => void>(undefined);
  const finito = () => {
    smetti.current?.();
    smetti.current = undefined;
  };
  useEffect(() => () => smetti.current?.(), []);
  // Una casella che sparisce mentre ci si scrive non sempre dice di aver perso il fuoco.
  useEffect(() => {
    if (!nascosto) return;
    smetti.current?.();
    smetti.current = undefined;
  }, [nascosto]);

  const valido = !testo.trim() || numeroScritto(testo) !== null;
  const errore = valido ? problema : SBAGLIATO;

  const cambia = (nuovo: string) => {
    setTesto(nuovo);
    const vuoto = !nuovo.trim();
    // Un numero impossibile non lascia a metà quello vero: torna ciò che c'era prima di scrivere.
    const pagine = vuoto ? null : (numeroScritto(nuovo) ?? iniziali);
    sessione.scriviPagine(libroId, pagine).then(
      () => setProblema(null),
      (motivo) =>
        setProblema(`Non salvato. ${motivo instanceof Error ? motivo.message : 'Riprova.'}`),
    );
  };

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
          onChange={(evento) => cambia(evento.target.value)}
          onFocus={() => {
            smetti.current ??= servizio.staScrivendo();
          }}
          onBlur={finito}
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
