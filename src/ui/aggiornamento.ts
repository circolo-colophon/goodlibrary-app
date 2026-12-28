/**
 * Registra il service worker e avvisa quando una nuova versione è pronta.
 *
 * Non ricarica mai la pagina da sola: `applica` parte dal clic dell'utente e ricarica
 * soltanto la scheda in cui è stato premuto, perché altrove potrebbe esserci una scheda
 * libro a metà.
 */
export async function avviaAggiornamenti(
  nuovaVersione: (applica: () => void) => void,
): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL;
  const registrazione = await navigator.serviceWorker.register(`${base}sw.js`, { scope: base });

  const applica = () => {
    const inAttesa = registrazione.waiting;
    // Un'altra scheda può averla già attivata: basta ricaricare.
    if (!inAttesa) return window.location.reload();
    inAttesa.addEventListener('statechange', () => {
      if (inAttesa.state !== 'installed') window.location.reload();
    });
    inAttesa.postMessage({ type: 'SKIP_WAITING' });
  };

  if (registrazione.waiting) nuovaVersione(applica);
  registrazione.addEventListener('updatefound', () => {
    const inArrivo = registrazione.installing;
    // Senza una versione già attiva è la prima installazione, non un aggiornamento.
    if (!inArrivo || !registrazione.active) return;
    inArrivo.addEventListener('statechange', () => {
      if (inArrivo.state === 'installed') nuovaVersione(applica);
    });
  });

  // Un'app installata resta aperta per giorni: ricontrolla ogni volta che torna in primo piano.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registrazione.update().catch(() => {});
  });
}
