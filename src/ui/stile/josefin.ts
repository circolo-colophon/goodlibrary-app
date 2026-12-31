import josefin from '@fontsource/josefin-sans/files/josefin-sans-latin-600-normal.woff2?url';

/**
 * Tiene da parte il carattere dei titoli dello Scaffale, così c'è anche senza rete. Il service worker
 * non lo scarica per tutti, e alla prima visita il browser l'ha già preso prima che lui parta.
 */
export async function conservaJosefin(): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  await navigator.serviceWorker.ready;
  const caratteri = await caches.open('caratteri');
  if (!(await caratteri.match(josefin))) await caratteri.add(josefin);
}
