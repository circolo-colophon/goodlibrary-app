import { useState } from 'react';
import { modificaLibro } from '../../dominio/crea';
import type { Libro } from '../../dominio/schemi';
import { archivio, visibili } from '../dati';
import { indirizzoLibro } from '../rotte';

/** Un libro salvato con titolo e autori soltanto: si completa con le foto, oppure va bene così. */
export function DaCompletare({
  libro,
  io,
  prova,
}: {
  libro: Libro;
  io: string | null;
  prova: (lavoro: () => Promise<void>) => Promise<boolean>;
}) {
  const [tolto, setTolto] = useState(false);
  const segna = (daCompletare: boolean) =>
    void prova(async () => {
      const attuale = await visibili.libro(libro.id);
      if (!attuale) throw new Error('Nel frattempo questo libro è stato cancellato.');
      await archivio.salva('libri', modificaLibro(attuale, { daCompletare }, io));
      setTolto(!daCompletare);
    });
  return (
    <>
      <div role="status">
        {tolto && !libro.daCompletare && (
          <p className="appena-finito">
            Non è più tra i libri da completare.{' '}
            <button type="button" className="secondario" onClick={() => segna(true)}>
              Annulla
            </button>
          </p>
        )}
      </div>
      {libro.daCompletare && (
        <section aria-labelledby="da-completare" className="da-completare">
          <h2 id="da-completare">Da completare</h2>
          <p>Mancano i dati che stanno nel frontespizio e nel colophon.</p>
          <div className="azioni">
            <a className="bottone" href={`${indirizzoLibro(libro.id)}/completa`}>
              Completa con le foto
            </a>
            <button type="button" className="secondario" onClick={() => segna(false)}>
              Va bene così
            </button>
          </div>
        </section>
      )}
    </>
  );
}
