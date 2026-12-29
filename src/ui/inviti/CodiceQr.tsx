import { encode } from 'uqr';

/** Un codice QR disegnato qui: ciò che contiene non lascia il dispositivo. */
export function CodiceQr({ testo, descrizione }: { testo: string; descrizione: string }) {
  const { data, size } = encode(testo, { ecc: 'L', border: 4 });
  const tratti = data
    .flatMap((riga, y) => riga.map((scuro, x) => (scuro ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return (
    <svg
      className="qr"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={descrizione}
    >
      <path d={tratti} />
    </svg>
  );
}
