import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';
import { type Angolo, INTERO, type Riquadro, spostaAngolo } from '../../dominio/riquadro';
import type { TipoFoto } from '../../estrazione/tipi';
import type { FotoBozza } from './bozza';
import { Finestra } from './Finestra';
import { Zona } from './Ritaglio';
import { PAGINE } from './testi';

const ANGOLI: Record<Angolo, string> = {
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

const percento = (n: number) => `${(100 * n).toFixed(2)}%`;

/** Quattro angoli da trascinare con il dito, o da spostare con le frecce. */
export function RitagliaFoto({
  tipo,
  foto,
  iniziale,
  usa,
  chiudi,
}: {
  tipo: TipoFoto;
  foto: FotoBozza;
  iniziale: Riquadro | null;
  usa: (riquadro: Riquadro) => void;
  chiudi: () => void;
}) {
  const [riquadro, setRiquadro] = useState(iniziale ?? INTERO);
  const cornice = useRef<HTMLDivElement>(null);
  const ultimo = useRef<{ x: number; y: number } | null>(null);

  function trascina(angolo: Angolo, evento: PointerEvent) {
    const area = cornice.current?.getBoundingClientRect();
    if (!ultimo.current || !area) return;
    const dx = (evento.clientX - ultimo.current.x) / area.width;
    const dy = (evento.clientY - ultimo.current.y) / area.height;
    ultimo.current = { x: evento.clientX, y: evento.clientY };
    setRiquadro((r) => spostaAngolo(r, angolo, dx, dy));
  }

  function conFrecce(angolo: Angolo, evento: KeyboardEvent) {
    const verso = FRECCE[evento.key];
    if (!verso) return;
    evento.preventDefault();
    const passo = evento.shiftKey ? 0.05 : 0.01;
    setRiquadro((r) => spostaAngolo(r, angolo, verso[0] * passo, verso[1] * passo));
  }

  const { x, y, w, h } = riquadro;
  return (
    <Finestra titolo={`Ritaglia la foto ${PAGINE[tipo].della}`} chiudi={chiudi}>
      <p className="nota">Trascina gli angoli, oppure selezionali e usa le frecce.</p>
      <div className="da-ritagliare">
        <div
          ref={cornice}
          style={{ width: `min(100%, calc(55dvh * ${foto.larghezza / foto.altezza}))` }}
        >
          <Zona tipo={tipo} misure={foto} alt={`Foto intera ${PAGINE[tipo].della}`} />
          <div className="velo">
            <div
              className="scelta"
              style={{
                left: percento(x),
                top: percento(y),
                width: percento(w),
                height: percento(h),
              }}
            />
          </div>
          {(Object.keys(ANGOLI) as Angolo[]).map((angolo) => (
            <button
              key={angolo}
              type="button"
              className="angolo"
              aria-label={`Angolo ${ANGOLI[angolo]}`}
              style={{
                left: percento(angolo.endsWith('sinistra') ? x : x + w),
                top: percento(angolo.startsWith('alto') ? y : y + h),
              }}
              onPointerDown={(evento) => {
                evento.currentTarget.setPointerCapture(evento.pointerId);
                ultimo.current = { x: evento.clientX, y: evento.clientY };
              }}
              onPointerMove={(evento) => trascina(angolo, evento)}
              onPointerUp={() => {
                ultimo.current = null;
              }}
              onPointerCancel={() => {
                ultimo.current = null;
              }}
              onKeyDown={(evento) => conFrecce(angolo, evento)}
            />
          ))}
        </div>
      </div>
      <div className="azioni">
        <button type="button" onClick={() => usa(riquadro)}>
          Usa il ritaglio
        </button>
        <button type="button" className="secondario" onClick={() => setRiquadro(INTERO)}>
          Foto intera
        </button>
        <button type="button" className="secondario" onClick={chiudi}>
          Annulla
        </button>
      </div>
    </Finestra>
  );
}
