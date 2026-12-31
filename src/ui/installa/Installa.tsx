import { useState } from 'react';
import { ambiente, useInstalla } from '../inviti/dispositivo';
import { ComeInstallare } from './ComeInstallare';
import { useRicordo } from './ricordo';

/** In Impostazioni, solo se l'app non è già installata. */
export function Installa() {
  const [dove] = useState(ambiente);
  const { esito } = useInstalla();
  const [prima] = useState(esito);
  const ricordo = useRicordo();
  if (dove === 'installata' || !ricordo) return null;
  // Appena installata resta, finché non si cambia pagina: dice dove trovarla.
  const appena = esito === 'accettata' && prima !== 'accettata';
  if ((ricordo.installata || esito === 'accettata') && !appena) return null;
  return (
    <section aria-labelledby="installa">
      <h2 id="installa">Installa l’app</h2>
      <ComeInstallare />
    </section>
  );
}
