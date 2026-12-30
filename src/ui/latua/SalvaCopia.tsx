import { useState } from 'react';
import { istante } from '../../dominio/date';
import { salvaCopia, useSync } from '../dati';
import { scarica } from '../scarica';

type Esito = { esclusi: number } | 'errore' | null;

/** La propria libreria in un file .zip, con le copertine che si riescono a scaricare. */
export function SalvaCopia({ principale = false }: { principale?: boolean }) {
  const { io } = useSync();
  const [attesa, setAttesa] = useState<string | null>(null);
  const [esito, setEsito] = useState<Esito>(null);
  const salva = async () => {
    setEsito(null);
    setAttesa('Preparo la copia…');
    try {
      const { zip, esclusi } = await salvaCopia((fatte, tutte) =>
        setAttesa(`Scarico le copertine: ${fatte} di ${tutte}…`),
      );
      scarica(zip, `goodlibrary-${io ?? 'libreria'}-${istante().slice(0, 10)}.zip`);
      setEsito({ esclusi: esclusi.length });
    } catch {
      setEsito('errore');
    }
    setAttesa(null);
  };
  return (
    <>
      <button
        type="button"
        className={principale ? undefined : 'secondario'}
        disabled={attesa !== null}
        onClick={() => void salva()}
      >
        Salva una copia (.zip)
      </button>
      <span role="status">
        {attesa}
        {esito && esito !== 'errore' && 'Copia salvata.'}
        {esito && esito !== 'errore' && esito.esclusi > 0 && (
          <>
            {' '}
            {esito.esclusi === 1 ? 'Manca un file' : `Mancano ${esito.esclusi} file`}, di solito
            copertine non ancora scaricate su questo dispositivo: riprova quando c’è rete.
          </>
        )}
      </span>
      {esito === 'errore' && (
        <span role="alert" className="errore">
          Non sono riuscito a salvare la copia.
        </span>
      )}
    </>
  );
}
