import { useEffect, useState } from 'react';
import { servizio, useSync } from '../dati';
import { CodiceQr } from './CodiceQr';
import { Copia } from './Copia';
import { linkInvito } from './codice';
import './inviti.css';

/** Il proprio invito, per entrare anche da un altro telefono o computer. */
export function AltroDispositivo() {
  const { circolo, chiave, tramite } = useSync();
  const [codice, setCodice] = useState<string | null>(null);
  const [mostra, setMostra] = useState(false);
  const segno = circolo && `${circolo.impronta} ${circolo.gestisce}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: si rifà quando cambia la chiave o chi gestisce.
  useEffect(() => {
    let attivo = true;
    servizio.mioInvito().then((nuovo) => attivo && setCodice(nuovo));
    return () => {
      attivo = false;
    };
  }, [segno, chiave?.scadenza, tramite]);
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
