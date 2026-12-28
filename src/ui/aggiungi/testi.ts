import type { TipoFoto } from '../../estrazione/tipi';

export const PAGINE: Record<TipoFoto, { nome: string; della: string; dove: string }> = {
  copertina: {
    nome: 'Copertina',
    della: 'della copertina',
    dove: 'Diventa l’immagine del libro.',
  },
  frontespizio: {
    nome: 'Frontespizio',
    della: 'del frontespizio',
    dove: 'La pagina interna con titolo, autore ed editore.',
  },
  colophon: {
    nome: 'Colophon',
    della: 'del colophon',
    dove: 'Di solito sul retro del frontespizio: ©, edizioni, ISBN.',
  },
  finito: {
    nome: 'Finito di stampare',
    della: 'della pagina «Finito di stampare»',
    dove: 'Facoltativa. Se c’è, è tra le ultime pagine.',
  },
};
