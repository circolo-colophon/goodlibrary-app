/**
 * Spiana la foto di una pagina che si incurva verso la rilegatura. Codice puro: gira anche in Node,
 * e nell'app dentro un worker.
 *
 * Il motore cerca righe diritte: su una pagina curva ne spezza e ne salta tante da sbagliare metà del
 * testo, mentre su una spianata sbaglia tre lettere su mille. Si misura la pendenza del testo in molte
 * piccole zone, se ne ricava un campo liscio e si segue ogni riga dal centro della pagina ai lati. I
 * numeri qui sotto sono misurati su sette pagine vere, di libri diversi: chi li cambia le rimisura.
 */

import type { Contorno } from '../estrazione/citazione';
import { type Confini, type Dentro, type PuntoTesto, trovaConfini } from './confini';

export interface Immagine {
  /** RGBA, un byte per canale. */
  dati: Uint8ClampedArray<ArrayBuffer>;
  w: number;
  h: number;
}

/**
 * Per una griglia di punti della foto, dove sono finiti nella pagina spianata: `x` e `y` da 0 a 1,
 * riga per riga. Serve a chi ha toccato la foto prima che la pagina fosse pronta.
 */
export interface Griglia {
  colonne: number;
  righe: number;
  punti: Float32Array<ArrayBuffer>;
}

interface Punto {
  x: number;
  y: number;
}

/**
 * I lati della pagina nell'immagine spianata: per altezze a distanza uguale, dalla cima al fondo, a che
 * punto della larghezza sta il bordo. Tutto da 0 a 1.
 */
export interface Bordi {
  sinistra: number[];
  destra: number[];
}

/** Ciò che ha deciso chi usa l'app, in punti della foto da 0 a 1. */
export interface Scelta {
  /** Ha toccato qui: la pagina è questa. */
  punto?: Punto | undefined;
  /** Ha messo a mano i due lati, dall'alto in basso. */
  lati?: { sinistra: Punto[]; destra: Punto[] } | undefined;
}

/** Che parte dell'immagine spianata è la pagina. */
export interface Taglio {
  bordi: Bordi;
  /** Da dove a dove, nella larghezza, sta il ritaglio che si legge. */
  tratto: { da: number; a: number };
  /** Da che parte si vede dell'altro testo. */
  accanto: Confini['accanto'];
  /** Le altezze, da 0 a 1, in cui il bordo può essere sbagliato. */
  dubbie: number[];
  /** Non si sa se le pagine sono due, o dove finisca questa. */
  incerti: boolean;
}

/** L'immagine intera, con tutte e due le pagine: quella accanto si guarda, ma non si legge. */
export interface Spianata extends Immagine, Taglio {
  /** Solo la pagina, da dare al motore. */
  pagina: Immagine;
  griglia: Griglia;
  /** Di quanti gradi si è girata la foto, in tutto. */
  gradi: number;
  /** In quante zone si è riconosciuto del testo. */
  zone: number;
}

/** Pendenza del testo in un punto; `forza` dice quanto è netta. */
interface Zona {
  x: number;
  y: number;
  pendenza: number;
  forza: number;
}
/** Dove comincia e dove finisce la pagina, per ogni riga di pixel. */
type Lati = Pick<Confini, 'sinistra' | 'destra'>;

/** La pagina riempie più o meno la foto: le misure in pixel valgono per una larga 900. */
const scala = (w: number) => w / 900;

const LARGA = { mezza: 44, alta: 48, massima: 0.66, passo: 0.03, ogni: 1 };
const FINE = { mezza: 40, alta: 48, massima: 0.24, passo: 0.015, ogni: 1 };
/** Basta per sapere dov'è il testo e in che verso, e costa un quarto. */
const RADA = { ...LARGA, ogni: 2 };
type Misura = typeof LARGA;
/** Quanto distano due zone vicine. */
const [PASSO_X, PASSO_Y] = [28, 36];

/** Oltre questi gradi la pagina va prima raddrizzata tutta: il campo da solo non ci arriva. */
const TROPPO_STORTA = 4;
/** Con meno zone di così non c'è una pagina di testo. */
export const POCHE_ZONE = 12;

const limita = (minimo: number, valore: number, massimo: number) =>
  Math.min(massimo, Math.max(minimo, valore));

