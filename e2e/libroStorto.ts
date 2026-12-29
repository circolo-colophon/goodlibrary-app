import type { Page } from '@playwright/test';
import { senzaMetadati } from '../src/dominio/jpeg';

/**
 * Un libro inventato, storto su un tavolo scuro. La copertina è chiara: se in un angolo
 * dell'immagine salvata c'è del marrone, il tavolo non è stato tolto.
 */
export async function fotoStorta(pagina: Page, { larghezza = 900, exif = true } = {}) {
  const base64 = await pagina.evaluate((larghezza) => {
    const tela = document.createElement('canvas');
    [tela.width, tela.height] = [larghezza, (larghezza * 4) / 3];
    const disegno = tela.getContext('2d');
    if (!disegno) throw new Error('canvas');
    disegno.scale(larghezza / 900, larghezza / 900);
    disegno.fillStyle = '#6b4226';
    disegno.fillRect(0, 0, 900, 1200);
    const forma = (colore: string, punti: [number, number][]) => {
      disegno.fillStyle = colore;
      disegno.beginPath();
      for (const [x, y] of punti) disegno.lineTo(x, y);
      disegno.fill();
    };
    // Visto di sbieco: in alto è più lontano.
    forma('#e8e2d0', [
      [230, 180],
      [690, 180],
      [750, 1020],
      [170, 1020],
    ]);
    forma('#2457a6', [
      [215, 400],
      [705, 400],
      [715, 540],
      [205, 540],
    ]);
    return tela.toDataURL('image/jpeg', 0.92).split(',')[1] ?? '';
  }, larghezza);
  // WebKit aggiunge metadati suoi.
  const jpeg = Buffer.from(senzaMetadati(new Uint8Array(Buffer.from(base64, 'base64'))));
  if (!exif) return jpeg;
  const metadati = Buffer.from('Exif\0\0MM\0*\0\0\0\b\0\0\0\0\0\0SEGRETO', 'latin1');
  const testata = Buffer.from([0xff, 0xe1, 0, metadati.length + 2]);
  return Buffer.concat([jpeg.subarray(0, 2), testata, metadati, jpeg.subarray(2)]);
}

/** Misure, colori dei quattro angoli ed eventuali metadati di un JPEG. */
export async function guarda(pagina: Page, jpeg: Uint8Array) {
  const visto = await pagina.evaluate(async (base64) => {
    const byte = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([byte], { type: 'image/jpeg' }));
    const tela = document.createElement('canvas');
    [tela.width, tela.height] = [bitmap.width, bitmap.height];
    const disegno = tela.getContext('2d');
    disegno?.drawImage(bitmap, 0, 0);
    const colore = (x: number, y: number) => [
      ...(disegno?.getImageData(x * tela.width, y * tela.height, 1, 1).data ?? []),
    ];
    return {
      larghezza: bitmap.width,
      altezza: bitmap.height,
      angoli: [colore(0.02, 0.02), colore(0.98, 0.02), colore(0.98, 0.98), colore(0.02, 0.98)],
    };
  }, Buffer.from(jpeg).toString('base64'));
  const testo = Buffer.from(jpeg).toString('latin1');
  return {
    ...visto,
    peso: jpeg.length,
    exif: testo.includes('Exif') || testo.includes('SEGRETO'),
    /** Nei quattro angoli c'è la carta, non il tavolo. */
    dritta: visto.angoli.every(([r = 0, , b = 0]) => Math.min(r, b) > 170),
  };
}

/** I byte di una copertina come stanno nell'archivio di questo dispositivo. */
export async function copertinaLocale(pagina: Page, id: string): Promise<Uint8Array | null> {
  const base64 = await pagina.evaluate(async (id) => {
    const attendi = <T>(richiesta: IDBRequest<T>) =>
      new Promise<T>((f) => {
        richiesta.onsuccess = () => f(richiesta.result);
      });
    const db = await attendi(indexedDB.open('goodlibrary'));
    const voce = await attendi(db.transaction('copertine').objectStore('copertine').get(id));
    db.close();
    const byte: Uint8Array | null = voce && !voce.cancellato ? voce.dati : null;
    return byte && btoa(Array.from(byte, (b) => String.fromCharCode(b)).join(''));
  }, id);
  return base64 ? new Uint8Array(Buffer.from(base64, 'base64')) : null;
}
