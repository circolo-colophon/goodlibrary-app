import { type CSSProperties, useState } from 'react';
import { allarga, INTERO, type Riquadro, zone } from '../../dominio/riquadro';
import type { TipoFoto } from '../../estrazione/tipi';
import { Finestra } from '../Finestra';
import { type Bozza, incollato, testiDellaFonte } from './bozza';
import { useIndirizzo } from './immagini';
import type { Fonte } from './scheda';
import { PAGINE } from './testi';

type Pagine = Pick<Bozza, 'foto' | 'testo'>;

/**
 * Una parte di una foto. È l'immagine intera, ingrandita e spostata dentro una cornice: così non
 * servono copie, e resta nitida anche a tutto schermo.
 */
export function Zona({
  tipo,
  misure,
  zona = INTERO,
  altezza,
  alt = '',
}: {
  tipo: TipoFoto;
  misure: { larghezza: number; altezza: number };
  zona?: Riquadro;
  /** Altezza massima, in rem. */
  altezza?: number;
  alt?: string;
}) {
  const indirizzo = useIndirizzo(tipo);
  const proporzione = (zona.w * misure.larghezza) / (zona.h * misure.altezza);
  const cornice: CSSProperties = {
    aspectRatio: proporzione,
    width: altezza ? `min(100%, ${(altezza * proporzione).toFixed(2)}rem)` : '100%',
  };
  return (
    <span className="zona" style={cornice}>
      {indirizzo && (
        <img
          src={indirizzo}
          alt={alt}
          draggable={false}
          style={{
            width: `${100 / zona.w}%`,
            left: `${(-100 * zona.x) / zona.w}%`,
            top: `${(-100 * zona.y) / zona.h}%`,
          }}
        />
      )}
    </span>
  );
}

/** Da dove viene un valore: il pezzo di foto, da ingrandire con un tocco, o la riga incollata. */
export function Ritaglio({
  fonte,
  pagine,
  di,
}: {
  fonte: Fonte;
  pagine: Pagine;
  /** Il campo a cui si riferisce, per chi non vede l'immagine. */
  di: string;
}) {
  const [aperto, setAperto] = useState(false);
  const testi = testiDellaFonte(pagine, fonte);
  const foto = pagine.foto[fonte.foto];
  if (fonte.foto === 'colophon' && incollato(pagine)) {
    return (
      <blockquote className="riga-incollata" aria-label={`Testo incollato, ${di}`}>
        {testi.join('\n')}
      </blockquote>
    );
  }
  const riquadri = fonte.righe.flatMap((i) => foto?.righe[i]?.box ?? []).map(dentro);
  if (!foto || !riquadri.length) return null;
  const parti = zone(riquadri);
  const { della } = PAGINE[fonte.foto];
  return (
    <>
      <button
        type="button"
        className="ritaglio"
        aria-label={`Ingrandisci il ritaglio ${della}, ${di}. Vi si legge: ${testi.join(' ')}`}
        onClick={() => setAperto(true)}
      >
        {parti.map((zona) => (
          <Zona
            key={`${zona.x} ${zona.y}`}
            tipo={fonte.foto}
            misure={foto}
            zona={zona}
            altezza={parti.length > 1 ? 3 : 5}
          />
        ))}
      </button>
      {aperto && (
        <Finestra titolo={`${di}, dalla foto ${della}`} chiudi={() => setAperto(false)}>
          <div className="ingrandita">
            {parti.map((zona) => (
              <Zona
                key={`${zona.x} ${zona.y}`}
                tipo={fonte.foto}
                misure={foto}
                zona={allarga(zona, 0.04, 0.03)}
              />
            ))}
            <p>La pagina intera:</p>
            <Zona tipo={fonte.foto} misure={foto} alt={`Foto intera ${della}`} />
          </div>
          <button type="button" onClick={() => setAperto(false)}>
            Chiudi
          </button>
        </Finestra>
      )}
    </>
  );
}

/** L'OCR può uscire dal bordo della foto. */
function dentro({ x, y, w, h }: Riquadro): Riquadro {
  const [sinistra, sopra] = [Math.max(0, x), Math.max(0, y)];
  return { x: sinistra, y: sopra, w: Math.min(1, x + w) - sinistra, h: Math.min(1, y + h) - sopra };
}