/** Quanto ogni pixel è più scuro della media del suo intorno: così un'ombra non conta come testo. */
function inchiostro({ dati, w, h }: Immagine): Float32Array {
  const grigi = new Float32Array(w * h);
  for (let i = 0, j = 0; i < grigi.length; i++, j += 4) {
    grigi[i] =
      0.299 * (dati[j] as number) +
      0.587 * (dati[j + 1] as number) +
      0.114 * (dati[j + 2] as number);
  }
  const raggio = Math.max(4, Math.round(11 * scala(w)));
  const riga = w + 1;
  const somme = new Float64Array(riga * (h + 1));
  for (let y = 0; y < h; y++) {
    let somma = 0;
    for (let x = 0; x < w; x++) {
      somma += grigi[y * w + x] as number;
      somme[(y + 1) * riga + x + 1] = (somme[y * riga + x + 1] as number) + somma;
    }
  }
  const esito = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const [a, b] = [Math.max(0, y - raggio), Math.min(h, y + raggio + 1)];
    for (let x = 0; x < w; x++) {
      const c = Math.max(0, x - raggio);
      const d = Math.min(w, x + raggio + 1);
      const somma =
        (somme[b * riga + d] as number) -
        (somme[a * riga + d] as number) -
        (somme[b * riga + c] as number) +
        (somme[a * riga + c] as number);
      const media = somma / ((b - a) * (d - c));
      const scuro = (media - (grigi[y * w + x] as number)) / Math.max(40, media);
      esito[y * w + x] = scuro > 0.1 ? Math.min(0.5, scuro) : 0;
    }
  }
  return esito;
}

/**
 * In ogni zona si prova a sommare l'inchiostro lungo rette sempre più inclinate: con la pendenza
 * giusta righe e spazi si separano, e il profilo ha i salti più netti.
 */
function misura(
  ink: Float32Array,
  w: number,
  h: number,
  { mezza, alta, massima, passo, ogni }: Misura,
  [sinistra, destra]: [number, number] = [0, w],
  s = scala(w),
): Zona[] {
  const [tw, th] = [Math.round(mezza * s), Math.round(alta * s)];
  const zone: Zona[] = [];
  const quanti = tw * (2 * th + 1);
  const [px, py, pv] = [
    new Float32Array(2 * quanti),
    new Float32Array(2 * quanti),
    new Float32Array(2 * quanti),
  ];
  const lungo = 2 * th + Math.ceil(2 * tw * massima) + 4;
  const profilo = new Float32Array(lungo);
  const [avantiX, avantiY] = [PASSO_X, PASSO_Y].map((p) =>
    Math.max(1, Math.round(p * s) * ogni),
  ) as [number, number];
  for (let cy = th; cy < h - th / 2; cy += avantiY) {
    for (let cx = sinistra + tw * 0.6; cx < destra - tw * 0.4; cx += avantiX) {
      let n = 0;
      const [x0, x1] = [
        Math.max(sinistra, Math.round(cx - tw)),
        Math.min(destra, Math.round(cx + tw)),
      ];
      const [y0, y1] = [Math.max(0, cy - th), Math.min(h, cy + th)];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x += 2) {
          const v = ink[y * w + x] as number;
          if (!v) continue;
          px[n] = x - cx;
          py[n] = y - cy;
          pv[n++] = v;
        }
      }
      if (n < tw * th * 0.06) continue;
      let [migliore, scelta, somma, prove] = [-1, 0, 0, 0];
      for (let pendenza = -massima; pendenza <= massima + 1e-6; pendenza += passo) {
        profilo.fill(0);
        for (let i = 0; i < n; i++) {
          const q = (py[i] as number) - (px[i] as number) * pendenza + lungo / 2;
          const f = Math.floor(q);
          if (f < 0 || f >= lungo - 1) continue;
          const v = pv[i] as number;
          profilo[f] = (profilo[f] as number) + v * (1 - q + f);
          profilo[f + 1] = (profilo[f + 1] as number) + v * (q - f);
        }
        let nettezza = 0;
        for (let i = 2; i < lungo; i++) {
          nettezza += ((profilo[i] as number) - (profilo[i - 2] as number)) ** 2;
        }
        somma += nettezza;
        prove++;
        if (nettezza > migliore) [migliore, scelta] = [nettezza, pendenza];
      }
      const forza = migliore / (somma / prove) - 1;
      // Una pendenza al limite di quelle provate vuol dire che quella vera è fuori.
      if (Math.abs(scelta) < massima - passo / 2 && forza > 0.12) {
        zone.push({ x: cx, y: cy, pendenza: scelta, forza: Math.min(1.5, forza) });
      }
    }
  }
  return zone;
}

// Il campo delle pendenze: un polinomio, di quinto grado da sinistra a destra e di terzo dall'alto in
// basso. Una pagina si piega come un foglio, quindi basta poco, e le zone sbagliate non pesano.
const [GRADO_X, GRADO_Y] = [5, 3];
const TERMINI = (GRADO_X + 1) * (GRADO_Y + 1);
/**
 * Accanto alla rilegatura però si piega di colpo. Le poche zone ripide sembrano sbagliate al polinomio,
 * ma sono d'accordo tra loro: dove succede si aggiunge la mediana di ciò che manca lì intorno.
 */
const INTORNO = { x: 34, y: 60 };
const FIDUCIA = 0.8;

class Campo {
  readonly #lati: Lati;
  readonly #w: number;
  readonly #h: number;
  /** Ciò che manca al polinomio, ai nodi di una griglia. */
  #manca: { valori: Float32Array; colonne: number; px: number; py: number } | null = null;
  readonly #base = new Float64Array(TERMINI);
  #coefficienti = new Float64Array(TERMINI);

