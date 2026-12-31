import { useCitazione } from '../dati';
import { indirizzoCitazione } from '../rotte';

/** Il link per aggiungere una citazione a un mio libro, o per riprendere quella lasciata a metà. */
export function VaiACitazione({ libroId }: { libroId: string }) {
  const { bozza } = useCitazione();
  const aMeta = bozza?.libroId === libroId;
  return (
    <a className="bottone secondario cita" href={indirizzoCitazione(libroId)}>
      {aMeta ? 'Riprendi la citazione' : 'Aggiungi una citazione'}
    </a>
  );
}
