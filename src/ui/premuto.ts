import { useState, useSyncExternalStore } from 'react';

/*
 * Se un pulsante si sposta mentre lo si tocca, il dito si stacca da un'altra parte e il browser butta
 * via il tocco. Dove la pagina cambia da sola, come mentre si leggono le foto, ciò che si vede
 * aspetta che il dito si stacchi.
 */

/** Il clic arriva subito dopo il rilascio, o mai se il dito si è spostato. */
const ATTESA_CLIC = 350;
const SI_TOCCANO = 'button, a, input, label, select, summary, textarea';

/** Il pulsante sotto il dito. */
let premuto: Element | null = null;
let attesa: ReturnType<typeof setTimeout> | undefined;
const ascoltatori = new Set<() => void>();

function cambia(nuovo: Element | null) {
  clearTimeout(attesa);
  if (premuto === nuovo) return;
  premuto = nuovo;
  for (const avvisa of ascoltatori) avvisa();
}

/**
 * Safari, appena la pagina è scorsa, può dare il tocco a chi stava lì un attimo prima: se dice che
 * sotto non c'è nulla da toccare, lo si guarda di nuovo.
 */
function pulsanteSotto({ target, clientX, clientY }: MouseEvent): Element | null {
  if (target instanceof Element && target.closest(SI_TOCCANO)) return target.closest('button');
  return document.elementFromPoint(clientX, clientY)?.closest('button') ?? null;
}

const giu = (evento: PointerEvent) => cambia(pulsanteSotto(evento));
const su = () => {
  clearTimeout(attesa);
  attesa = setTimeout(lascia, ATTESA_CLIC);
};
const lascia = () => cambia(null);

/** Un tocco cominciato e finito sullo stesso pulsante è suo, anche se il browser l'ha dato ad altri. */
function rendi(evento: MouseEvent) {
  // Senza `detail` viene dalla tastiera o da un `click()`.
  if (!premuto || !evento.detail || premuto.contains(evento.target as Node)) return;
  if (pulsanteSotto(evento) !== premuto) return;
  evento.stopPropagation();
  (premuto as HTMLButtonElement).click();
}

function osserva(ascoltatore: () => void) {
  if (!ascoltatori.size) {
    // All'andata, perché nessuno lo nasconda; `lascia` al ritorno, quando il pulsante ha già risposto.
    window.addEventListener('pointerdown', giu, true);
    window.addEventListener('pointerup', su, true);
    window.addEventListener('pointercancel', lascia, true);
    window.addEventListener('click', rendi, true);
    window.addEventListener('click', lascia);
  }
  ascoltatori.add(ascoltatore);
  return () => {
    ascoltatori.delete(ascoltatore);
    if (ascoltatori.size) return;
    window.removeEventListener('pointerdown', giu, true);
    window.removeEventListener('pointerup', su, true);
    window.removeEventListener('pointercancel', lascia, true);
    window.removeEventListener('click', rendi, true);
    window.removeEventListener('click', lascia);
    clearTimeout(attesa);
    premuto = null;
  };
}

/** L'ultimo valore, ma mentre si preme un pulsante resta quello che c'era. */
export function useFermoMentreSiPreme<T>(valore: T): T {
  const fermo = useSyncExternalStore(osserva, () => premuto !== null);
  const [mostrato, setMostrato] = useState(valore);
  if (fermo) return mostrato;
  if (mostrato !== valore) setMostrato(valore);
  return valore;
}
