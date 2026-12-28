import { useCallback, useEffect, useState } from 'react';
import { servizio, useDati } from './dati';

/** La copertina di un libro, scaricata da GitHub la prima volta che compare a schermo. */
export function Copertina({ libroId, titolo }: { libroId: string; titolo: string }) {
  const immagine = useDati(useCallback(() => servizio.copertina(libroId), [libroId]));
  return immagine ? <Immagine blob={immagine} alt={`Copertina di ${titolo}`} /> : null;
}

export function Immagine({ blob, alt }: { blob: Blob; alt: string }) {
  const [indirizzo, setIndirizzo] = useState<string>();
  useEffect(() => {
    const nuovo = URL.createObjectURL(blob);
    setIndirizzo(nuovo);
    return () => URL.revokeObjectURL(nuovo);
  }, [blob]);
  return indirizzo ? <img className="copertina" src={indirizzo} alt={alt} /> : null;
}
