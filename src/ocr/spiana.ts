/**
 * Spiana la foto di una pagina che si incurva verso la rilegatura. Codice puro: gira anche in Node,
 * e nell'app dentro un worker.
 *
 * Il motore cerca righe diritte: su una pagina curva ne spezza e ne salta tante da sbagliare metà del
 * testo, mentre su una spianata sbaglia tre lettere su mille. Si misura la pendenza del testo in molte
 * piccole zone, se ne ricava un campo liscio e si segue ogni riga dal centro della pagina ai lati. I
 * numeri qui sotto sono misurati su sette pagine vere, di libri diversi: chi li cambia le rimisura.
 */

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

export interface Spianata extends Immagine {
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
interface Fascia {
  sinistra: number;
  destra: number;
}

/** La pagina riempie più o meno la foto: le misure in pixel valgono per una larga 900. */
const scala = (w: number) => w / 900;

const LARGA = { mezza: 44, alta: 48, massima: 0.66, passo: 0.03 };
const FINE = { mezza: 40, alta: 48, massima: 0.24, passo: 0.015 };
type Misura = typeof LARGA;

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
 * La pagina, senza quella accanto: tra le due c'è una fascia verticale senza scritte. Di solito è
 * quella al centro della foto; se lì non c'è nulla, è quella con più testo.
 */
function trovaPagina(ink: Float32Array, w: number, h: number): Fascia {
  const colonne = new Float32Array(w);
  const [alto, basso] = [Math.round(h * 0.08), h * 0.9 - 3];
  for (let x = 0; x < w; x++) {
    let salti = 0;
    for (let y = alto; y < basso; y++) {
      salti += Math.abs((ink[(y + 3) * w + x] as number) - (ink[y * w + x] as number));
    }
    colonne[x] = salti;
  }
  const lisce = colonne.map((_, x) => {
    const vicine = colonne.subarray(Math.max(0, x - 2), x + 3);
    return vicine.reduce((a, b) => a + b, 0) / vicine.length;
  });
  const pieno = lisce.toSorted()[Math.floor(w * 0.7)] as number;
  const larga = 9 * scala(w);
  const margine = Math.round(6 * scala(w));
  const piu = Math.round(40 * scala(w));
  /** Le fasce scritte, separate da vuoti abbastanza larghi; un vuoto sul bordo vale sempre. */
  const fasce: Fascia[] = [];
  let inizio = 0;
  let vuotoDa: number | null = null;
  for (let x = 0; x <= w; x++) {
    const vuota = x < w && (lisce[x] as number) < pieno * 0.3;
    if (vuota) {
      vuotoDa ??= x;
      continue;
    }
    if (vuotoDa !== null && (x - vuotoDa >= larga || vuotoDa === 0 || x === w)) {
      if (vuotoDa > inizio) fasce.push({ sinistra: inizio, destra: vuotoDa });
      inizio = x;
    }
    vuotoDa = null;
  }
  if (inizio < w) fasce.push({ sinistra: inizio, destra: w });
  const peso = ({ sinistra, destra }: Fascia) =>
    lisce.subarray(sinistra, destra).reduce((a, b) => a + b, 0);
  const centro = w / 2;
  const scelta =
    fasce.find(({ sinistra, destra }) => sinistra <= centro && centro < destra) ??
    fasce.sort((a, b) => peso(b) - peso(a))[0];
  if (!scelta) return { sinistra: 0, destra: w };
  // Dove finisce la fascia possono arrivare ancora le poche righe più lunghe: si prende anche un po' del
  // vuoto che segue, ma non oltre metà strada dalla pagina accanto.
  const accanto = (da: number, verso: 1 | -1) => {
    const altra =
      verso > 0
        ? Math.min(w, ...fasce.filter((f) => f.sinistra >= da).map((f) => f.sinistra))
        : Math.max(0, ...fasce.filter((f) => f.destra <= da).map((f) => f.destra));
    const vuoto = Math.abs(altra - da);
    return Math.max(margine, Math.min(altra === w || altra === 0 ? vuoto : vuoto / 2, piu));
  };
  const { sinistra, destra } = scelta;
  return {
    sinistra: Math.round(Math.max(0, sinistra - accanto(sinistra, -1))),
    destra: Math.round(Math.min(w, destra + accanto(destra, 1))),
  };
}

/**
 * In ogni zona si prova a sommare l'inchiostro lungo rette sempre più inclinate: con la pendenza
 * giusta righe e spazi si separano, e il profilo ha i salti più netti.
 */
function misura(
  ink: Float32Array,
  w: number,
  h: number,
  { sinistra, destra }: Fascia,
  { mezza, alta, massima, passo }: Misura,
): Zona[] {
  const s = scala(w);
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
  const [avantiX, avantiY] = [Math.max(1, Math.round(28 * s)), Math.max(1, Math.round(36 * s))];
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

class Campo {
  readonly #fascia: Fascia;
  readonly #h: number;
  readonly #base = new Float64Array(TERMINI);
  #coefficienti = new Float64Array(TERMINI);

  constructor(fascia: Fascia, h: number, zone: Zona[]) {
    this.#fascia = fascia;
    this.#h = h;
    if (zone.length >= POCHE_ZONE) this.#adatta(zone);
  }

  #termini(x: number, y: number): Float64Array {
    const { sinistra, destra } = this.#fascia;
    const u = (2 * (x - sinistra)) / (destra - sinistra) - 1;
    const v = (2 * y) / this.#h - 1;
    let k = 0;
    for (let i = 0, a = 1; i <= GRADO_X; i++, a *= u) {
      for (let j = 0, b = 1; j <= GRADO_Y; j++, b *= v) this.#base[k++] = a * b;
    }
    return this.#base;
  }

  pendenza(x: number, y: number): number {
    const base = this.#termini(x, limita(0, y, this.#h));
    let somma = 0;
    for (let i = 0; i < TERMINI; i++) {
      somma += (base[i] as number) * (this.#coefficienti[i] as number);
    }
    return limita(-0.9, somma, 0.9);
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

/** Per ogni punto della pagina spianata, a che altezza sta nella foto. Larga quanto la fascia. */
function segui(campo: Campo, { sinistra, destra }: Fascia, h: number): Float32Array {
  const largo = destra - sinistra;
  const centro = Math.round((sinistra + destra) / 2);
  const mappa = new Float32Array(largo * h);
  const passo = 4;
  const calcolata = (y: number) => y % 4 === 0 || y >= h - 4;
  for (let y = 0; y < h; y++) {
    if (!calcolata(y)) continue;
    mappa[y * largo + centro - sinistra] = y;
    for (const verso of [1, -1]) {
      let [q, x] = [y, centro];
      while (verso > 0 ? x < destra - 1 : x > sinistra) {
        const qui = campo.pendenza(x, q);
        const meta = campo.pendenza(x + (verso * passo) / 2, q + (verso * qui * passo) / 2);
        for (let k = 0; k < passo; k++) {
          x += verso;
          q += verso * meta;
          if (x < sinistra || x >= destra) break;
          mappa[y * largo + x - sinistra] = q;
        }
      }
    }
  }
  for (let y = 0; y < h; y++) {
    if (calcolata(y)) continue;
    const sopra = y - (y % 4);
    const sotto = sopra + 4 < h ? sopra + 4 : sopra;
    const f = (y % 4) / 4;
    for (let x = 0; x < largo; x++) {
      const [a, b] = [mappa[sopra * largo + x] as number, mappa[sotto * largo + x] as number];
      mappa[y * largo + x] = a * (1 - f) + b * f;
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

const intera = (w: number): Fascia => ({ sinistra: 0, destra: w });
const forzaTotale = (zone: Zona[]) => zone.reduce((somma, { forza }) => somma + forza, 0);

export function spiana(foto: Immagine): Spianata {
  let gradi = 0;
  let img = foto;
  let ink = inchiostro(img);
  let fascia = trovaPagina(ink, img.w, img.h);
  let zone = misura(ink, img.w, img.h, fascia, LARGA);

  // La pagina può essere coricata: si tiene il verso in cui le righe si vedono meglio, e quello giusto
  // vince di almeno tre volte. Se poi è capovolta lo dirà solo la lettura.
  const girata = quartoDiGiro(img);
  const suo = inchiostro(girata);
  const sua = trovaPagina(suo, girata.w, girata.h);
  const sue = misura(suo, girata.w, girata.h, sua, LARGA);
  if (forzaTotale(sue) > forzaTotale(zone)) {
    [gradi, img, ink, fascia, zone] = [90, girata, suo, sua, sue];
  }

  const pendenze = zone.map(({ pendenza }) => pendenza).sort((a, b) => a - b);
  const storta = (Math.atan(pendenze[pendenze.length >> 1] ?? 0) * 180) / Math.PI;
  const raddrizzata = Math.abs(storta) > TROPPO_STORTA;
  if (raddrizzata) {
    img = ruota(img, -storta);
    ink = inchiostro(img);
    fascia = trovaPagina(ink, img.w, img.h);
    zone = misura(ink, img.w, img.h, fascia, LARGA);
  }
  if (fascia.destra - fascia.sinistra < img.w * 0.15) fascia = intera(img.w);

  const { w, h } = img;
  const { sinistra, destra } = fascia;
  const largo = destra - sinistra;
  const prima = segui(new Campo(fascia, h, zone), fascia, h);
  // Sulla pagina già quasi spianata si misura, più fine, il poco che resta.
  const quasi = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < largo; x++) {
      const q = prima[y * largo + x] as number;
      const f = Math.floor(q);
      if (f < 0 || f >= h - 1) continue;
      const [a, b] = [
        ink[f * w + x + sinistra] as number,
        ink[(f + 1) * w + x + sinistra] as number,
      ];
      quasi[y * w + x + sinistra] = a + (b - a) * (q - f);
    }
  }
  const resto = segui(new Campo(fascia, h, misura(quasi, w, h, fascia, FINE)), fascia, h);
  const mappa = new Float32Array(largo * h);
  for (let i = 0; i < mappa.length; i++) {
    const q = limita(0, resto[i] as number, h - 1.001);
    const f = Math.floor(q);
    const x = i % largo;
    mappa[i] =
      (prima[f * largo + x] as number) * (1 - q + f) +
      (prima[(f + 1) * largo + x] as number) * (q - f);
  }

  const { colonne, ...esito } = disegna(img, mappa, fascia);
  const griglia = inverti(foto, img, mappa, fascia, colonne, gradi, raddrizzata ? storta : 0);
  return { ...esito, griglia, gradi: gradi - (raddrizzata ? storta : 0), zone: zone.length };
}

/**
 * Vicino alla rilegatura il foglio si allontana, e le lettere si vedono strette: si allargano tanto
 * più quanto la riga lì è ripida. `colonne` dice da quale colonna viene ognuna.
 */
function disegna(
  { dati, w, h }: Immagine,
  mappa: Float32Array,
  { sinistra, destra }: Fascia,
): Immagine & { colonne: Float32Array } {
  const largo = destra - sinistra;
  const margine = Math.round(12 * scala(w));
  const conMargini = largo + 2 * margine;
  const fattori = new Float32Array(conMargini).fill(1);
  for (let x = 8; x < largo - 8; x++) {
    let [ripida, n] = [0, 0];
    for (let y = Math.round(h * 0.12); y < h * 0.88; y += 16) {
      const [a, b] = [mappa[y * largo + x + 6] as number, mappa[y * largo + x - 6] as number];
      ripida += Math.abs(a - b) / 12;
      n++;
    }
    fattori[x + margine] = Math.sqrt(1 + ((2 * ripida) / n) ** 2);
  }
  const colonne: number[] = [];
  for (let x = 0, q = 0; x < conMargini - 1; x++) {
    const fattore = fattori[x] as number;
    q += fattore;
    while (colonne.length < q) colonne.push(x + 1 - (q - colonne.length) / fattore - margine);
  }
  const nuovo = colonne.length;
  const esito = new Uint8ClampedArray(nuovo * h * 4).fill(255);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < nuovo; x++) {
      const cx = limita(0, colonne[x] as number, largo - 1);
      const fx = Math.min(largo - 2, Math.floor(cx));
      const ax = cx - fx;
      const q =
        (mappa[y * largo + fx] as number) * (1 - ax) + (mappa[y * largo + fx + 1] as number) * ax;
      const o = (y * nuovo + x) * 4;
      const fy = Math.floor(q);
      if (fy < 0 || fy >= h - 1) {
        esito.fill(200, o, o + 3);
        continue;
      }
      const [ay, da] = [q - fy, (fy * w + fx + sinistra) * 4];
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

function inverti(
  foto: Immagine,
  { w, h }: Immagine,
  mappa: Float32Array,
  { sinistra, destra }: Fascia,
  colonneDa: Float32Array,
  quarto: number,
  storta: number,
): Griglia {
  const [colonne, righe] = [33, 49];
  const largo = destra - sinistra;
  const punti = new Float32Array(colonne * righe * 2);
  const angolo = (-storta * Math.PI) / 180;
  for (let j = 0; j < righe; j++) {
    for (let i = 0; i < colonne; i++) {
      let [x, y] = [(i / (colonne - 1)) * foto.w, (j / (righe - 1)) * foto.h];
      if (quarto) [x, y] = [foto.h - y, x];
      const [dx, dy] = [x - w / 2, y - h / 2];
      x = w / 2 + dx * Math.cos(angolo) - dy * Math.sin(angolo);
      y = h / 2 + dx * Math.sin(angolo) + dy * Math.cos(angolo);
      const colonna = Math.round(limita(0, x - sinistra, largo - 1));
      const nx = cerca(colonneDa.length, (k) => colonneDa[k] as number, colonna);
      const ny = cerca(h, (k) => mappa[k * largo + colonna] as number, y);
      punti[(j * colonne + i) * 2] = nx / (colonneDa.length - 1);
      punti[(j * colonne + i) * 2 + 1] = ny / (h - 1);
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
