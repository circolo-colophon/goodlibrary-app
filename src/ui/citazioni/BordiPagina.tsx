import { type KeyboardEvent, type PointerEvent, useRef } from 'react';
import type { Bordi } from '../../ocr/spiana';

type Lato = keyof Bordi;
type Presa = 'alto' | 'mezzo' | 'basso';

/** Dove stanno le tre prese di un lato, e quanto si sposta ogni punto trascinandole. */
const PRESE: Record<Presa, { y: number; peso: (y: number) => number }> = {
  alto: { y: 0.1, peso: (y) => 1 - y },
  mezzo: { y: 0.5, peso: () => 1 },
  basso: { y: 0.9, peso: (y) => y },
};
const LATI: Lato[] = ['sinistra', 'destra'];
const NOMI: Record<Presa, string> = { alto: 'in alto', mezzo: 'tutto', basso: 'in basso' };
/** Tra un lato e l'altro resta sempre almeno questo. */
const STRETTA = 0.1;

const quotaDi = (i: number, lato: number[]) => i / (lato.length - 1);
const posizione = (lato: number[], y: number) => lato[Math.round(y * (lato.length - 1))] ?? 0;

/** Sposta un lato per una delle sue prese: resta curvo com'era, e non scavalca l'altro. */
export function spostaLato(bordi: Bordi, lato: Lato, presa: Presa, di: number): Bordi {
  const { peso } = PRESE[presa];
  const altro = bordi[lato === 'sinistra' ? 'destra' : 'sinistra'];
  const punti = bordi[lato].map((x, i) => {
    const nuovo = x + di * peso(quotaDi(i, bordi[lato]));
    const limite = altro[i] ?? (lato === 'sinistra' ? 1 : 0);
    return lato === 'sinistra'
      ? Math.max(0, Math.min(nuovo, limite - STRETTA))
      : Math.min(1, Math.max(nuovo, limite + STRETTA));
  });
  return { ...bordi, [lato]: punti };
}

const tracciato = (lato: number[]) =>
  lato.map((x, i) => `${(100 * x).toFixed(2)},${(100 * quotaDi(i, lato)).toFixed(2)}`);

/** Un velo su ciò che non si legge. */
export function OmbraAccanto({ bordi: { sinistra, destra } }: { bordi: Bordi }) {
  return (
    <svg className="ombra-accanto" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <polygon points={['0,0', ...tracciato(sinistra), '0,100'].join(' ')} />
      <polygon points={['100,0', ...tracciato(destra), '100,100'].join(' ')} />
    </svg>
  );
}

/** I due lati della pagina, da trascinare: per la presa di mezzo si spostano interi. */
export function BordiPagina({ bordi, sposta }: { bordi: Bordi; sposta: (bordi: Bordi) => void }) {
  const cornice = useRef<HTMLDivElement>(null);
  const preso = useRef<{ da: number; bordi: Bordi } | null>(null);
  const muovi = (evento: PointerEvent, lato: Lato, presa: Presa) => {
    const larghezza = cornice.current?.getBoundingClientRect().width;
    if (!preso.current || !larghezza) return;
    const di = (evento.clientX - preso.current.da) / larghezza;
    sposta(spostaLato(preso.current.bordi, lato, presa, di / PRESE[presa].peso(PRESE[presa].y)));
  };
  const conTasti = (evento: KeyboardEvent, lato: Lato, presa: Presa) => {
    const verso = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[evento.key];
    if (!verso) return;
    evento.preventDefault();
    sposta(spostaLato(bordi, lato, presa, verso * (evento.shiftKey ? 0.03 : 0.005)));
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: ferma solo i tocchi, che sotto scelgono le righe.
    // biome-ignore lint/a11y/useKeyWithClickEvents: come sopra.
    <div ref={cornice} className="bordi-pagina" onClick={(evento) => evento.stopPropagation()}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {LATI.map((lato) => (
          <polyline key={lato} points={tracciato(bordi[lato]).join(' ')} />
        ))}
      </svg>
      {LATI.flatMap((lato) =>
        (Object.keys(PRESE) as Presa[]).map((presa) => {
          const x = posizione(bordi[lato], PRESE[presa].y);
          return (
            <span
              key={`${lato} ${presa}`}
              className="presa-bordo"
              role="slider"
              tabIndex={0}
              aria-label={`Bordo ${lato === 'sinistra' ? 'sinistro' : 'destro'}, ${NOMI[presa]}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(100 * x)}
              style={{ left: `${100 * x}%`, top: `${100 * PRESE[presa].y}%` }}
              onPointerDown={(evento) => {
                evento.currentTarget.setPointerCapture(evento.pointerId);
                preso.current = { da: evento.clientX, bordi };
              }}
              onPointerMove={(evento) => muovi(evento, lato, presa)}
              onPointerUp={() => {
                preso.current = null;
              }}
              onPointerCancel={() => {
                preso.current = null;
              }}
              onKeyDown={(evento) => conTasti(evento, lato, presa)}
            />
          );
        }),
      )}
    </div>
  );
}
