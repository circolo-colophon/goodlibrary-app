import type { Immagine } from './prospettiva';

/**
 * L'impronta di una copertina: dove sono i contorni e in che direzione vanno, i colori e il chiaro e
 * scuro, in 426 numeri. Codice puro. Il prodotto di due impronte dice quanto le copertine si
 * somigliano, da circa 0 a 1. Pesi e misure sono scelti rifotografando per finta le copertine di
 * `samples/`: `npm run ocr:bench -- --doppioni`.
 */

/** Misure a cui portare la copertina prima di darla a queste funzioni. */
export const LARGA = 48;
export const ALTA = 72;

const DIREZIONI = 6;
const [RIGHE, COLONNE] = [9, 6];
const [RIGHE_COLORE, COLONNE_COLORE] = [6, 4];
const CONTORNI = RIGHE * COLONNE * DIREZIONI;
const COLORI = RIGHE_COLORE * COLONNE_COLORE * 2;
const LUNGA = CONTORNI + COLORI + RIGHE * COLONNE;
const PESI = { contorni: 0.6, colori: 0.2, luce: 0.2 };
/** Sotto questa forza il colore è rumore: una copertina grigia non somiglia a tutte le grigie. */
const COLORE_MINIMO = 0.25;
/** Per conservare ogni numero in un byte. */
const SCALA = 250;

/** Un modo di guardare la foto: quanta se ne prende, da dove e con che pendenza. */
interface Taglio {
  scala: number;
  dx: number;
  dy: number;
  gradi: number;
}

const INTERA: Taglio = { scala: 1, dx: 0, dy: 0, gradi: 0 };
/** Se i bordi del libro si sono trovati basta correggere piccoli errori. */
const POCHI: Taglio[] = [
  ...[0.94, 1, 1.06].flatMap((scala) =>
    [-2, 0, 2].map((gradi) => ({ scala, dx: 0, dy: 0, gradi })),
  ),
  ...[-0.04, 0.04].flatMap((d) => [
    { ...INTERA, dx: d },
    { ...INTERA, dy: d },
  ]),
];
/** Altrimenti intorno c'è il tavolo, e il libro va cercato. */
const MOLTI: Taglio[] = [
  ...POCHI,
  ...[0.92, 0.84, 0.76, 0.68].flatMap((scala) =>
    [-7, -3.5, 0, 3.5, 7].flatMap((gradi) =>
      [-0.3, 0, 0.3].flatMap((x) =>
        [-0.3, 0, 0.3].map((y) => ({ scala, gradi, dx: x * (1 - scala), dy: y * (1 - scala) })),
      ),
    ),
  ),
];

/** Quella da conservare per un libro. */
export const improntaDi = (copertina: Immagine): Int8Array => calcola(strati(copertina), INTERA);

/** Quelle di una foto appena fatta, vista in più modi. `ritagliata`: si sono trovati i bordi. */
export function impronteDi(copertina: Immagine, ritagliata: boolean): Int8Array[] {
  const suoi = strati(copertina);
  return (ritagliata ? POCHI : MOLTI).map((taglio) => calcola(suoi, taglio));
}

/** Con tanti modi di guardare la foto, prima se ne prova uno ogni tanti. */
const PASSO = 5;
/** Se nemmeno uno di quelli arriva qui, gli altri non possono arrivare a una somiglianza utile. */
const SPERANZA = 0.3;

/** Quanto si somigliano, scegliendo il modo migliore di sovrapporle. */
export function somiglianzaImpronte(foto: Int8Array[], libro: Int8Array): number {
  const tante = foto.length > POCHI.length;
  const primi = migliore(foto, libro, tante ? PASSO : 1);
  return tante && primi >= SPERANZA ? migliore(foto, libro, 1) : primi;
}

function migliore(foto: Int8Array[], libro: Int8Array, passo: number): number {
  let massimo = 0;
  for (let n = 0; n < foto.length; n += passo) {
    const impronta = foto[n] as Int8Array;
    let somma = 0;
    for (let i = 0; i < LUNGA; i++) somma += (impronta[i] as number) * (libro[i] as number);
    if (somma > massimo) massimo = somma;
  }
  return massimo / (SCALA * SCALA);
}

/** In testo, per conservarla. */
export const improntaInTesto = (impronta: Int8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(impronta.buffer)));

/** `null` se non è un'impronta fatta da questa versione. */
export function improntaDaTesto(testo: string): Int8Array | null {
  try {
    const byte = Uint8Array.from(atob(testo), (c) => c.charCodeAt(0));
    return byte.length === LUNGA ? new Int8Array(byte.buffer) : null;
  } catch {
    return null;
  }
}

