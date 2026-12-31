import { useCallback, useEffect, useRef, useState } from 'react';
import { servizio } from '../dati';

/** Ogni tocco si salva subito qui; agli altri si manda tutto insieme, quando la finestra si chiude. */
export function useSalva() {
  const [errore, setErrore] = useState<string | null>(null);
  const coda = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    const finito = servizio.staScegliendo();
    return () => void coda.current.finally(finito);
  }, []);
  const salva = useCallback((lavoro: () => Promise<void>) => {
    coda.current = coda.current.then(lavoro).then(
      () => setErrore(null),
      (problema: unknown) =>
        setErrore(`Non salvato. ${problema instanceof Error ? problema.message : 'Riprova.'}`),
    );
  }, []);
  return { salva, errore };
}
