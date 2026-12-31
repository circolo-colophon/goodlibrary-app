import { useState } from 'react';
import { ambiente, useInstalla } from '../inviti/dispositivo';
import { ComeInstallare } from './ComeInstallare';
import { useRicordo } from './ricordo';

/** Se in Impostazioni c'è ancora da proporre di installare l'app. */
export function useDaInstallare(): boolean {
  const [dove] = useState(ambiente);
  const { esito } = useInstalla();
  const [prima] = useState(esito);
  const ricordo = useRicordo();
  if (dove === 'installata' || !ricordo) return false;
  // Appena installata resta, finché non si cambia pagina: dice dove trovarla.
  const appena = esito === 'accettata' && prima !== 'accettata';
  return appena || !(ricordo.installata || esito === 'accettata');
}

/** In Impostazioni, tra i dispositivi. */
export function Installa() {
  return (
    <section aria-labelledby="installa">
      <h3 id="installa">Installa l’app</h3>
      <ComeInstallare />
    </section>
  );
}
