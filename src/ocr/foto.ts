import { inJpeg } from '../archivio/miniatura';
import type { Riquadro } from '../dominio/riquadro';
import { type Grigi, percentile, sfocatura } from './pixel';
import { apriFoto, inTela, leggiGrigi, libera, type Rotazione } from './prepara';

export type Avviso = 'sfocata' | 'scura';

/** Una foto già ridotta e raddrizzata, pronta da mostrare, leggere e conservare nella bozza. */
export interface Foto {
  jpeg: Blob;
  larghezza: number;
  altezza: number;
}

/** Più dei 1600 px letti dall'OCR: serve a ritagliare e a ingrandire senza perdere le lettere. */
const LATO = 2400;
const QUALITA = 0.9;

/**
 * Soglie tarate sulle 60 foto del piano 1: tutte sotto 0,45 di sfocatura, e sopra 0,57 se sfocate
 * apposta di 2 pixel; il 98º percentile dei grigi non scende mai sotto 173.
 */
const TROPPO_SFOCATA = 0.6;
const TROPPO_SCURA = 110;

/**
 * Riduce una foto appena scelta, che può essere HEIC, girata via EXIF e di decine di megapixel.
 *
 * La prima lettura si fa comunque sull'originale: le righe curve al limite della leggibilità
 * cambiano già solo per la compressione JPEG, e le misure del piano 2 sono fatte così (con questa
 * copia, sul gruppo di sviluppo: 137 campi giusti e 3 sbagliati invece di 139 e 0).
 */
export async function normalizza(file: Blob): Promise<Foto & { avvisi: Avviso[] }> {
  const immagine = await apriFoto(file);
  const tela = inTela(immagine, LATO);
  try {
    const piccola = inTela(immagine, 1600);
    immagine.src = '';
    const grigi = leggiGrigi(piccola);
    libera(piccola);
    return { ...(await inFoto(tela)), avvisi: avvisiDi(grigi) };
  } finally {
    libera(tela);
  }
}

/** Che cosa non va in una foto, dai suoi grigi a 1600 px. */
export function avvisiDi(grigi: Grigi): Avviso[] {
  if (percentile(grigi, 0.98) < TROPPO_SCURA) return ['scura'];
  return sfocatura(grigi) > TROPPO_SFOCATA ? ['sfocata'] : [];
}

export async function giraFoto(foto: Blob, rotazione: Rotazione): Promise<Foto> {
  const immagine = await apriFoto(foto);
  const tela = inTela(immagine, LATO, rotazione);
  immagine.src = '';
  try {
    return await inFoto(tela);
  } finally {
    libera(tela);
  }
}

export async function ritagliaFoto(foto: Blob, { x, y, w, h }: Riquadro): Promise<Foto> {
  const immagine = await apriFoto(foto);
  const { naturalWidth: larghezza, naturalHeight: altezza } = immagine;
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(w * larghezza));
  tela.height = Math.max(1, Math.round(h * altezza));
  try {
    const disegno = tela.getContext('2d');
    if (!disegno) throw new Error('Il browser non permette di elaborare le immagini.');
    disegno.drawImage(immagine, -Math.round(x * larghezza), -Math.round(y * altezza));
    immagine.src = '';
    return await inFoto(tela);
  } finally {
    libera(tela);
  }
}

export async function inFoto(tela: HTMLCanvasElement): Promise<Foto> {
  const { width: larghezza, height: altezza } = tela;
  return { jpeg: await inJpeg(tela, QUALITA), larghezza, altezza };
}
