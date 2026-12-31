import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { VoceLibreria } from '../../dominio/libreria';
import { fermo } from '../movimento';
import { Copertina } from './Copertina';
import type { Fonte } from './colori';

/*
 * La copertina del libro scelto in Scaffale. La cornice sta ferma, e dentro la copertina nuova si
 * posa mentre quella di prima svanisce. Sono strati: chi tocca libri in fretta fa partire ogni cambio
 * da ciò che si vede in quel momento, senza aspettare e senza scatti.
 */

const ENTRA: Keyframe[] = [
  { opacity: 0, transform: 'translateY(18px) scale(0.965)' },
  { opacity: 1, transform: 'none' },
];
const TEMPO_ENTRA = { duration: 380, easing: 'cubic-bezier(0.2, 0.75, 0.25, 1)' };
const ESCE: Keyframe = { opacity: 0, transform: 'scale(0.985)' };
const TEMPO_ESCE: KeyframeAnimationOptions = { duration: 220, easing: 'ease-out', fill: 'both' };
/** Quanto si tiene al massimo la copertina di prima, se quella nuova non è ancora pronta. */
const ISTANTE = 250;

interface Strato {
  numero: number;
  voce: VoceLibreria;
  /** Si può mostrare. Finché l'ultimo non lo è, si vede quello di prima. */
  pronto: boolean;
}

/** Gli strati dopo aver scelto `voce`: resta solo ciò che si vede già, e il nuovo in cima. */
function conNuovo(strati: Strato[], voce: VoceLibreria): Strato[] {
  const numero = (strati.at(-1)?.numero ?? 0) + 1;
  if (fermo()) return [{ numero, voce, pronto: true }];
  const visti = strati.filter(({ pronto }) => pronto);
  // Si è tornati al libro che si vede ancora: basta tenerlo.
  if (visti.at(-1)?.voce.libro.id === voce.libro.id) return visti;
  return [...visti, { numero, voce, pronto: false }];
}

export function Cornice({ voce, fonte }: { voce: VoceLibreria; fonte: Fonte }) {
  const [strati, setStrati] = useState<Strato[]>([{ numero: 0, voce, pronto: true }]);
  const ultimo = strati.at(-1);
  if (ultimo?.voce.libro.id !== voce.libro.id) setStrati(conNuovo(strati, voce));

  // Con tanti tocchi di fila l'attesa è una sola: comincia dal primo che non ha ancora risposta.
  const attesaDa = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (ultimo?.pronto) attesaDa.current = null;
    else attesaDa.current ??= performance.now();
  }, [ultimo]);

  const mostra = useCallback(
    (quale: number) =>
      setStrati((tutti) => tutti.map((s) => (s.numero === quale ? { ...s, pronto: true } : s))),
    [],
  );
  const togli = useCallback(
    (quale: number) => setStrati((tutti) => tutti.filter(({ numero }) => numero !== quale)),
    [],
  );
  return (
    <div className="cornice">
      {strati.map((strato, i) => (
        <UnoStrato
          key={strato.numero}
          strato={strato}
          // Chi è in cima segue i cambi del suo libro, per esempio quando lo si segna come letto.
          voce={strato === ultimo && strato.voce.libro.id === voce.libro.id ? voce : strato.voce}
          fonte={fonte}
          esce={strati.slice(i + 1).some(({ pronto }) => pronto)}
          attesaDa={attesaDa}
          mostra={mostra}
          togli={togli}
        />
      ))}
    </div>
  );
}

function UnoStrato({
  strato: { numero, pronto },
  voce: { libro, letto },
  fonte,
  esce,
  attesaDa,
  mostra,
  togli,
}: {
  strato: Strato;
  voce: VoceLibreria;
  fonte: Fonte;
  esce: boolean;
  attesaDa: { readonly current: number | null };
  mostra: (numero: number) => void;
  togli: (numero: number) => void;
}) {
  const nodo = useRef<HTMLDivElement>(null);
  const daSubito = useRef(pronto);

  useLayoutEffect(() => {
    if (pronto || !nodo.current) return;
    let attivo = true;
    const passato = performance.now() - (attesaDa.current ?? performance.now());
    void Promise.race([
      caricata(nodo.current, () => attivo),
      new Promise((basta) => setTimeout(basta, Math.max(0, ISTANTE - passato))),
    ]).then(() => attivo && mostra(numero));
    return () => {
      attivo = false;
    };
  }, [pronto, numero, attesaDa, mostra]);

  useLayoutEffect(() => {
    if (pronto && !daSubito.current) nodo.current?.animate(ENTRA, TEMPO_ENTRA);
  }, [pronto]);

  useLayoutEffect(() => {
    const suo = nodo.current;
    if (!esce || !suo) return;
    // Da com'è adesso: può essere ancora a metà dell'entrata.
    const { opacity, transform } = getComputedStyle(suo);
    for (const moto of suo.getAnimations()) moto.cancel();
    const via = () => togli(numero);
    suo.animate([{ opacity, transform }, ESCE], TEMPO_ESCE).finished.then(via, via);
  }, [esce, numero, togli]);

  return (
    <div ref={nodo} className="strato" data-attende={pronto ? undefined : ''}>
      <Copertina libro={libro} fonte={fonte} grande letto={letto} />
    </div>
  );
}

/** Quando la copertina si può disegnare: subito per un cartoncino, altrimenti con la sua foto. */
async function caricata(nodo: HTMLElement, serve: () => boolean): Promise<void> {
  while (serve()) {
    if (nodo.querySelector('.cartoncino')) return;
    const foto = nodo.querySelector('img');
    if (foto) return foto.decode().catch(() => {});
    await new Promise((avanti) => requestAnimationFrame(avanti));
  }
}