  constructor(lati: Lati, w: number, h: number, zone: Zona[]) {
    this.#lati = lati;
    this.#w = w;
    this.#h = h;
    if (zone.length < POCHE_ZONE) return;
    this.#adatta(zone);
    this.#ritocca(zone);
  }

  #termini(x: number, y: number): Float64Array {
    // Da un lato all'altro, anche se sono obliqui: così la piega sta sempre allo stesso posto.
    const riga = limita(0, Math.round(y), this.#h - 1);
    const [da, a] = [this.#lati.sinistra[riga] as number, this.#lati.destra[riga] as number];
    const u = limita(-1, (2 * (x - da)) / (a - da) - 1, 1);
    const v = (2 * y) / this.#h - 1;
    let k = 0;
    for (let i = 0, a = 1; i <= GRADO_X; i++, a *= u) {
      for (let j = 0, b = 1; j <= GRADO_Y; j++, b *= v) this.#base[k++] = a * b;
    }
    return this.#base;
  }

  pendenza(x: number, y: number): number {
    const qui = limita(0, y, this.#h - 1);
    const generale = this.#polinomio(x, qui);
    if (!this.#manca) return limita(-0.9, generale, 0.9);
    const { valori, colonne, px, py } = this.#manca;
    const riga = Math.round(qui);
    // Oltre il bordo continua come sul bordo: di là non si è misurato nulla.
    const dentro = limita(
      this.#lati.sinistra[riga] as number,
      x,
      this.#lati.destra[riga] as number,
    );
    const [gx, gy] = [dentro / px, qui / py];
    const [i, j] = [Math.floor(gx), Math.floor(gy)];
    const [fx, fy] = [gx - i, gy - j];
    const v = (di: number, dj: number) => valori[(j + dj) * colonne + i + di] as number;
    const manca =
      (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy;
    return limita(-0.9, generale + manca, 0.9);
  }

  #polinomio(x: number, y: number): number {
    const base = this.#termini(x, y);
    let somma = 0;
    for (let i = 0; i < TERMINI; i++) {
      somma += (base[i] as number) * (this.#coefficienti[i] as number);
    }
    return somma;
  }

  #ritocca(zone: Zona[]): void {
    const s = scala(this.#w);
    const [px, py] = [14 * s, 36 * s];
    const [colonne, righe] = [Math.ceil(this.#w / px) + 2, Math.ceil(this.#h / py) + 2];
    const valori = new Float32Array(colonne * righe);
    const resti = zone.map((zona) => ({
      ...zona,
      resto: zona.pendenza - this.#polinomio(zona.x, zona.y),
    }));
    for (let j = 0; j < righe; j++) {
      const fila = resti.filter(({ y }) => Math.abs(y - j * py) < 2 * INTORNO.y * s);
      for (let i = 0; i < colonne; i++) {
        const vicine: { resto: number; peso: number }[] = [];
        let totale = 0;
        for (const { x, y, forza, resto } of fila) {
          const [dx, dy] = [(x - i * px) / (INTORNO.x * s), (y - j * py) / (INTORNO.y * s)];
          if (Math.abs(dx) > 2) continue;
          const peso = forza * Math.exp(-dx * dx - dy * dy);
          vicine.push({ resto, peso });
          totale += peso;
        }
        if (!vicine.length) continue;
        vicine.sort((a, b) => a.resto - b.resto);
        // La metà centrale, non il solo valore di mezzo: le pendenze provate vanno a gradini.
        let [prima, somma, pesi] = [0, 0, 0];
        for (const { resto, peso } of vicine) {
          const dopo = prima + peso;
          const conta = Math.min(dopo, totale * 0.75) - Math.max(prima, totale * 0.25);
          if (conta > 0) [somma, pesi] = [somma + resto * conta, pesi + conta];
          prima = dopo;
        }
        // Dove le zone sono poche ci si fida meno.
        valori[j * colonne + i] = ((somma / pesi) * totale) / (totale + FIDUCIA);
      }
    }
    this.#manca = { valori, colonne, px, py };
  }

  /** Minimi quadrati ripetuti: ogni volta chi è lontano dagli altri conta meno. */
  #adatta(zone: Zona[]): void {
    const basi = zone.map(({ x, y }) => this.#termini(x, y).slice());
    for (let giro = 0; giro < 12; giro++) {
      const A = Array.from({ length: TERMINI }, () => new Float64Array(TERMINI + 1));
      const largo = giro === 0 ? 0.25 : giro < 4 ? 0.12 : 0.06;
      for (const [k, zona] of zone.entries()) {
        const base = basi[k] as Float64Array;
        let previsto = 0;
        for (let i = 0; i < TERMINI; i++) {
          previsto += (base[i] as number) * (this.#coefficienti[i] as number);
        }
        const peso = zona.forza / (1 + ((zona.pendenza - previsto) / largo) ** 2);
        for (const [i, riga] of A.entries()) {
          const b = peso * (base[i] as number);
          for (let j = 0; j < TERMINI; j++) {
            riga[j] = (riga[j] as number) + b * (base[j] as number);
          }
          riga[TERMINI] = (riga[TERMINI] as number) + b * zona.pendenza;
        }
      }
      // I gradi alti costano: dove non c'è testo il campo deve restare liscio.
      for (const [i, riga] of A.entries()) {
        const costo = 1 + Math.floor(i / (GRADO_Y + 1)) * 0.5 + (i % (GRADO_Y + 1)) * 1.5;
        riga[i] = (riga[i] as number) + 0.02 * costo;
      }
      this.#coefficienti = risolvi(A);
    }
  }
}

/** Eliminazione di Gauss-Jordan; l'ultima colonna è il termine noto. */
function risolvi(A: Float64Array[]): Float64Array<ArrayBuffer> {
  const n = A.length;
  for (let i = 0; i < n; i++) {
    let massimo = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(A[r]?.[i] as number) > Math.abs(A[massimo]?.[i] as number)) massimo = r;
    }
    const perno = A[massimo] as Float64Array;
    A[massimo] = A[i] as Float64Array;
    A[i] = perno;
    for (const riga of A) {
      if (riga === perno) continue;
      const f = (riga[i] as number) / (perno[i] as number);
      for (let k = i; k <= n; k++) riga[k] = (riga[k] as number) - f * (perno[k] as number);
    }
  }
  return Float64Array.from({ length: n }, (_, i) => (A[i]?.[n] as number) / (A[i]?.[i] as number));
}

/** Per ogni punto dell'immagine spianata, a che altezza sta nella foto. */
function segui(campo: Campo, w: number, h: number, centro: number): Float32Array {
  const mappa = new Float32Array(w * h);
  const passo = 4;
  const calcolata = (y: number) => y % 4 === 0 || y >= h - 4;
  for (let y = 0; y < h; y++) {
    if (!calcolata(y)) continue;
    mappa[y * w + centro] = y;
    for (const verso of [1, -1]) {
      let [q, x] = [y, centro];
      while (verso > 0 ? x < w - 1 : x > 0) {
        const qui = campo.pendenza(x, q);
        const meta = campo.pendenza(x + (verso * passo) / 2, q + (verso * qui * passo) / 2);
        for (let k = 0; k < passo; k++) {
          x += verso;
          q += verso * meta;
          if (x < 0 || x >= w) break;
          mappa[y * w + x] = q;
        }
      }
    }
  }
  for (let y = 0; y < h; y++) {
    if (calcolata(y)) continue;
    const sopra = y - (y % 4);
    const sotto = sopra + 4 < h ? sopra + 4 : sopra;
    const f = (y % 4) / 4;
    for (let x = 0; x < w; x++) {
      const [a, b] = [mappa[sopra * w + x] as number, mappa[sotto * w + x] as number];
      mappa[y * w + x] = a * (1 - f) + b * f;
    }
  }
  return mappa;
}

/** Gira l'immagine attorno al centro, in senso orario; fuori dalla foto mette un grigio. */
function ruota({ dati, w, h }: Immagine, gradi: number): Immagine {
  const [seno, coseno] = [Math.sin, Math.cos].map((f) => f((gradi * Math.PI) / 180)) as [
    number,
    number,
  ];
  const esito = new Uint8ClampedArray(dati.length).fill(200);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [dx, dy] = [x - w / 2, y - h / 2];
      const px = w / 2 + dx * coseno + dy * seno;
      const py = h / 2 - dx * seno + dy * coseno;
      const [fx, fy] = [Math.floor(px), Math.floor(py)];
      if (fx < 0 || fy < 0 || fx >= w - 1 || fy >= h - 1) continue;
      const [ax, ay] = [px - fx, py - fy];
      const da = (fy * w + fx) * 4;
      for (let i = 0; i < 3; i++) {
        const sopra = (dati[da + i] as number) * (1 - ax) + (dati[da + 4 + i] as number) * ax;
        const sotto =
          (dati[da + w * 4 + i] as number) * (1 - ax) + (dati[da + w * 4 + 4 + i] as number) * ax;
        esito[(y * w + x) * 4 + i] = sopra * (1 - ay) + sotto * ay;
      }
    }
  }
  for (let i = 3; i < esito.length; i += 4) esito[i] = 255;
  return { dati: esito, w, h };
}

/** Un quarto di giro in senso orario, senza perdere pixel. */
export function quartoDiGiro({ dati, w, h }: Immagine): Immagine {
  const da = new Uint32Array(dati.buffer, dati.byteOffset, w * h);
  const esito = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) esito[x * h + h - 1 - y] = da[y * w + x] as number;
  }
  return { dati: new Uint8ClampedArray(esito.buffer), w: h, h: w };
}

/**
 * Quante zone rade vicine sono d'accordo su come vanno le righe, e in che parte: nel verso sbagliato
 * ognuna dice la sua. La sola forza sceglieva il verso sbagliato in una foto larga su due.
 */
function accordo(zone: Zona[], s: number): number {
  const [px, py] = [PASSO_X * RADA.ogni * s, PASSO_Y * RADA.ogni * s];
  const forti = zone.filter(({ forza }) => forza > 0.4);
  const posto = ({ x, y }: Zona): [number, number] => [Math.round(x / px), Math.round(y / py)];
  const per = new Map(forti.map((zona) => [posto(zona).join(), zona]));
  let [concordi, coppie] = [0, 0];
  for (const zona of forti) {
    const [i, j] = posto(zona);
    for (const altra of [per.get(`${i + 1},${j}`), per.get(`${i},${j + 1}`)]) {
      if (!altra) continue;
      coppie++;
      if (Math.abs(altra.pendenza - zona.pendenza) < 0.05) concordi++;
    }
  }
  return coppie ? concordi ** 2 / coppie : 0;
}

/** Le zone rade in cui le righe vanno come in quelle vicine: pizzi, dita e tappeti restano fuori. */
function conTesto(zone: Zona[], w: number): PuntoTesto[] {
  const [px, py] = [PASSO_X, PASSO_Y].map((p) => p * RADA.ogni * scala(w)) as [number, number];
  const chiave = (x: number, y: number) => `${x},${y}`;
  const posto = ({ x, y }: Zona): [number, number] => [Math.round(x / px), Math.round(y / py)];
  const forti = zone.filter(({ forza }) => forza > 0.4);
  const per = new Map(forti.map((zona) => [chiave(...posto(zona)), zona]));
  return forti.filter((zona) => {
    const [i, j] = posto(zona);
    let simili = 0;
    for (const di of [-1, 0, 1]) {
      for (const dj of [-1, 0, 1]) {
        const altra = di || dj ? per.get(chiave(i + di, j + dj)) : undefined;
        if (altra && Math.abs(altra.pendenza - zona.pendenza) < 0.09) simili++;
      }
    }
    return simili >= 3;
  });
}

/** I lati messi a mano, per ogni riga di pixel. */
function daPunti(punti: Punto[], h: number): Float32Array<ArrayBuffer> {
  const ordinati = punti.toSorted((a, b) => a.y - b.y);
  let i = 0;
  return Float32Array.from({ length: h }, (_, y) => {
    while (i < ordinati.length - 2 && (ordinati[i + 1] as Punto).y < y) i++;
    const [p, q] = [ordinati[i] as Punto, (ordinati[i + 1] ?? ordinati[i]) as Punto];
    return p.x + (q.x - p.x) * limita(0, (y - p.y) / (q.y - p.y || 1), 1);
  });
}

export function spiana(foto: Immagine, { punto, lati }: Scelta = {}): Spianata {
  let gradi = 0;
  let img = foto;
  let ink = inchiostro(img);
  // Le lettere sono le stesse nei due versi: si confrontano con la stessa misura.
  const s = scala(Math.min(img.w, img.h));
  let zone = misura(ink, img.w, img.h, RADA, undefined, s);

  // La pagina può essere coricata: si tiene il verso in cui le righe si vedono meglio, e quello giusto
  // vince di almeno tre volte. Se poi è capovolta lo dirà solo la lettura.
  const girata = quartoDiGiro(img);
  const suo = inchiostro(girata);
  const sue = misura(suo, girata.w, girata.h, RADA, undefined, s);
  if (accordo(sue, s) > accordo(zone, s)) [gradi, img, ink, zone] = [90, girata, suo, sue];

  if (img.w > img.h) zone = misura(ink, img.w, img.h, RADA);
  let testo = conTesto(zone, img.w);
  const pendenze = zone.map(({ pendenza }) => pendenza).sort((a, b) => a - b);
  let storta = (Math.atan(pendenze[pendenze.length >> 1] ?? 0) * 180) / Math.PI;
  if (Math.abs(storta) > TROPPO_STORTA) {
    img = ruota(img, -storta);
    ink = inchiostro(img);
    testo = conTesto(misura(ink, img.w, img.h, RADA), img.w);
  } else storta = 0;

  const { w, h } = img;
  const inFoto = daFoto(foto, img, gradi, storta);
  const tutta = {
    sinistra: new Float32Array(h),
    destra: new Float32Array(h).fill(w),
    accanto: { sinistra: false, destra: false },
    dubbie: [],
    incerti: false,
  };
  const confini: Confini = lati
    ? {
        ...tutta,
        sinistra: daPunti(lati.sinistra.map(inFoto), h),
        destra: daPunti(lati.destra.map(inFoto), h),
      }
    : (trovaConfini(ink, w, h, testo, {
        scelto: punto && inFoto(punto),
        dentro: dentroDi(foto, img, gradi, storta),
      }) ?? tutta);

  // Da qui in poi l'altra pagina non esiste: le sue righe curverebbero anche queste.
  const estremi: [number, number] = [w, 0];
  for (let y = 0; y < h; y++) {
    const [da, a] = [confini.sinistra[y] as number, confini.destra[y] as number];
    ink.fill(0, y * w, y * w + Math.ceil(da));
    ink.fill(0, y * w + Math.floor(a), (y + 1) * w);
    estremi[0] = Math.min(estremi[0], Math.floor(da));
    estremi[1] = Math.max(estremi[1], Math.ceil(a));
  }
  zone = misura(ink, w, h, LARGA, estremi);
  const centro = Math.round((estremi[0] + estremi[1]) / 2);
  const prima = segui(new Campo(confini, w, h, zone), w, h, centro);
  // Sulla pagina già quasi spianata si misura, più fine, il poco che resta.
  const quasi = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = estremi[0]; x < estremi[1]; x++) {
      const q = prima[y * w + x] as number;
      const f = Math.floor(q);
      if (f < 0 || f >= h - 1) continue;
      const [a, b] = [ink[f * w + x] as number, ink[(f + 1) * w + x] as number];
      quasi[y * w + x] = a + (b - a) * (q - f);
    }
  }
  const quasiLati = spianaLati(prima, confini, w, h, centro);
  const fini = misura(quasi, w, h, FINE, estremi);
  const resto = segui(new Campo(quasiLati, w, h, fini), w, h, centro);
  const mappa = new Float32Array(w * h);
  for (let i = 0; i < mappa.length; i++) {
    const q = limita(0, resto[i] as number, h - 1.001);
    const f = Math.floor(q);
    const x = i % w;
    mappa[i] =
      (prima[f * w + x] as number) * (1 - q + f) + (prima[(f + 1) * w + x] as number) * (q - f);
  }

  const piani = spianaLati(mappa, confini, w, h, centro);
  const { colonne, ...esito } = disegna(img, mappa, piani);
  const nuovaX = (x: number) =>
    cerca(colonne.length, (k) => colonne[k] as number, x) / (colonne.length - 1);
  const nuovaY = (x: number, y: number) =>
    cerca(h, (k) => mappa[k * w + limita(0, Math.round(x), w - 1)] as number, y) / (h - 1);
  const campiona = (lato: Float32Array) =>
    Array.from({ length: PUNTI_BORDO }, (_, i) =>
      nuovaX(lato[Math.round((i / (PUNTI_BORDO - 1)) * (h - 1))] as number),
    );
  const bordi = { sinistra: campiona(piani.sinistra), destra: campiona(piani.destra) };
  // Una riga curva sta a un'altezza per lato: si segnano tutte e due.
  const dubbie = confini.dubbie.flatMap((y) => {
    const riga = Math.round(y);
    return [confini.sinistra, confini.destra].map((lato) => nuovaY(lato[riga] as number, y));
  });
  return {
    ...esito,
    bordi,
    accanto: confini.accanto,
    dubbie,
    incerti: confini.incerti,
    ...soloPagina(esito, bordi),
    griglia: griglia((p) => {
      const { x, y } = inFoto(p);
      const colonna = limita(0, Math.round(x), w - 1);
      return { x: nuovaX(colonna), y: nuovaY(colonna, y) };
    }),
    gradi: gradi - storta,
    zone: zone.length,
  };
}

