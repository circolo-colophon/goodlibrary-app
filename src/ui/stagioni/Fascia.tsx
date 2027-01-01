import { useEffect, useRef } from 'react';
import { mostraIn } from './effetti';

/**
 * Da mettere dentro a ciò che resta fermo e copre il resto con il suo fondo, come il libro scelto in
 * Scaffale: gli effetti passano anche lì, sopra al fondo e sotto a tutto il contenuto.
 */
export function Fascia() {
  const nodo = useRef<HTMLDivElement>(null);
  useEffect(() => (nodo.current ? mostraIn(nodo.current) : undefined), []);
  return <div ref={nodo} className="stagione-fascia" aria-hidden="true" />;
}
