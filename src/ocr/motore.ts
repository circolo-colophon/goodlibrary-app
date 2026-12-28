export interface RigaOcr {
  testo: string;
  /** Da 0 a 1. */
  confidenza: number;
  /** Da 0 a 1, relativi all'immagine letta. */
  box: { x: number; y: number; w: number; h: number };
  /** Altezza dei caratteri, relativa all'altezza dell'immagine. */
  altezza: number;
}

export interface MotoreOcr {
  nome: string;
  leggi(img: HTMLCanvasElement): Promise<RigaOcr[]>;
  /** Chiude il worker e libera la memoria. */
  chiudi(): Promise<void>;
}

/**
 * Cartella dei motori e dei modelli, serviti dal nostro sito. Il service worker li conserva per
 * sempre al primo uso: un file nuovo deve avere un nome o una cartella nuovi.
 */
export const CARTELLA_OCR = `${import.meta.env.BASE_URL}ocr/`;
