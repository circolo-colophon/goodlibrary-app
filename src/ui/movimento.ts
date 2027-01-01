/** Se il movimento va saltato: lo chiede chi usa il dispositivo, o il browser non lo sa fare. */
export const fermo = (): boolean =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ||
  typeof Element.prototype.animate !== 'function';

/**
 * Una copia di un disegno che resta anche quando l'originale sparisce: le immagini diventano canvas,
 * pronte subito. `altezza` è quanto sarà alta sullo schermo, in pixel CSS.
 */
export function calco(nodo: HTMLElement, altezza = nodo.offsetHeight): HTMLElement {
  // In un documento senza finestra le copie delle immagini non si scaricano.
  const copia = document.implementation.createHTMLDocument('').importNode(nodo, true);
  const vere = nodo.querySelectorAll('img');
  copia.querySelectorAll('img').forEach((immagine, i) => {
    const vera = vere[i];
    const tela = document.createElement('canvas');
    if (vera?.complete && vera.naturalHeight) {
      const scala = Math.min(1, (altezza * devicePixelRatio) / vera.naturalHeight);
      tela.width = Math.round(vera.naturalWidth * scala);
      tela.height = Math.round(vera.naturalHeight * scala);
      const disegno = tela.getContext('2d');
      if (disegno) {
        disegno.imageSmoothingQuality = 'high';
        disegno.drawImage(vera, 0, 0, tela.width, tela.height);
      }
    }
    if (vera?.dataset.piena) tela.dataset.piena = vera.dataset.piena;
    immagine.replaceWith(tela);
  });
  return document.adoptNode(copia);
}

/** Quando l'immagine vera è pronta da disegnare, così chi la copre può sparire senza che si noti. */
export async function pronta(nodo: Element | null | undefined): Promise<void> {
  await nodo
    ?.querySelector('img')
    ?.decode()
    .catch(() => {});
  await new Promise((fatto) => requestAnimationFrame(() => requestAnimationFrame(fatto)));
}

/** Quanto può aspettare al massimo un lavoro di fondo. */
const PAZIENZA = 3_000;

/** L'`id` dei movimenti che non finiscono mai, come la neve: chi aspetta la quiete non li guarda. */
export const DI_FONDO = 'di-fondo';
const siMuove = ({ id, playState }: Animation) => id !== DI_FONDO && playState === 'running';

/** Quando nella pagina non si muove più nulla: i lavori di fondo pesanti cominciano solo allora. */
export async function quiete(): Promise<void> {
  const fine = performance.now() + PAZIENZA;
  while (performance.now() < fine) {
    if (!document.getAnimations?.().some(siMuove)) return;
    await new Promise((avanti) => setTimeout(avanti, 100));
  }
}
