/** Prefisso dei segmenti APP2 che contengono il profilo colore. */
const ICC = 'ICC_PROFILE\0';

// L'app fa copertine di 1200 px al massimo, di poche centinaia di kB. Chi ha la chiave del circolo può
// però metterne di qualunque peso, e una da miliardi di pixel blocca il telefono che la disegna.
export const PESO_MASSIMO_COPERTINA = 2_000_000;
const LATO_MASSIMO_COPERTINA = 4000;

/** Da usare per ogni copertina che arriva da fuori. Lancia un errore se è troppo grande. */
export function copertinaRicevuta(jpeg: Uint8Array): Uint8Array<ArrayBuffer> {
  if (jpeg.length > PESO_MASSIMO_COPERTINA) throw new Error('Copertina troppo pesante.');
  return ripulisci(jpeg, LATO_MASSIMO_COPERTINA);
}

/**
 * Toglie da un JPEG tutti i metadati (EXIF con la posizione GPS, XMP, IPTC, commenti, anteprime
 * incorporate) e ciò che segue la fine dell'immagine. Restano i dati per disegnarla e il profilo
 * colore. I pixel non cambiano.
 *
 * Serve anche dopo il canvas: alcuni browser scrivono un proprio blocco EXIF nel file prodotto.
 */
export function senzaMetadati(jpeg: Uint8Array): Uint8Array<ArrayBuffer> {
  return ripulisci(jpeg, Number.POSITIVE_INFINITY);
}

function ripulisci(jpeg: Uint8Array, latoMassimo: number): Uint8Array<ArrayBuffer> {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('Il file non è un JPEG.');
  const tenuti: Uint8Array[] = [jpeg.subarray(0, 2)];
  let i = 2;
  while (i < jpeg.length) {
    if (jpeg[i] !== 0xff) throw new Error('JPEG danneggiato.');
    const marcatore = jpeg[i + 1];
    if (marcatore === 0xff) {
      i++; // byte di riempimento
      continue;
    }
    if (marcatore === 0xd9) {
      tenuti.push(jpeg.subarray(i, i + 2));
      return unisci(tenuti);
    }
    const lunghezza = ((jpeg[i + 2] ?? 0) << 8) | (jpeg[i + 3] ?? 0);
    let fine = i + 2 + lunghezza;
    if (marcatore === undefined || lunghezza < 2 || fine > jpeg.length) break;
    if (diceLeMisure(marcatore)) {
      const [alto, largo] = [i + 5, i + 7].map((j) => ((jpeg[j] ?? 0) << 8) | (jpeg[j + 1] ?? 0));
      if (Math.max(alto ?? 0, largo ?? 0) > latoMassimo)
        throw new Error('Copertina troppo grande.');
    }
    // Dopo l'inizio di una scansione vengono i dati compressi, fino al prossimo vero marcatore.
    if (marcatore === 0xda) fine = fineScansione(jpeg, fine);
    if (daTenere(jpeg, i, marcatore)) tenuti.push(jpeg.subarray(i, fine));
    i = fine;
  }
  throw new Error('JPEG incompleto.');
}

/** Da SOF0 a SOF15, tranne le tre tabelle che stanno in mezzo. */
const diceLeMisure = (marcatore: number) =>
  marcatore >= 0xc0 && marcatore <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcatore);

function daTenere(jpeg: Uint8Array, inizio: number, marcatore: number): boolean {
  if (marcatore === 0xfe) return false; // commento
  if (marcatore < 0xe0 || marcatore > 0xef) return true; // non è un segmento APPn
  if (marcatore === 0xe0)
    return String.fromCharCode(...jpeg.subarray(inizio + 4, inizio + 8)) === 'JFIF';
  if (marcatore === 0xee) return true; // Adobe: dice come interpretare i colori
  const firma = String.fromCharCode(...jpeg.subarray(inizio + 4, inizio + 4 + ICC.length));
  return marcatore === 0xe2 && firma === ICC;
}

function fineScansione(jpeg: Uint8Array, da: number): number {
  for (let i = da; i + 1 < jpeg.length; i++) {
    const dopo = jpeg[i + 1] ?? 0;
    // FF00 è un byte di dati, FFD0-FFD7 sono punti di ripresa interni alla scansione.
    if (jpeg[i] === 0xff && dopo !== 0 && dopo !== 0xff && (dopo < 0xd0 || dopo > 0xd7)) return i;
  }
  return jpeg.length;
}

function unisci(parti: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const tutto = new Uint8Array(parti.reduce((somma, parte) => somma + parte.length, 0));
  let i = 0;
  for (const parte of parti) {
    tutto.set(parte, i);
    i += parte.length;
  }
  return tutto;
}
