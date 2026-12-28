import { createContext, useContext, useEffect, useState } from 'react';
import type { TipoFoto } from '../../estrazione/tipi';
import type { TIPI_FOTO } from './bozza';
import type { StatoSessione } from './sessione';

export type Indirizzi = { [T in TipoFoto]?: string };

/**
 * Un indirizzo solo per ogni foto: tutti i suoi ritagli mostrano la stessa immagine, che il
 * browser tiene in memoria una volta.
 */
export const IndirizziFoto = createContext<Indirizzi>({});
export const useIndirizzo = (tipo: TipoFoto): string | undefined => useContext(IndirizziFoto)[tipo];

export function useIndirizzi(immagini: StatoSessione['immagini']): Indirizzi {
  return {
    ...indirizzo('copertina', useBlob(immagini.copertina)),
    ...indirizzo('frontespizio', useBlob(immagini.frontespizio)),
    ...indirizzo('colophon', useBlob(immagini.colophon)),
    ...indirizzo('finito', useBlob(immagini.finito)),
  };
}

const indirizzo = (tipo: (typeof TIPI_FOTO)[number], url: string | undefined): Indirizzi =>
  url ? { [tipo]: url } : {};

function useBlob(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => setUrl(blob && URL.createObjectURL(blob)), [blob]);
  // Come in Copertina.tsx: il vecchio si revoca solo quando le immagini usano già il nuovo.
  useEffect(() => (url ? () => URL.revokeObjectURL(url) : undefined), [url]);
  return url;
}
