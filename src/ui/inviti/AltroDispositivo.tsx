import { useState } from 'react';
import { CodiceQr } from './CodiceQr';
import { Copia } from './Copia';
import { linkInvito } from './codice';
import { useMioInvito } from './mioInvito';
import './inviti.css';

/** Il proprio invito, per entrare anche da un altro telefono o computer. */
export function AltroDispositivo() {
  const codice = useMioInvito();
  const [mostra, setMostra] = useState(false);
  if (!codice) return null;
  const link = linkInvito(codice);
  return (
    <>
      <h3>Aggiungi un altro dispositivo</h3>
      {mostra ? (
        <>
          <p>
            Inquadra questo codice con la fotocamera dell’altro telefono, oppure copia il link e
            aprilo sull’altro dispositivo.
          </p>
          <CodiceQr testo={link} descrizione="Codice QR con il tuo invito" />
          <p className="nota">È il tuo accesso personale: chi lo inquadra entra al posto tuo.</p>
          <div className="azioni">
            <Copia testo={link}>Copia il link</Copia>
            <button type="button" className="secondario" onClick={() => setMostra(false)}>
              Nascondi
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="secondario" onClick={() => setMostra(true)}>
          Mostra il mio invito
        </button>
      )}
    </>
  );
}
