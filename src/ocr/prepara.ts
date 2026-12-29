import { contrastoLocale, inGrigi, pendenza } from './pixel';

export type Rotazione = 0 | 90 | 180 | 270;

export interface Preparazione {
  /** Lato lungo massimo in pixel. */
  lato: number;
  grigi?: boolean;
  contrasto?: boolean;
  raddrizza?: boolean;
  /** Gradi in senso orario, da applicare dopo l'orientamento EXIF. */
  rotazione?: Rotazione;
}

/** Apre la foto già orientata secondo l'EXIF. Su Safari funziona anche con gli HEIC. */
export async function apriFoto(foto: Blob): Promise<HTMLImageElement> {
  const indirizzo = URL.createObjectURL(foto);
  try {
    const immagine = new Image();
    immagine.src = indirizzo;
    await immagine.decode();
    return immagine;
  } catch {
    throw new Error('Questa immagine non si può aprire.');
  } finally {
    URL.revokeObjectURL(indirizzo);
  }
}

/** Porta un'immagine su un canvas, ridotta e girata. */
export const inTela = (foto: HTMLImageElement, lato: number, rotazione: Rotazione = 0) =>
  disegna(foto, foto.naturalWidth, foto.naturalHeight, lato, rotazione);

/** Riduce, ruota e, se richiesto, corregge l'immagine da dare all'OCR. */
export function prepara(foto: HTMLImageElement, opzioni: Preparazione): HTMLCanvasElement {
  const { rotazione = 0 } = opzioni;
  let tela = disegna(foto, foto.naturalWidth, foto.naturalHeight, opzioni.lato, rotazione);
  if (opzioni.raddrizza) {
    const piccola = disegna(tela, tela.width, tela.height, 800, 0);
    const gradi = pendenza(leggiGrigi(piccola));
    libera(piccola);
    if (gradi !== 0) {
      const storta = tela;
      tela = disegna(storta, storta.width, storta.height, opzioni.lato, -gradi);
      libera(storta);
    }
  }
  if (opzioni.grigi || opzioni.contrasto) {
    const grigi = leggiGrigi(tela);
    scriviGrigi(tela, opzioni.contrasto ? contrastoLocale(grigi) : grigi);
  }
  return tela;
}

/** iOS restituisce la memoria di un canvas solo quando le sue dimensioni vanno a zero. */
export function libera(tela: HTMLCanvasElement): void {
  tela.width = 0;
  tela.height = 0;
}

export function contesto(tela: HTMLCanvasElement): CanvasRenderingContext2D {
  const disegno = tela.getContext('2d', { willReadFrequently: true });
  if (!disegno) throw new Error('Il browser non permette di elaborare le immagini.');
  return disegno;
}

function disegna(
  sorgente: CanvasImageSource,
  larghezza: number,
  altezza: number,
  lato: number,
  gradi: number,
): HTMLCanvasElement {
  const scala = Math.min(1, lato / Math.max(larghezza, altezza));
  const [w, h] = [Math.round(larghezza * scala), Math.round(altezza * scala)];
  const girata = gradi === 90 || gradi === 270;
  const tela = document.createElement('canvas');
  tela.width = girata ? h : w;
  tela.height = girata ? w : h;
  const disegno = contesto(tela);
  disegno.fillStyle = '#fff';
  disegno.fillRect(0, 0, tela.width, tela.height);
  disegno.imageSmoothingQuality = 'high';
  disegno.translate(tela.width / 2, tela.height / 2);
  disegno.rotate((gradi * Math.PI) / 180);
  disegno.drawImage(sorgente, -w / 2, -h / 2, w, h);
  return tela;
}

export function leggiGrigi(tela: HTMLCanvasElement) {
  const { data, width, height } = contesto(tela).getImageData(0, 0, tela.width, tela.height);
  return inGrigi(data, width, height);
}

function scriviGrigi(tela: HTMLCanvasElement, { dati }: { dati: Uint8ClampedArray }): void {
  const disegno = contesto(tela);
  const immagine = disegno.createImageData(tela.width, tela.height);
  for (let i = 0, j = 0; i < dati.length; i++, j += 4) {
    const v = dati[i] ?? 0;
    immagine.data[j] = v;
    immagine.data[j + 1] = v;
    immagine.data[j + 2] = v;
    immagine.data[j + 3] = 255;
  }
  disegno.putImageData(immagine, 0, 0);
}