/** Quanti punti descrivono un lato della pagina. */
const PUNTI_BORDO = 25;

/** Il giro inverso, solo per sapere se un pixel dell'immagine raddrizzata viene dalla foto. */
function dentroDi(foto: Immagine, { w, h }: Immagine, quarto: number, storta: number): Dentro {
  const [lw, lh] = quarto ? [foto.h, foto.w] : [foto.w, foto.h];
  const angolo = (storta * Math.PI) / 180;
  const [seno, coseno] = [Math.sin(angolo), Math.cos(angolo)];
  return (x, y) => {
    const [dx, dy] = [x - w / 2, y - h / 2];
    const [u, v] = [lw / 2 + dx * coseno - dy * seno, lh / 2 + dx * seno + dy * coseno];
    return u >= 0 && v >= 0 && u < lw && v < lh;
  };
}

/** Da un punto della foto, da 0 a 1, ai pixel dell'immagine messa in piedi e raddrizzata. */
function daFoto(foto: Immagine, { w, h }: Immagine, quarto: number, storta: number) {
  const angolo = (-storta * Math.PI) / 180;
  const [seno, coseno] = [Math.sin(angolo), Math.cos(angolo)];
  return (punto: Punto): Punto => {
    let [x, y] = [punto.x * foto.w, punto.y * foto.h];
    if (quarto) [x, y] = [foto.h - y, x];
    const [dx, dy] = [x - w / 2, y - h / 2];
    return { x: w / 2 + dx * coseno - dy * seno, y: h / 2 + dx * seno + dy * coseno };
  };
}

