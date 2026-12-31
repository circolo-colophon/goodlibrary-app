import { CERTEZZA_SUFFICIENTE, type Confronto } from '../../dominio/confronta';
import type { Filtro, Ordine } from '../../dominio/libreria';
import type { Destinazione, Libro } from '../../dominio/schemi';

export const NOMI_FILTRI: Record<Filtro, string> = {
  tutti: 'Tutti',
  'in-lettura': 'In lettura',
  'da-leggere': 'Da leggere',
  letto: 'Letti',
  abbandonato: 'Abbandonati',
  desiderato: 'Lista dei desideri',
};

export const NOMI_ORDINI: Record<Ordine, string> = {
  aggiunta: 'Aggiunti di recente',
  lettura: 'Letti di recente',
  titolo: 'Titolo',
  autore: 'Autore',
  voto: 'Voto',
};

/** Di un libro solo, non di un gruppo. */
export const NOMI_STATI: Record<Destinazione, string> = {
  'da-leggere': 'Da leggere',
  'in-lettura': 'In lettura',
  letto: 'Letto',
  abbandonato: 'Abbandonato',
  desiderato: 'Lista dei desideri',
};

export const quantiLibri = (n: number) => (n === 1 ? '1 libro' : `${n} libri`);

export const votoInTesto = (voto: number) => `${String(voto).replace('.', ',')} su 5`;

export const autoriDi = (libro: Libro): string => libro.autori.join(', ');
export const edizioneDi = (libro: Libro): string =>
  [libro.editore, libro.annoEdizione].filter(Boolean).join(', ');
/** Tutto ciò che distingue un'edizione da un'altra. */
export const dettaglioEdizione = (libro: Libro): string =>
  [libro.editore, libro.collana, libro.annoEdizione].filter(Boolean).join(', ');

/** Se il libro di un altro è la stessa edizione del mio. */
export function edizioneAConfronto({ classe, certezza, libro }: Confronto & { libro: Libro }) {
  if (classe === 'altra-edizione') {
    return ['Un’altra edizione', dettaglioEdizione(libro)].filter(Boolean).join(': ');
  }
  return certezza < CERTEZZA_SUFFICIENTE ? 'Forse la stessa edizione' : 'La stessa edizione';
}
