import { type KeyboardEvent, type PointerEvent, type RefObject, useRef } from 'react';
import type { Angolo } from '../../dominio/riquadro';
import { Passo } from './gesto';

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

/** Le misure della cornice a schermo, in pixel CSS. */
export interface Area {
  w: number;
  h: number;
}

/** Gli spostamenti sono relativi alla cornice, da 0 a 1. */
export interface Azioni {
  /** Al massimo una volta per fotogramma. */
  muovi: (angolo: Angolo, dx: number, dy: number) => void;
  /** Con le frecce; se manca vale `muovi`. */
  tasto?: (angolo: Angolo, dx: number, dy: number, area: Area) => void;
  inizia?: (angolo: Angolo, area: Area) => void;
  /** `mosso` è falso se l'angolo è stato solo toccato. */
  finisci?: (angolo: Angolo, mosso: boolean) => void;
  lascia?: () => void;
}

interface Gesto {
  angolo: Angolo;
  puntatore: number;
  passo: Passo;
  area: Area;
  /** In pixel, non ancora applicato. */
  attesa: { x: number; y: number };
  mosso: boolean;
  turno: number;
}

/**
 * Gesti per un angolo, con il dito o con le frecce. Le misure si leggono una volta sola, all'inizio:
 * chiederle a ogni movimento costringe il browser a rifare i conti della pagina.
 */
export function useTrascina(
  cornice: RefObject<HTMLElement | null>,
  { muovi, tasto, inizia, finisci, lascia }: Azioni,
  passo = 0.01,
) {
  const gesto = useRef<Gesto | null>(null);
  const misura = (): Area | null => {
    const area = cornice.current?.getBoundingClientRect();
    return area?.width && area.height ? { w: area.width, h: area.height } : null;
  };
  const applica = (g: Gesto) => {
    cancelAnimationFrame(g.turno);
    g.turno = 0;
    const { x, y } = g.attesa;
    if (!x && !y) return;
    g.attesa = { x: 0, y: 0 };
    g.mosso = true;
    muovi(g.angolo, x / g.area.w, y / g.area.h);
  };
  const concludi = (evento: PointerEvent) => {
    const g = gesto.current;
    if (g?.puntatore !== evento.pointerId) return;
    applica(g);
    gesto.current = null;
    finisci?.(g.angolo, g.mosso);
  };
  const dito = ({ clientX: x, clientY: y, timeStamp: t }: PointerEvent) => ({ x, y, t });

  return (angolo: Angolo) => ({
    onPointerDown: (evento: PointerEvent<HTMLElement>) => {
      const area = misura();
      // Un secondo dito non porta via l'angolo al primo.
      if (gesto.current || !area) return;
      evento.currentTarget.setPointerCapture(evento.pointerId);
      gesto.current = {
        angolo,
        puntatore: evento.pointerId,
        passo: new Passo(dito(evento), evento.pointerType !== 'mouse'),
        area,
        attesa: { x: 0, y: 0 },
        mosso: false,
        turno: 0,
      };
      inizia?.(angolo, area);
    },
    onPointerMove: (evento: PointerEvent) => {
      const g = gesto.current;
      if (g?.puntatore !== evento.pointerId) return;
      const { x, y } = g.passo.muovi(dito(evento));
      g.attesa.x += x;
      g.attesa.y += y;
      if (!g.turno) g.turno = requestAnimationFrame(() => gesto.current === g && applica(g));
    },
    onPointerUp: concludi,
    onPointerCancel: concludi,
    onKeyDown: (evento: KeyboardEvent) => {
      const verso = FRECCE[evento.key];
      const area = verso && !gesto.current && misura();
      if (!area) return;
      evento.preventDefault();
      const quanto = evento.shiftKey ? 5 * passo : passo;
      (tasto ?? muovi)(angolo, verso[0] * quanto, verso[1] * quanto, area);
    },
    // Toccare un altro angolo toglie il fuoco a questo mentre il gesto è già cominciato.
    onBlur: () => {
      if (!gesto.current) lascia?.();
    },
  });
}