/** Dove finiscono i lati quando ogni colonna è stata spostata in alto o in basso. */
function spianaLati(mappa: Float32Array, lati: Lati, w: number, h: number, centro: number): Lati {
  const segui = (lato: Float32Array, verso: 1 | -1) =>
    Float32Array.from({ length: h }, (_, y) => {
      let x = centro;
      while (x > 0 && x < w - 1) {
        const q = limita(0, Math.round(mappa[y * w + x] as number), h - 1);
        if (((lato[q] as number) - x) * verso <= 0) break;
        x += verso;
      }
      return x;
    });
  return { sinistra: segui(lati.sinistra, -1), destra: segui(lati.destra, 1) };
}

/**
 * Vicino alla rilegatura il foglio si allontana, e le lettere si vedono strette: si allargano tanto
 * più quanto la riga lì è ripida. `colonne` dice da quale colonna viene ognuna.
 */
function disegna(
  { dati, w, h }: Immagine,
  mappa: Float32Array,
  { sinistra, destra }: Lati,
): Immagine & { colonne: Float32Array } {
  const fattori = new Float32Array(w).fill(1);
  for (let x = 8; x < w - 8; x++) {
    let [ripida, n] = [0, 0];
    for (let y = Math.round(h * 0.12); y < h * 0.88; y += 16) {
      if (x < (sinistra[y] as number) || x > (destra[y] as number)) continue;
      const [a, b] = [mappa[y * w + x + 6] as number, mappa[y * w + x - 6] as number];
      ripida += Math.abs(a - b) / 12;
      n++;
    }
    if (n) fattori[x] = Math.sqrt(1 + ((2 * ripida) / n) ** 2);
  }
  const colonne: number[] = [];
  for (let x = 0, q = 0; x < w - 1; x++) {
    const fattore = fattori[x] as number;
    q += fattore;
    while (colonne.length < q) colonne.push(x + 1 - (q - colonne.length) / fattore);
  }
  const nuovo = colonne.length;
  const esito = new Uint8ClampedArray(nuovo * h * 4).fill(255);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < nuovo; x++) {
      const cx = limita(0, colonne[x] as number, w - 1);
      const fx = Math.min(w - 2, Math.floor(cx));
      const ax = cx - fx;
      const q = (mappa[y * w + fx] as number) * (1 - ax) + (mappa[y * w + fx + 1] as number) * ax;
      const o = (y * nuovo + x) * 4;
      const fy = Math.floor(q);
      if (fy < 0 || fy >= h - 1) {
        esito.fill(200, o, o + 3);
        continue;
      }
      const [ay, da] = [q - fy, (fy * w + fx) * 4];
      for (let i = 0; i < 3; i++) {
        const sopra = (dati[da + i] as number) * (1 - ax) + (dati[da + 4 + i] as number) * ax;
        const sotto =
          (dati[da + w * 4 + i] as number) * (1 - ax) + (dati[da + w * 4 + 4 + i] as number) * ax;
        esito[o + i] = sopra * (1 - ay) + sotto * ay;
      }
    }
  }
  return { dati: esito, w: nuovo, h, colonne: Float32Array.from(colonne) };
}

