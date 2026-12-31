import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from 'react';
import type { RigaPagina } from '../../estrazione/citazione';
import type { Bordi } from '../../ocr/spiana';
import { BordiPagina, OmbraAccanto } from './BordiPagina';
import type { Bozza, FotoCitazione, Punto } from './bozza';

/** L'immagine che si vede davvero: quella nuova ne prende il posto solo quando è pronta. */
function useMostrata(blob: Blob | null) {
  const [mostrata, setMostrata] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    const nuova = blob && { blob, url: URL.createObjectURL(blob) };
    setMostrata(nuova);
    return () => {
      if (nuova) URL.revokeObjectURL(nuova.url);
    };
  }, [blob]);
  return mostrata;
}

const dentro = (valore: number) => Math.min(1, Math.max(0, valore));
const quota = (valore: number) => `${(100 * valore).toFixed(2)}%`;

/** La pagina fotografata, su cui si toccano la prima e l'ultima riga della citazione. */
export function FotoPagina({
  immagine,
  righe,
  tocchi,
  estremi,
  bordi,
  spostaBordi,
  tocca,
  toccaRiga,
}: {
  immagine: Blob | null;
  /** Vuote finché la pagina non è letta. */
  righe: RigaPagina[];
  tocchi: Punto[];
  estremi: number[];
  /** I lati della pagina, se nella foto si vede altro oltre a lei. */
  bordi: Bordi | null;
  /** Se c'è, i lati si vedono e si spostano. */
  spostaBordi: ((bordi: Bordi) => void) | null;
  tocca: (punto: Punto, immagine: Blob) => void;
  toccaRiga: (riga: number) => void;
}) {
  const mostrata = useMostrata(immagine);
  const cornice = useRef<HTMLDivElement>(null);
  // Con Tab si entra nella pagina una volta sola, poi ci si muove con le frecce.
  const [indicata, setIndicata] = useState(0);

  const conDito = (evento: MouseEvent) => {
    const riquadro = cornice.current?.getBoundingClientRect();
    // Senza coordinate viene dalla tastiera, e lo gestisce il pulsante della riga.
    if (!mostrata || !riquadro || evento.detail === 0) return;
    tocca(
      {
        x: dentro((evento.clientX - riquadro.left) / riquadro.width),
        y: dentro((evento.clientY - riquadro.top) / riquadro.height),
      },
      mostrata.blob,
    );
  };
  const conFrecce = (evento: KeyboardEvent) => {
    if (!(evento.target as Element).matches('.riga-pagina')) return;
    const meta = { ArrowDown: indicata + 1, ArrowUp: indicata - 1, Home: 0, End: righe.length - 1 }[
      evento.key
    ];
    if (meta === undefined || !righe[meta]) return;
    evento.preventDefault();
    setIndicata(meta);
    cornice.current?.querySelectorAll<HTMLElement>('.riga-pagina')[meta]?.focus();
  };
  if (!mostrata) return null;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: chi non usa il dito ha un pulsante per riga.
    <div ref={cornice} className="pagina-foto" onClick={conDito} onKeyDown={conFrecce}>
      <img src={mostrata.url} alt="La pagina che hai fotografato" draggable={false} />
      {bordi && <OmbraAccanto bordi={bordi} />}
      {!righe.length &&
        tocchi.map(({ y }, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: sono al massimo due, in ordine di tocco.
          <span key={i} className="tocco" style={{ top: quota(y) }} aria-hidden="true" />
        ))}
      {righe.map(({ testo, box }, i) => (
        <button
          // biome-ignore lint/suspicious/noArrayIndexKey: le righe non cambiano ordine.
          key={i}
          type="button"
          className="riga-pagina"
          aria-pressed={estremi.includes(i)}
          tabIndex={i === Math.min(indicata, righe.length - 1) ? 0 : -1}
          aria-label={testo}
          style={{
            left: quota(dentro(box.x)),
            top: quota(dentro(box.y)),
            width: quota(dentro(box.x + box.w) - dentro(box.x)),
            height: quota(box.h),
          }}
          onFocus={() => setIndicata(i)}
          onClick={(evento) => {
            if (evento.detail === 0) toccaRiga(i);
          }}
        />
      ))}
      {bordi && spostaBordi && <BordiPagina bordi={bordi} sposta={spostaBordi} />}
    </div>
  );
}

/** Il pezzo di pagina con le righe scelte, grande quanto lo schermo. */
export function RigheScelte({
  immagine,
  foto: { larghezza, altezza, righe },
  estremi: [prima = 0, ultima = 0],
}: {
  immagine: Blob | null;
  foto: FotoCitazione;
  estremi: Bozza['estremi'];
}) {
  const mostrata = useMostrata(immagine);
  const box = righe.slice(prima, ultima + 1).map((riga) => riga.box);
  if (!mostrata || !box.length) return null;
  const x = dentro(Math.min(...box.map((b) => b.x)) - 0.015);
  const y = dentro(Math.min(...box.map((b) => b.y)) - 0.006);
  const w = dentro(Math.max(...box.map((b) => b.x + b.w)) + 0.015) - x;
  const h = dentro(Math.max(...box.map((b) => b.y + b.h)) + 0.006) - y;
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: se le righe sono tante si scorre, anche da tastiera.
    <section className="righe-scelte" tabIndex={0} aria-label="Le righe che hai scelto, nella foto">
      <div style={{ aspectRatio: (w * larghezza) / (h * altezza) }}>
        <img
          src={mostrata.url}
          alt=""
          draggable={false}
          style={{
            width: `${100 / w}%`,
            left: `${(-100 * x) / w}%`,
            top: `${(-100 * y) / h}%`,
          }}
        />
      </div>
    </section>
  );
}
