import { useRef, useState } from 'react';
import { type Angolo, INTERO, type Riquadro, spostaAngolo } from '../../dominio/riquadro';
import type { TipoFoto } from '../../estrazione/tipi';
import { NOMI_ANGOLI, percento, useTrascina } from '../copertina/trascina';
import { Finestra } from '../Finestra';
import type { FotoBozza } from './bozza';
import { Zona } from './Ritaglio';
import { PAGINE } from './testi';
import '../copertina/copertina.css';

/** Toglie da una foto ciò che non va letto, come la pagina accanto. */
export function RitagliaFoto({
  tipo,
  foto,
  usa,
  chiudi,
}: {
  tipo: TipoFoto;
  foto: FotoBozza;
  usa: (riquadro: Riquadro) => void;
  chiudi: () => void;
}) {
  const [riquadro, setRiquadro] = useState(INTERO);
  const cornice = useRef<HTMLDivElement>(null);
  const gesti = useTrascina(cornice, {
    muovi: (angolo, dx, dy) => setRiquadro((r) => spostaAngolo(r, angolo, dx, dy)),
  });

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
          {(Object.keys(NOMI_ANGOLI) as Angolo[]).map((angolo) => (
            <button
              key={angolo}
              type="button"
              className="angolo"
              aria-label={`Angolo ${NOMI_ANGOLI[angolo]}`}
              style={{
                left: percento(angolo.endsWith('sinistra') ? x : x + w),
                top: percento(angolo.startsWith('alto') ? y : y + h),
              }}
              {...gesti(angolo)}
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