/** A un'altezza da 0 a 1, dove sta un lato della pagina. */
export function latoA(lato: number[], y: number): number {
  const q = limita(0, y, 1) * (lato.length - 1);
  const i = Math.min(lato.length - 2, Math.floor(q));
  return (lato[i] as number) * (1 - q + i) + (lato[i + 1] as number) * (q - i);
}

/** Il motore porta i lati a un multiplo di 32: se lo sono già, non stira le lettere. */
const MULTIPLO = 32;

/** Ritaglia la pagina. Oltre i lati si ripete l'ultimo pixel: un taglio netto parrebbe una scritta. */
function soloPagina(
  { dati, w, h }: Immagine,
  { sinistra, destra }: Bordi,
): Pick<Spianata, 'pagina' | 'tratto'> {
  const margine = Math.round(12 * scala(w));
  const [da0, a0] = [Math.min(...sinistra) * (w - 1), Math.max(...destra) * (w - 1)];
  const largo = Math.ceil((a0 - da0 + 2 * margine) / MULTIPLO) * MULTIPLO;
  const primo = Math.round((da0 + a0 - largo) / 2);
  const da = new Uint32Array(dati.buffer, dati.byteOffset, w * h);
  const esito = new Uint32Array(largo * h);
  for (let y = 0; y < h; y++) {
    const [a, b] = [sinistra, destra].map((lato) =>
      limita(0, Math.round(latoA(lato, y / (h - 1)) * (w - 1)), w - 1),
    ) as [number, number];
    for (let x = 0; x < largo; x++) {
      esito[y * largo + x] = da[y * w + limita(a, primo + x, Math.max(a, b))] as number;
    }
  }
  return {
    pagina: { dati: new Uint8ClampedArray(esito.buffer), w: largo, h },
    tratto: { da: primo / w, a: (primo + largo) / w },
  };
}

