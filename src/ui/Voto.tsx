import { type CSSProperties, useId, useRef } from 'react';
import { votoInTesto } from './libreria/testi';
import './voto.css';

const VOTI = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);

const STELLA = 'l3 6.6 7.2.8-5.4 4.9 1.5 7.1-6.3-3.6-6.3 3.6 1.5-7.1-5.4-4.9 7.2-.8z';
/** Cinque stelle in fila, larghe 120 e alte 24. */
export const CINQUE = [0, 1, 2, 3, 4].map((i) => `M${12 + 24 * i} 2${STELLA}`).join('');

/** Solo il disegno: il valore va sempre scritto accanto. */
export function Stelle({ voto }: { voto: number }) {
  return (
    <span className="stelle" aria-hidden="true" style={{ '--voto': voto } as CSSProperties}>
      {['stelle-vuote', 'stelle-piene'].map((strato) => (
        <svg key={strato} className={strato} viewBox="0 0 120 24" aria-hidden="true">
          <path d={CINQUE} />
        </svg>
      ))}
    </span>
  );
}

/**
 * Dieci mezze stelle da toccare. Sono pulsanti di scelta veri: con la tastiera si usano le frecce,
 * e chi non vede le stelle sente il valore.
 */
export function SceltaVoto({
  voto,
  scegli,
}: {
  voto: number | null;
  scegli: (voto: number | null) => void;
}) {
  const nome = useId();
  const zona = useRef<HTMLDivElement>(null);
  return (
    <fieldset className="scelta-voto">
      <legend>
        Voto <small>facoltativo</small>
      </legend>
      <div className="voto-riga">
        <div className="voto-stelle" ref={zona}>
          <Stelle voto={voto ?? 0} />
          {VOTI.map((v) => (
            <input
              key={v}
              type="radio"
              name={nome}
              aria-label={votoInTesto(v)}
              checked={v === voto}
              onChange={() => scegli(v)}
            />
          ))}
        </div>
        <span className="voto-valore">{voto ? votoInTesto(voto) : 'Nessun voto'}</span>
        {voto !== null && (
          <button
            type="button"
            className="secondario"
            onClick={() => {
              scegli(null);
              // Il pulsante sparisce: la tastiera riparte dalle stelle.
              zona.current?.querySelector('input')?.focus({ preventScroll: true });
            }}
          >
            Togli il voto
          </button>
        )}
      </div>
    </fieldset>
  );
}
