import { useState } from 'react';
import type { Utente } from '../../dominio/schemi';
import { archivio } from '../dati';

const elenco = new Intl.ListFormat('it');

/** Chi ha il libro in casa. Ognuno segna solo la propria copia. */
export function Copie({
  libroId,
  utenti,
  login,
  prova,
}: {
  libroId: string;
  utenti: Utente[];
  login: string | null;
  prova: (lavoro: () => Promise<void>) => Promise<boolean>;
}) {
  const io = utenti.find((utente) => utente.login === login);
  const mia = Boolean(io?.copie.includes(libroId));
  // La casella risponde subito, senza aspettare l'archivio.
  const [scelta, setScelta] = useState<boolean | null>(null);
  if (scelta === mia) setScelta(null);
  const altri = utenti
    .filter((utente) => utente !== io && utente.copie.includes(libroId))
    .map(({ nome }) => nome)
    .sort((a, b) => a.localeCompare(b, 'it'));
  if (!io && !altri.length) return null;
  return (
    <section aria-labelledby="copie" className="copie">
      <h2 id="copie">Chi ce l’ha</h2>
      {io && (
        <label className="opzione">
          <input
            type="checkbox"
            checked={scelta ?? mia}
            onChange={async (evento) => {
              const possiede = evento.target.checked;
              setScelta(possiede);
              const riuscito = await prova(() => archivio.segnaCopia(io.login, libroId, possiede));
              if (!riuscito) setScelta(null);
            }}
          />
          <span>Ne ho una copia</span>
        </label>
      )}
      <p>
        {altri.length
          ? `${altri.length === 1 ? 'Ne ha' : 'Ne hanno'} una copia ${mia ? 'anche ' : ''}${elenco.format(altri)}.`
          : 'Nessun amico ha segnato di averne una copia.'}
      </p>
    </section>
  );
}
