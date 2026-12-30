import { comprimi, dimensioniMiniatura } from '../../archivio/miniatura';
import { LATO_RICERCA, type Mappa, mappaContorni, trovaBordi } from '../../dominio/bordi';
import { ALTA, improntaDi, impronteDi, LARGA } from '../../dominio/impronta';
import { correggi } from '../../dominio/luce';
import {
  type Angoli,
  FOTO_INTERA,
  type Immagine,
  misure,
  raddrizza,
} from '../../dominio/prospettiva';
import { apriFoto, contesto, inTela, libera } from '../../ocr/prepara';
import type { Ritocco } from './ritocco';

/**
 * Il doppio della copertina che si conserva: raddrizzando a questa misura e riducendo dopo, le
 * scritte restano nitide.
 */
const LATO = 1200;

/** Apre una foto già ridotta. Chi la usa deve poi chiamare `libera`. */
export async function riduci(foto: Blob, lato: number): Promise<HTMLCanvasElement> {
  const immagine = await apriFoto(foto);
  const tela = inTela(immagine, lato);
  immagine.src = '';
  return tela;
}

/** Dove sono gli angoli del libro e se ci si può fidare, o `null` se non si capisce. */
export async function cercaBordi(
  foto: Blob,
): Promise<{ angoli: Angoli; affidabile: boolean } | null> {
  const tela = await riduci(foto, LATO_RICERCA);
  try {
    return trovaBordi(pixelDi(tela));
  } finally {
    libera(tela);
  }
}

/** I contorni di una foto già aperta, per agganciarci gli angoli. */
export function contorniDi(sorgente: HTMLCanvasElement): Mappa {
  const scala = Math.min(1, LATO_RICERCA / Math.max(sorgente.width, sorgente.height));
  const tela = document.createElement('canvas');
  tela.width = Math.round(sorgente.width * scala);
  tela.height = Math.round(sorgente.height * scala);
  try {
    const disegno = contesto(tela);
    disegno.imageSmoothingQuality = 'high';
    disegno.drawImage(sorgente, 0, 0, tela.width, tela.height);
    return mappaContorni(pixelDi(tela));
  } finally {
    libera(tela);
  }
}

export const cercaAngoli = async (foto: Blob): Promise<Angoli | null> =>
  (await cercaBordi(foto))?.angoli ?? null;

export const preparaCopertina = async (foto: Blob, ritocco: Ritocco): Promise<Blob> =>
  (await ricavaCopertina(foto, ritocco)).jpeg;

/** La copertina da conservare: dritta, corretta, al massimo 600 px e senza metadati. */
export async function ricavaCopertina(
  foto: Blob,
  ritocco: Ritocco,
): Promise<{ jpeg: Blob; larghezza: number }> {
  const sorgente = await riduci(foto, 2 * LATO);
  const tela = document.createElement('canvas');
  try {
    disegnaCopertina(sorgente, tela, ritocco, LATO);
    const { width, height } = tela;
    const { larghezza } = dimensioniMiniatura(width, height);
    return { jpeg: await comprimi(tela, width, height), larghezza };
  } finally {
    libera(sorgente);
    libera(tela);
  }
}

/** Quanto basta per un'impronta: di più rallenta e non cambia nulla. */
const LATO_IMPRONTA = 480;

/** La copertina di una foto appena fatta, nelle misure delle impronte. */
export async function pixelDaFoto(foto: Blob, ritocco: Ritocco): Promise<Immagine> {
  const sorgente = await riduci(foto, 2 * LATO_IMPRONTA);
  const tela = document.createElement('canvas');
  try {
    disegnaCopertina(sorgente, tela, ritocco, LATO_IMPRONTA);
    return rimpicciolisci(tela);
  } finally {
    libera(sorgente);
    libera(tela);
  }
}

/** Le impronte di una foto appena fatta. Senza i bordi del libro si cerca dentro tutta la foto. */
export async function impronteDaFoto(foto: Blob, ritocco: Ritocco): Promise<Int8Array[]> {
  return impronteDi(await pixelDaFoto(foto, ritocco), ritocco.angoli !== null);
}

/** L'impronta di una copertina già salvata; `dritta` se è già ritagliata sui bordi del libro. */
export async function improntaSalvata(copertina: Blob, dritta: boolean): Promise<Int8Array> {
  const bordi = dritta ? null : await cercaBordi(copertina);
  const angoli = bordi?.affidabile ? bordi.angoli : null;
  // I colori sono già stati corretti quando si è salvata.
  return improntaDi(await pixelDaFoto(copertina, { angoli, coloriOriginali: dritta }));
}

/** A metà per volta: in un colpo solo Safari salterebbe dei pixel. */
function rimpicciolisci(tela: HTMLCanvasElement): Immagine {
  let attuale = tela;
  for (const volte of [4, 2, 1]) {
    const piccola = document.createElement('canvas');
    [piccola.width, piccola.height] = [LARGA * volte, ALTA * volte];
    const disegno = contesto(piccola);
    disegno.imageSmoothingQuality = 'high';
    disegno.drawImage(attuale, 0, 0, piccola.width, piccola.height);
    if (attuale !== tela) libera(attuale);
    attuale = piccola;
  }
  const immagine = pixelDi(attuale);
  libera(attuale);
  return immagine;
}

/** Disegna su `tela`, che prende le proporzioni vere del libro. */
export function disegnaCopertina(
  sorgente: HTMLCanvasElement,
  tela: HTMLCanvasElement,
  { angoli, coloriOriginali }: Ritocco,
  lato: number,
): void {
  const { width, height } = sorgente;
  const scelti = angoli ?? FOTO_INTERA;
  const dimensioni = misure(scelti, width, height, lato);
  // Se il libro è molto più grande del risultato si parte da una copia ridotta: prendendo un
  // pixel ogni tanto le righe sottili si spezzerebbero.
  const intere = misure(scelti, width, height, Number.POSITIVE_INFINITY);
  const scala = dimensioni.altezza / intere.altezza;
  let ridotta = sorgente;
  if (scala < 0.7) {
    ridotta = document.createElement('canvas');
    ridotta.width = Math.round(width * scala);
    ridotta.height = Math.round(height * scala);
    const disegno = contesto(ridotta);
    disegno.imageSmoothingQuality = 'high';
    disegno.drawImage(sorgente, 0, 0, ridotta.width, ridotta.height);
  }
  const { dati, larghezza, altezza } = raddrizza(pixelDi(ridotta), scelti, dimensioni);
  if (ridotta !== sorgente) libera(ridotta);
  tela.width = larghezza;
  tela.height = altezza;
  const pixel = coloriOriginali ? dati : correggi(dati);
  contesto(tela).putImageData(new ImageData(pixel, larghezza, altezza), 0, 0);
}

function pixelDi(tela: HTMLCanvasElement) {
  const { data, width, height } = contesto(tela).getImageData(0, 0, tela.width, tela.height);
  return { dati: data as Uint8ClampedArray<ArrayBuffer>, larghezza: width, altezza: height };
}
