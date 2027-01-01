import { useEffect, useMemo } from 'react';
import { oggi } from '../../dominio/date';
import { effettoDi } from '../../dominio/stagioni';
import { useAspetto } from '../aspetto';
import { fermo } from '../movimento';
import type { Rotta } from '../rotte';
import { avvia } from './effetti';
import { useEffettiAccesi, useRidotto } from './scelta';

/** Dove passano gli effetti. Mai dove si legge o si lavora: la scheda di un libro, le citazioni, Aggiungi. */
const PAGINE: Rotta[] = ['libri', 'amici', 'amico', 'diario', 'statistiche'];
export const haEffetti = (rotta: Rotta | null): boolean => rotta !== null && PAGINE.includes(rotta);

/**
 * L'effetto del giorno. Sta in `App`, non nelle pagine: passando dall'una all'altra continua da dov'è.
 * Il giorno si guarda a ogni cambio di `pagina`, mai mentre se ne guarda una.
 */
export function Stagione({ pagina }: { pagina: string }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: conta il cambio di pagina.
  const effetto = useMemo(() => effettoDi(oggi()), [pagina]);
  const aspetto = useAspetto();
  const accesi = useEffettiAccesi();
  const ridotto = useRidotto();
  // biome-ignore lint/correctness/useExhaustiveDependencies: ogni aspetto ha la sua opacità, e i suoi libri da aspettare.
  useEffect(() => {
    return effetto && accesi && !ridotto && !fermo() ? avvia(effetto) : undefined;
  }, [effetto, accesi, ridotto, aspetto]);
  return null;
}
