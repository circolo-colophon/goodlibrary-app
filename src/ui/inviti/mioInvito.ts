import { useEffect, useState } from 'react';
import { servizio, useSync } from '../dati';

/** Il codice per entrare come me da un'altra parte; `null` se qui non c'è, o non si sa ancora. */
export function useMioInvito(): string | null {
  const { circolo, chiave, tramite } = useSync();
  const [codice, setCodice] = useState<string | null>(null);
  const segno = circolo && `${circolo.impronta} ${circolo.gestisce}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: si rifà quando cambia la chiave o chi gestisce.
  useEffect(() => {
    let attivo = true;
    servizio.mioInvito().then((nuovo) => attivo && setCodice(nuovo));
    return () => {
      attivo = false;
    };
  }, [segno, chiave?.scadenza, tramite]);
  return codice;
}