/** Il primo indice in cui una sequenza crescente raggiunge `valore`. */
function cerca(quanti: number, leggi: (i: number) => number, valore: number): number {
  let [basso, alto] = [0, quanti - 1];
  while (basso < alto) {
    const meta = (basso + alto) >> 1;
    if (leggi(meta) < valore) basso = meta + 1;
    else alto = meta;
  }
  return basso;
}

function griglia(porta: (punto: Punto) => Punto): Griglia {
  const [colonne, righe] = [33, 49];
  const punti = new Float32Array(colonne * righe * 2);
  for (let j = 0; j < righe; j++) {
    for (let i = 0; i < colonne; i++) {
      const { x, y } = porta({ x: i / (colonne - 1), y: j / (righe - 1) });
      punti.set([x, y], (j * colonne + i) * 2);
    }
  }
  return { colonne, righe, punti };
}

/** Dove è finito nella pagina spianata un punto della foto. Misure da 0 a 1. */
export function nellaPagina(
  { colonne, righe, punti }: Griglia,
  { x, y }: { x: number; y: number },
): { x: number; y: number } {
  const [gx, gy] = [limita(0, x, 1) * (colonne - 1), limita(0, y, 1) * (righe - 1)];
  const [i, j] = [Math.min(colonne - 2, Math.floor(gx)), Math.min(righe - 2, Math.floor(gy))];
  const [ax, ay] = [gx - i, gy - j];
  const leggi = (k: 0 | 1) => {
    const v = (di: number, dj: number) => punti[((j + dj) * colonne + i + di) * 2 + k] as number;
    return (
      (v(0, 0) * (1 - ax) + v(1, 0) * ax) * (1 - ay) + (v(0, 1) * (1 - ax) + v(1, 1) * ax) * ay
    );
  };
  return { x: leggi(0), y: leggi(1) };
}

