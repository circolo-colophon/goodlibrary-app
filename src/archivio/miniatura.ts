import { senzaMetadati } from '../dominio/jpeg';

export const LATO_MASSIMO = 600;
export const PESO_OBIETTIVO = 100_000;
const QUALITA = [0.82, 0.72, 0.62, 0.52, 0.42];

/** Riduce al lato massimo conservando le proporzioni. Non ingrandisce mai. */
export function dimensioniMiniatura(
  larghezza: number,
  altezza: number,
): { larghezza: number; altezza: number } {
  const scala = Math.min(1, LATO_MASSIMO / Math.max(larghezza, altezza));
  return {
    larghezza: Math.max(1, Math.round(larghezza * scala)),
    altezza: Math.max(1, Math.round(altezza * scala)),
  };
}

/**
 * Ricava da una foto la copertina da conservare: JPEG piccolo, già raddrizzato e senza metadati.
 * I 100 kB sono un obiettivo: un'immagine molto dettagliata può superarli di poco.
 */
export async function creaMiniatura(foto: Blob): Promise<Blob> {
  const indirizzo = URL.createObjectURL(foto);
  try {
    const immagine = new Image();
    immagine.src = indirizzo;
    await immagine.decode().catch(() => {
      throw new Error('Questa immagine non si può aprire.');
    });
    return await comprimi(immagine, immagine.naturalWidth, immagine.naturalHeight);
  } finally {
    URL.revokeObjectURL(indirizzo);
  }
}

/** Come `creaMiniatura`, da un'immagine già aperta o da un canvas. */
export async function comprimi(
  sorgente: HTMLImageElement | HTMLCanvasElement,
  larga: number,
  alta: number,
): Promise<Blob> {
  const { larghezza, altezza } = dimensioniMiniatura(larga, alta);
  const tela = document.createElement('canvas');
  tela.width = larghezza;
  tela.height = altezza;
  const disegno = tela.getContext('2d');
  if (!disegno) throw new Error('Il browser non permette di elaborare le immagini.');
  // Il JPEG non ha trasparenza: senza sfondo un PNG trasparente diventerebbe nero.
  disegno.fillStyle = '#fff';
  disegno.fillRect(0, 0, larghezza, altezza);
  disegno.imageSmoothingQuality = 'high';
  disegno.drawImage(sorgente, 0, 0, larghezza, altezza);

  let migliore: Blob | null = null;
  for (const qualita of QUALITA) {
    const jpeg = await inJpeg(tela, qualita);
    migliore = new Blob([senzaMetadati(new Uint8Array(await jpeg.arrayBuffer()))], {
      type: 'image/jpeg',
    });
    if (migliore.size <= PESO_OBIETTIVO) break;
  }
  tela.width = 0; // iOS libera la memoria del canvas solo così
  if (!migliore) throw new Error('Miniatura non riuscita.');
  return migliore;
}

export function inJpeg(tela: HTMLCanvasElement, qualita: number): Promise<Blob> {
  return new Promise((risolvi, rifiuta) => {
    tela.toBlob(
      (blob) => (blob ? risolvi(blob) : rifiuta(new Error('Miniatura non riuscita.'))),
      'image/jpeg',
      qualita,
    );
  });
}
