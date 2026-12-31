import { useEffect, useState } from 'react';
import { avviaAggiornamenti } from './aggiornamento';
import { useAvviso } from './avvisi';

export function AvvisoAggiornamento() {
  const [applica, setApplica] = useState<(() => void) | null>(null);
  useAvviso('aggiornamento', applica !== null);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    avviaAggiornamenti((nuova) => setApplica(() => nuova)).catch((errore: unknown) => {
      console.error('Service worker non registrato', errore);
    });
  }, []);

  return (
    <div role="status">
      {applica && (
        <div className="avviso">
          <span>Nuova versione disponibile</span>
          <button type="button" onClick={applica}>
            Aggiorna
          </button>
        </div>
      )}
    </div>
  );
}
