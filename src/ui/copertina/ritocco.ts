import type { Angoli } from '../../dominio/prospettiva';

/** Che cosa fare della foto per ricavarne la copertina. */
export interface Ritocco {
  /** `null`: i bordi del libro non si sono trovati, si tiene la foto intera. */
  angoli: Angoli | null;
  /** Senza la correzione di luce e dominante gialla. */
  coloriOriginali: boolean;
}

export const RITOCCO_INIZIALE: Ritocco = { angoli: null, coloriOriginali: false };
