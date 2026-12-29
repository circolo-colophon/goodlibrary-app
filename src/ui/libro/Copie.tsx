import { useState } from 'react';
import type { Utente } from '../../dominio/schemi';
import { archivio } from '../dati';

/** Se di un mio libro ho anche quello di carta. */
export function Copie({
  libroId,
  profilo,
  prova,
}: {
  libroId: string;
  profilo: Utente;
  prova: (lavoro: () => Promise<void>) => Promise<boolean>;
}) {
  const mia = profilo.copie.includes(libroId);
  // La casella risponde subito, senza aspettare l'archivio.
  const [scelta, setScelta] = useState<boolean | null>(null);
  if (scelta === mia) setScelta(null);
  return (
    <label className="opzione">
      <input
        type="checkbox"
        checked={scelta ?? mia}
        onChange={async (evento) => {
          const possiede = evento.target.checked;
          setScelta(possiede);
          const riuscito = await prova(() => archivio.segnaCopia(libroId, possiede));
          if (!riuscito) setScelta(null);
        }}
      />
      <span>Ne ho una copia di carta</span>
    </label>
  );
}
