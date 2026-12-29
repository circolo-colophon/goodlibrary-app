import { createContext, useContext } from 'react';
import type { TipoFoto } from '../../estrazione/tipi';
import { useBlob } from '../useBlob';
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
