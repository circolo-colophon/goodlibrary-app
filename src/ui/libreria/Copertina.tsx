import { type CSSProperties, type ReactNode, useState } from 'react';
import { cartoncinoDi, corpoCartoncino } from '../../dominio/forme';
import type { Libro } from '../../dominio/schemi';
import { useAspetto } from '../aspetto';
import { useBlob } from '../useBlob';
import { type Fonte, useColori, useCopertina } from './colori';

/**
 * La copertina di un libro: la foto se c'è, altrimenti un cartoncino colorato con titolo e autore.
 * È solo un disegno: titolo e autore vanno sempre scritti anche accanto.
 */
export function Copertina({
  libro,
  fonte,
  grande = false,
  letto = false,
}: {
  libro: Libro;
  fonte: Fonte;
  /** In evidenza il titolo del cartoncino è più grande, e non c'è il segnalibro a cui far posto. */
  grande?: boolean;
  /** In Scaffale mette il segnalibro anche sulla copertina grande. Va detto anche a parole, accanto. */
  letto?: boolean;
}) {
  const conSegno = useAspetto() === 'scaffale' && letto;
  const segno = conSegno && <Segnalibro scuro={false} scende={false} />;
  const immagine = useCopertina(libro, fonte);
  const colori = useColori(libro, fonte);
  if (immagine === null) {
    return (
      <Cartoncino libro={libro} grande={grande && !conSegno}>
        {segno}
      </Cartoncino>
    );
  }
  // Mentre si carica c'è già il suo colore.
  return (
    <div
      className="faccia"
      aria-hidden="true"
      style={colori ? ({ '--copertina': colori.fondo } as CSSProperties) : undefined}
    >
      {immagine && <Foto blob={immagine} />}
      {segno}
    </div>
  );
}

/** Quanto si può tagliare, in proporzione, prima che si noti: meglio di un filo di margine. */
const TAGLIO_INVISIBILE = 0.04;

function Foto({ blob }: { blob: Blob }) {
  const indirizzo = useBlob(blob);
  const [piena, setPiena] = useState(true);
  if (!indirizzo) return null;
  return (
    <img
      src={indirizzo}
      alt=""
      decoding="async"
      draggable={false}
      data-piena={piena || undefined}
      onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
        setPiena(Math.abs((1.5 * naturalWidth) / naturalHeight - 1) < TAGLIO_INVISIBILE)
      }
    />
  );
}

function Cartoncino({
  libro,
  grande,
  children,
}: {
  libro: Libro;
  grande: boolean;
  children: ReactNode;
}) {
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
      {children}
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
