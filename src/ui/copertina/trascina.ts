import { type KeyboardEvent, type PointerEvent, type RefObject, useRef } from 'react';
import type { Angolo } from '../../dominio/riquadro';

export const NOMI_ANGOLI: Record<Angolo, string> = {
  'alto-sinistra': 'in alto a sinistra',
  'alto-destra': 'in alto a destra',
  'basso-sinistra': 'in basso a sinistra',
  'basso-destra': 'in basso a destra',
};
const FRECCE: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export const percento = (n: number) => `${(100 * n).toFixed(2)}%`;

/** Gesti per un angolo, con il dito o con le frecce. Gli spostamenti sono relativi alla cornice. */
export function useTrascina(
  cornice: RefObject<HTMLElement | null>,
  sposta: (angolo: Angolo, dx: number, dy: number) => void,
  passo = 0.01,
  finito: () => void = () => {},
) {
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const lascia = () => {
    ultimo.current = null;
    finito();
  };
  return (angolo: Angolo) => ({
    onPointerDown: (evento: PointerEvent<HTMLElement>) => {
      evento.currentTarget.setPointerCapture(evento.pointerId);
      ultimo.current = { x: evento.clientX, y: evento.clientY };
      sposta(angolo, 0, 0);
    },
    onPointerMove: (evento: PointerEvent) => {
      const area = cornice.current?.getBoundingClientRect();
      if (!ultimo.current || !area) return;
      const dx = (evento.clientX - ultimo.current.x) / area.width;
      const dy = (evento.clientY - ultimo.current.y) / area.height;
      ultimo.current = { x: evento.clientX, y: evento.clientY };
      sposta(angolo, dx, dy);
    },
    onPointerUp: lascia,
    onPointerCancel: lascia,
    onKeyDown: (evento: KeyboardEvent) => {
      const verso = FRECCE[evento.key];
      if (!verso) return;
      evento.preventDefault();
      const quanto = evento.shiftKey ? 5 * passo : passo;
      sposta(angolo, verso[0] * quanto, verso[1] * quanto);
    },
    onBlur: finito,
  });
}
