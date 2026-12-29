import type { Filtro, Ordine } from '../../dominio/libreria';
import type { Libro, Stato } from '../../dominio/schemi';

export const NOMI_FILTRI: Record<Filtro, string> = {
  tutti: 'Tutti',
  'in-lettura': 'In lettura',
  'da-leggere': 'Da leggere',
  letto: 'Letti',
  abbandonato: 'Abbandonati',
  'da-completare': 'Da completare',
};

export const NOMI_ORDINI: Record<Ordine, string> = {
  aggiunta: 'Aggiunti di recente',
  lettura: 'Letti di recente',
  titolo: 'Titolo',
  autore: 'Autore',
  voto: 'Voto',
};

/** Di un libro solo, non di un gruppo. */
export const NOMI_STATI: Record<Stato, string> = {
  'da-leggere': 'Da leggere',
  'in-lettura': 'In lettura',
  letto: 'Letto',
  abbandonato: 'Abbandonato',
};

export const quantiLibri = (n: number) => (n === 1 ? '1 libro' : `${n} libri`);

export const votoInTesto = (voto: number) => `${String(voto).replace('.', ',')} su 5`;

export const autoriDi = (libro: Libro): string => libro.autori.join(', ');
export const edizioneDi = (libro: Libro): string =>
  [libro.editore, libro.annoEdizione].filter(Boolean).join(', ');
