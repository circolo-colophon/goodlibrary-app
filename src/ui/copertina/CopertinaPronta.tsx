import { useEffect, useRef } from 'react';
import { libera } from '../../ocr/prepara';
import { disegnaCopertina, riduci } from './elabora';
import type { Ritocco } from './ritocco';
import './copertina.css';

/** La copertina come sarà salvata, ricavata dalla foto a ogni cambiamento. */
export function CopertinaPronta({
  foto,
  ritocco,
  altezza,
  alt,
}: {
  foto: Blob;
  ritocco: Ritocco;
  /** Altezza massima, in rem. */
  altezza: number;
  alt: string;
}) {
  const tela = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let attivo = true;
    // Il doppio dei punti a schermo: sui telefoni ogni punto sono due o tre pixel.
    const lato = altezza * 32;
    riduci(foto, 2 * lato).then(
      (sorgente) => {
        if (attivo && tela.current) disegnaCopertina(sorgente, tela.current, ritocco, lato);
        libera(sorgente);
      },
      () => {}, // una foto che non si apre è già segnalata quando si sceglie
    );
    return () => {
      attivo = false;
    };
  }, [foto, ritocco, altezza]);
  return (
    <canvas
      ref={tela}
      className="copertina-pronta"
      width={0}
      height={0}
      role="img"
      aria-label={alt}
      style={{ maxHeight: `${altezza}rem` }}
    />
  );
}