/** Il giro inverso: da quale punto della foto viene un punto della pagina spianata. */
export function nellaFoto(griglia: Griglia, meta: Punto): Punto {
  const { colonne, righe, punti } = griglia;
  // Si parte dal nodo più vicino: la foto può essere anche coricata.
  let [vicino, distanza] = [0, Number.POSITIVE_INFINITY];
  for (let k = 0; k < colonne * righe; k++) {
    const d =
      ((punti[2 * k] as number) - meta.x) ** 2 + ((punti[2 * k + 1] as number) - meta.y) ** 2;
    if (d < distanza) [vicino, distanza] = [k, d];
  }
  let qui = {
    x: (vicino % colonne) / (colonne - 1),
    y: Math.floor(vicino / colonne) / (righe - 1),
  };
  const passo = 0.01;
  for (let giro = 0; giro < 12; giro++) {
    const [x0, y0] = [Math.min(qui.x, 1 - passo), Math.min(qui.y, 1 - passo)];
    const p = nellaPagina(griglia, qui);
    const base = nellaPagina(griglia, { x: x0, y: y0 });
    const px = nellaPagina(griglia, { x: x0 + passo, y: y0 });
    const py = nellaPagina(griglia, { x: x0, y: y0 + passo });
    const [a, b] = [(px.x - base.x) / passo, (py.x - base.x) / passo];
    const [c, d] = [(px.y - base.y) / passo, (py.y - base.y) / passo];
    const determinante = a * d - b * c;
    if (Math.abs(determinante) < 1e-6) break;
    const [ex, ey] = [meta.x - p.x, meta.y - p.y];
    qui = {
      x: limita(0, qui.x + (d * ex - b * ey) / determinante, 1),
      y: limita(0, qui.y + (a * ey - c * ex) / determinante, 1),
    };
  }
  return qui;
}

/** Lo stesso taglio, se la pagina era capovolta. */
export function capovolto({ bordi, tratto, accanto, dubbie, incerti }: Taglio): Taglio {
  const gira = (lato: number[]) => lato.map((x) => 1 - x).reverse();
  return {
    bordi: { sinistra: gira(bordi.destra), destra: gira(bordi.sinistra) },
    tratto: { da: 1 - tratto.a, a: 1 - tratto.da },
    accanto: { sinistra: accanto.destra, destra: accanto.sinistra },
    dubbie: dubbie.map((y) => 1 - y),
    incerti,
  };
}

/** Il taglio visto da chi legge il ritaglio: le sue righe hanno misure relative a quello. */
export function contornoDi({ bordi, tratto, dubbie, incerti }: Taglio): Contorno {
  const nelRitaglio = (x: number) => (x - tratto.da) / (tratto.a - tratto.da);
  return {
    lati: (y) => [nelRitaglio(latoA(bordi.sinistra, y)), nelRitaglio(latoA(bordi.destra, y))],
    dubbie,
    incerti,
  };
}
