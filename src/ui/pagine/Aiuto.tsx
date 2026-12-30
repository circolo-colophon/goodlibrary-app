import { useState } from 'react';
import { Domande } from '../aiuto/Domande';
import { nomeGestore } from '../amici/ChiGestisce';
import { useSync } from '../dati';
import { ambiente } from '../inviti/dispositivo';
import { useVisibili } from '../visibili';

/** Sta tutto nell'app, quindi si apre anche senza rete. */
export function Aiuto() {
  const { fase, login, tramite } = useSync();
  const dati = useVisibili();
  const [dove] = useState(ambiente);
  if (!dati || fase === 'avvio') return null;
  return (
    <>
      <p>Tocca una domanda per leggere la risposta. Questa pagina si apre anche senza rete.</p>
      <Domande
        gestisce={login !== null && dati.gestisce === login}
        accessoProprio={login !== null && tramite === 'token'}
        gestore={nomeGestore(dati)}
        senzaInstallare={dove === 'iphone' || dove === 'interno-iphone'}
      />
    </>
  );
}
