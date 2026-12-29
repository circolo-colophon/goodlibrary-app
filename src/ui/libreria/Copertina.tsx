import { type CSSProperties, useEffect, useState } from 'react';
import { cartoncinoDi, corpoCartoncino } from '../../dominio/forme';
import type { Libro } from '../../dominio/schemi';
import { type Fonte, useColori, useCopertina } from './colori';

/**
 * La copertina di un libro: la foto se c'è, altrimenti un cartoncino colorato con titolo e autore.
 * È solo un disegno: titolo e autore vanno sempre scritti anche accanto.
 */
export function Copertina({
  libro,
  fonte,
  grande = false,
}: {
  libro: Libro;
  fonte: Fonte;
  /** In evidenza il titolo del cartoncino è più grande, e non c'è il segnalibro a cui far posto. */
  grande?: boolean;
}) {
  const immagine = useCopertina(libro, fonte);
  const colori = useColori(libro, fonte);
  if (immagine === null) return <Cartoncino libro={libro} grande={grande} />;
  // Mentre si carica c'è già il suo colore.
  return (
    <div
      className="faccia"
      aria-hidden="true"
      style={colori ? ({ '--copertina': colori.fondo } as CSSProperties) : undefined}
    >
      {immagine && <Foto blob={immagine} />}
    </div>
  );
}

function Foto({ blob }: { blob: Blob }) {
  const [indirizzo, setIndirizzo] = useState<string>();
  useEffect(() => setIndirizzo(URL.createObjectURL(blob)), [blob]);
  // Come in ui/Copertina.tsx: si revoca solo quando l'immagine è già passata al nuovo indirizzo.
  useEffect(() => (indirizzo ? () => URL.revokeObjectURL(indirizzo) : undefined), [indirizzo]);
  return indirizzo ? <img src={indirizzo} alt="" decoding="async" draggable={false} /> : null;
}

function Cartoncino({ libro, grande }: { libro: Libro; grande: boolean }) {
  const corpo = grande
    ? corpoCartoncino(libro.titolo, 14.5, 82)
    : corpoCartoncino(libro.titolo, 11.2, 70);
  return (
    <div
      className="faccia cartoncino"
      aria-hidden="true"
      data-cartoncino={cartoncinoDi(libro.id)}
      data-grande={grande || undefined}
      style={{ '--corpo': `${corpo.toFixed(2)}cqw` } as CSSProperties}
    >
      <span className="cartoncino-titolo">{libro.titolo}</span>
      <span className="cartoncino-autore">{libro.autori.join(', ')}</span>
    </div>
  );
}

export function Segnalibro({ scuro, scende }: { scuro: boolean; scende: boolean }) {
  return (
    <svg
      className="segnalibro"
      viewBox="0 0 20 34"
      aria-hidden="true"
      data-scuro={scuro || undefined}
      data-scende={scende || undefined}
    >
      <path className="nastro" d="M0 0h20v34l-10-8-10 8z" />
      <path className="spunta" d="M5 11l4 4 7-8" />
    </svg>
  );
}