/** Per ogni pixel la luce, in scala logaritmica, e due differenze di colore che non dipendono da essa. */
function strati({ dati, larghezza, altezza }: Immagine): Float32Array[] {
  if (larghezza !== LARGA || altezza !== ALTA) throw new Error('Misure sbagliate per l’impronta.');
  const [luce, rosso, blu] = [0, 1, 2].map(() => new Float32Array(LARGA * ALTA)) as [
    Float32Array,
    Float32Array,
    Float32Array,
  ];
  for (let i = 0, j = 0; i < luce.length; i++, j += 4) {
    const [r, g, b] = [dati[j] ?? 0, dati[j + 1] ?? 0, dati[j + 2] ?? 0];
    luce[i] = Math.log(0.299 * r + 0.587 * g + 0.114 * b + 12);
    const somma = r + g + b + 30;
    rosso[i] = (r - g) / somma;
    blu[i] = (b - (r + g) / 2) / somma;
  }
  return [luce, rosso, blu];
}

function calcola(suoi: Float32Array[], taglio: Taglio): Int8Array {
  const [luce, rosso, blu] = suoi.map((strato) => ritaglia(strato, taglio)) as [
    Float32Array,
    Float32Array,
    Float32Array,
  ];
  const contorni = new Float32Array(CONTORNI);
  for (let y = 0; y < ALTA; y++) {
    const cella = Math.floor((y * RIGHE) / ALTA) * COLONNE;
    for (let x = 0; x < LARGA; x++) {
      const i = y * LARGA + x;
      const v = luce[i] as number;
      // Sul bordo la differenza è con il solo vicino che c'è.
      const gx = x === 0 || x === LARGA - 1 ? 1 : 2;
      const gy = y === 0 || y === ALTA - 1 ? 1 : 2;
      const dx = ((luce[i + (x < LARGA - 1 ? 1 : 0)] ?? v) - (luce[i - (x ? 1 : 0)] ?? v)) / gx;
      const dy =
        ((luce[i + (y < ALTA - 1 ? LARGA : 0)] ?? v) - (luce[i - (y ? LARGA : 0)] ?? v)) / gy;
      const giro = Math.atan2(dy, dx) / Math.PI + 1;
      const direzione = Math.floor((giro % 1) * DIREZIONI) % DIREZIONI;
      const dove = (cella + Math.floor((x * COLONNE) / LARGA)) * DIREZIONI + direzione;
      contorni[dove] = (contorni[dove] as number) + Math.hypot(dx, dy);
    }
  }
  // La radice fa contare anche i contorni deboli, accanto a un titolo molto nero.
  for (let i = 0; i < CONTORNI; i++) contorni[i] = Math.sqrt(contorni[i] as number);
  const colori = new Float32Array(COLORI);
  colori.set(centra(medie(rosso, RIGHE_COLORE, COLONNE_COLORE)));
  colori.set(centra(medie(blu, RIGHE_COLORE, COLONNE_COLORE)), COLORI / 2);

  const impronta = new Int8Array(LUNGA);
  const metti = (valori: Float32Array, da: number, peso: number, minimo = 1e-6) => {
    const k = (SCALA * Math.sqrt(peso)) / Math.max(minimo, Math.hypot(...valori));
    for (const [i, v] of valori.entries()) {
      impronta[da + i] = Math.max(-127, Math.min(127, Math.round(v * k)));
    }
  };
  metti(centra(contorni), 0, PESI.contorni);
  metti(colori, CONTORNI, PESI.colori, COLORE_MINIMO);
  metti(centra(medie(luce, RIGHE, COLONNE)), CONTORNI + COLORI, PESI.luce);
  return impronta;
}

function ritaglia(strato: Float32Array, { scala, dx, dy, gradi }: Taglio): Float32Array {
  const fuori = new Float32Array(LARGA * ALTA);
  const giro = (gradi * Math.PI) / 180;
  const [c, s] = [Math.cos(giro) * scala, Math.sin(giro) * scala];
  const [cx, cy] = [LARGA * (0.5 + dx), ALTA * (0.5 + dy)];
  for (let y = 0, i = 0; y < ALTA; y++) {
    const v = y + 0.5 - ALTA / 2;
    for (let x = 0; x < LARGA; x++, i++) {
      const u = x + 0.5 - LARGA / 2;
      const X = Math.max(0, Math.min(LARGA - 1, Math.floor(c * u - s * v + cx)));
      const Y = Math.max(0, Math.min(ALTA - 1, Math.floor(s * u + c * v + cy)));
      fuori[i] = strato[Y * LARGA + X] as number;
    }
  }
  return fuori;
}

function medie(strato: Float32Array, righe: number, colonne: number): Float32Array {
  const fuori = new Float32Array(righe * colonne);
  for (let i = 0; i < strato.length; i++) {
    const riga = Math.floor((Math.floor(i / LARGA) * righe) / ALTA);
    const dove = riga * colonne + Math.floor(((i % LARGA) * colonne) / LARGA);
    fuori[dove] = (fuori[dove] as number) + (strato[i] as number);
  }
  const quanti = strato.length / fuori.length;
  return fuori.map((v) => v / quanti);
}

function centra(valori: Float32Array): Float32Array {
  const media = valori.reduce((t, v) => t + v, 0) / valori.length;
  return valori.map((v) => v - media);
}
