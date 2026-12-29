import { useEffect, useState } from 'react';

/** Un indirizzo per mostrare un'immagine che sta in memoria. */
export function useBlob(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => setUrl(blob && URL.createObjectURL(blob)), [blob]);
  // Come in Copertina.tsx: il vecchio si revoca solo quando le immagini usano già il nuovo.
  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url]);
  return url;
}
