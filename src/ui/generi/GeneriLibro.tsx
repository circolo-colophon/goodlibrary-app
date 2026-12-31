import { useCallback, useEffect, useRef, useState } from 'react';
import type { Visibile } from '../../archivio/visibili';
import { conGeneri } from '../../dominio/generi';
import type { Libro } from '../../dominio/schemi';
import { useSessioneAttuale } from '../aggiungi/contesto';
import { servizio } from '../dati';
import { SceltaGeneri } from './SceltaGeneri';

/** Il genere di un libro già salvato: ogni tocco si salva da solo, in quel libro. */
export function GeneriLibro({
  dati,
  libro,
}: {
  dati: Visibile | undefined;
  libro: Pick<Libro, 'id' | 'autori' | 'generi'>;
}) {
  const sessione = useSessioneAttuale();
  // Com'è all'inizio: mentre si sceglie il libro cambia, l'ordine dei pulsanti no.
  const [iniziale] = useState(libro);
  const [scelti, setScelti] = useState(iniziale.generi);
  const [errore, setErrore] = useState<string | null>(null);
  /** Tutto ciò che si è toccato: se una scrittura non riesce, ci pensa la successiva. */
  const toccati = useRef(new Map<string, boolean>());
  const ultima = useRef<Promise<void>>(Promise.resolve());

  // Dal primo tocco: tre generi scelti con calma partono insieme, e non in tre invii.
  const riprendi = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      const finito = riprendi.current;
      riprendi.current = null;
      if (finito) void ultima.current.finally(finito);
    },
    [],
  );

  const cambia = useCallback(
    (genere: string, presente: boolean) => {
      riprendi.current ??= servizio.staScrivendo();
      setScelti((prima) => conGeneri(prima, [[genere, presente]]));
      toccati.current.set(genere, presente);
      ultima.current = sessione.cambiaGeneri(iniziale.id, [...toccati.current]).then(
        () => setErrore(null),
        (motivo) =>
          setErrore(`Non salvato. ${motivo instanceof Error ? motivo.message : 'Riprova.'}`),
      );
    },
    [sessione, iniziale.id],
  );

  return (
    <div className="genere-libro">
      <SceltaGeneri titolo="Genere" dati={dati} libro={iniziale} scelti={scelti} cambia={cambia} />
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </div>
  );
}
