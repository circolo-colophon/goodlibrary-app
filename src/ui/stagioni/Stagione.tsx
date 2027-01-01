import { useEffect, useState } from 'react';
import { oggi } from '../../dominio/date';
import { effettoDi } from '../../dominio/stagioni';
import { useAspetto } from '../aspetto';
import { fermo } from '../movimento';
import { avvia } from './effetti';
import { useEffettiAccesi, useRidotto } from './scelta';

/** L'effetto del giorno, dietro alla mia Libreria. Il giorno si guarda solo quando la si apre. */
export function Stagione() {
  const [effetto] = useState(() => effettoDi(oggi()));
  const aspetto = useAspetto();
  const accesi = useEffettiAccesi();
  const ridotto = useRidotto();
  // biome-ignore lint/correctness/useExhaustiveDependencies: ogni aspetto ha la sua opacità, e i suoi libri da aspettare.
  useEffect(() => {
    return effetto && accesi && !ridotto && !fermo() ? avvia(effetto) : undefined;
  }, [effetto, accesi, ridotto, aspetto]);
  return null;
}
