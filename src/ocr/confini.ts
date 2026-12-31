/**
 * Dove finisce la pagina fotografata, quando nella foto si vede anche quella accanto. Codice puro.
 *
 * Tra due pagine c'è un corridoio senza testo, che nella foto può essere obliquo o curvo: un taglio
 * diritto lascerebbe dentro dei pezzi dell'altra. Si cercano i percorsi dall'alto in basso che
 * incontrano meno testo: dove attraversano una pagina costano molto, e tra due pagine quasi nulla.
 * I numeri sono misurati su diciassette pagine vere: chi li cambia le rimisura.
 */

/** Un punto in cui si sono viste righe parallele a quelle vicine, quindi testo. */
export interface PuntoTesto {
  x: number;
  y: number;
}

export interface Confini {
  /** Per ogni riga di pixel della foto, dove comincia e dove finisce la pagina. */
  sinistra: Float32Array<ArrayBuffer>;
  destra: Float32Array<ArrayBuffer>;
  /** Oltre quel lato c'è dell'altro testo. */
  accanto: { sinistra: boolean; destra: boolean };
  /** Le altezze, in pixel, in cui il bordo passa sopra del testo: lì può essere sbagliato. */
  dubbie: number[];
  /** Potrebbe esserci un'altra pagina, o il bordo potrebbe essere tutto da un'altra parte. */
  incerti: boolean;
}

/**
 * Celle di 4 x 12 pixel, in una foto larga 900: bastano per un corridoio, e un percorso può inclinarsi
 * di 18 gradi.
 */
const celle = (w: number): [number, number] =>
  [4, 12].map((lato) => Math.max(2, Math.round((lato * w) / 900))) as [number, number];
/** Quanto cambia una cella, dall'alto in basso, se c'è del testo. Una piega verticale non cambia. */
const SCRITTA = 0.035;
/**
 * Quanto costa passare a 0, 1, 2... celle dal testo; più lontano, nulla. Tra due parole c'è posto per
 * una o due celle, tra due pagine almeno per cinque.
 */
const VICINO = [1, 0.35, 0.12, 0.04, 0.01];
/** Oltre il testo, se accanto non c'è niente, si tengono ancora queste celle. */
const MARGINE = 10;

/** Su che parte dell'altezza deve esserci qualcosa, di là dal bordo, perché sia un'altra pagina. */
const RIGHE_ACCANTO = 0.25;

/**
 * Costi per riga di testo. Su 255 varianti delle foto di prova una piega vera costa meno di 0,16
 * diciannove volte su venti, e un percorso in mezzo a una pagina più di 0,3 tre volte su quattro.
 */
const PIEGA = 0.18;
const FORSE = 0.27;
/** Sotto questo il corridoio è quasi tutto libero. */
const SICURA = 0.12;
/** Quanto si alza il costo tra un corridoio e l'altro, se in mezzo c'è del testo. */
const RILIEVO = 0.1;
/** Con meno righe di testo di così un corridoio può essere un caso. */
const POCHE_RIGHE = 40;

interface Mappa {
  /** Larghezza e altezza di una cella, in pixel. */
  larga: number;
  alta: number;
  /** Per ogni cella, quante ne mancano al testo più vicino sulla stessa riga. */
  distanza: Uint8Array;
  scritta: Uint8Array;
  colonne: number;
  righe: number;
}

function mappa(ink: Float32Array, w: number, h: number): Mappa {
  const [larga, alta] = celle(w);
  const [colonne, righe] = [Math.floor(w / larga), Math.floor(h / alta)];
  const salti = new Float32Array(colonne * righe);
  for (let y = 0; y < Math.min(righe * alta, h - 3); y++) {
    const riga = Math.floor(y / alta) * colonne;
    for (let x = 0; x < colonne * larga; x++) {
      const salto = Math.abs((ink[(y + 3) * w + x] as number) - (ink[y * w + x] as number));
      const k = riga + Math.floor(x / larga);
      salti[k] = (salti[k] as number) + salto;
    }
  }
  const piena = (x: number, y: number) =>
    x >= 0 && x < colonne && (salti[y * colonne + x] as number) > SCRITTA * larga * alta;
  const scritta = new Uint8Array(colonne * righe);
  for (let y = 0, k = 0; y < righe; y++) {
    for (let x = 0; x < colonne; x++, k++) {
      // Una cella sola è un granello di polvere.
      if (piena(x, y) && [-2, -1, 1, 2].some((d) => piena(x + d, y))) scritta[k] = 1;
    }
  }
  const distanza = new Uint8Array(colonne * righe).fill(255);
  for (let y = 0; y < righe; y++) {
    // Tra una riga di testo e l'altra c'è del vuoto, che non è un corridoio.
    for (let r = Math.max(0, y - 1); r <= Math.min(righe - 1, y + 1); r++) {
      for (const verso of [1, -1]) {
        let da = 255;
        for (let i = 0; i < colonne; i++) {
          const x = verso > 0 ? i : colonne - 1 - i;
          da = scritta[r * colonne + x] ? 0 : Math.min(255, da + 1);
          const k = y * colonne + x;
          if (da < (distanza[k] as number)) distanza[k] = da;
        }
      }
    }
  }
  return { larga, alta, distanza, scritta, colonne, righe };
}

/** Di quante celle si sposta un percorso in un passo, che è alto due celle: al massimo 18 gradi. */
const PENDENZE = [-2, -1, 0, 1, 2];
/**
 * Quanto costa cambiare direzione. Una piega è liscia; un percorso che passa tra le parole deve
 * scartare a ogni riga.
 */
const CURVA = 0.3;

/** I percorsi meno cari dall'alto in basso, uno per ogni colonna a metà altezza. */
function percorsi(
  { distanza, colonne, larga, alta }: Mappa,
  da: number,
  a: number,
  dentro: Dentro = () => true,
) {
  const n = a - da;
  const costi = new Float32Array(colonne * n);
  for (let r = 0; r < n; r++) {
    const riga = costi.subarray(r * colonne, (r + 1) * colonne);
    for (let x = 0; x < colonne; x++) {
      // Fuori dalla foto non si passa: di lì si aggirerebbero i pezzi dell'altra pagina.
      riga[x] = dentro((x + 0.5) * larga, (da + r + 0.5) * alta)
        ? (VICINO[distanza[(da + r) * colonne + x] as number] ?? 0)
        : 1;
    }
    // Il bordo di un tavolo o di un libro attraversa tutta la foto: non dice da che parte passare.
    const minimo = riga.reduce((m, v) => Math.min(m, v), 1);
    if (minimo > 0) for (let x = 0; x < colonne; x++) riga[x] = (riga[x] as number) - minimo;
  }
  const passi = (n - 1) >> 1;
  const meta = passi >> 1;
  const quante = PENDENZE.length;
  /** Per ogni punto e pendenza dell'ultimo passo, il costo dal capo (`verso` 1) o dal fondo (-1). */
  const tabella = (verso: 1 | -1) => {
    const t = new Float32Array((passi + 1) * colonne * quante).fill(Number.POSITIVE_INFINITY);
    const primo = verso > 0 ? 0 : passi;
    t.fill(0, primo * colonne * quante, (primo + 1) * colonne * quante);
    for (let i = 1; i <= Math.max(meta, passi - meta); i++) {
      const q = primo + verso * i;
      if (q < 0 || q > passi) break;
      for (let x = 0; x < colonne; x++) {
        for (const [s, spostamento] of PENDENZE.entries()) {
          const prima = x - verso * spostamento;
          if (prima < 0 || prima >= colonne) continue;
          const [dove, quanto] = migliore(t, q - verso, prima, s);
          if (dove < 0) continue;
          // Il passo attraversa due righe: quella di mezzo e quella d'arrivo.
          const inMezzo = Math.round((x + prima) / 2);
          t[(q * colonne + x) * quante + s] =
            quanto +
            (costi[(2 * q - verso) * colonne + inMezzo] as number) +
            (costi[2 * q * colonne + x] as number);
        }
      }
    }
    return t;
  };
  /** Con che pendenza conviene essere arrivati in un punto, se poi si riparte con `s`. */
  const migliore = (t: Float32Array, q: number, x: number, s: number): [number, number] => {
    let [dove, quanto] = [-1, Number.POSITIVE_INFINITY];
    for (let k = Math.max(0, s - 1); k <= Math.min(quante - 1, s + 1); k++) {
      const v = (t[(q * colonne + x) * quante + k] as number) + (k === s ? 0 : CURVA);
      if (v < quanto) [dove, quanto] = [k, v];
    }
    return [dove, quanto];
  };
  const [giu, su] = [tabella(1), tabella(-1)];
  /** La pendenza con cui il percorso attraversa la metà. */
  const incrocio = (x: number): [number, number, number] => {
    let scelta: [number, number, number] = [2, 2, Number.POSITIVE_INFINITY];
    for (let s = 0; s < quante; s++) {
      const [k, quanto] = migliore(su, meta, x, s);
      const v = quanto + (giu[(meta * colonne + x) * quante + s] as number);
      if (v < scelta[2]) scelta = [s, k, v];
    }
    return scelta;
  };
  const costo = Float32Array.from({ length: colonne }, (_, x) => incrocio(x)[2]);
  const segui = (centro: number): Int32Array => {
    const percorso = new Int32Array(n).fill(centro);
    const [sopra, sotto] = incrocio(centro);
    for (const [t, verso, inizio] of [
      [giu, 1, sopra],
      [su, -1, sotto],
    ] as const) {
      let [x, s] = [centro, inizio];
      for (let q = meta; verso > 0 ? q > 0 : q < passi; q -= verso) {
        const prima = x - verso * (PENDENZE[s] as number);
        percorso[2 * q - verso] = Math.round((x + prima) / 2);
        percorso[2 * (q - verso)] = prima;
        s = Math.max(0, migliore(t, q - verso, prima, s)[0]);
        x = prima;
      }
    }
    for (let r = 2 * passi + 1; r < n; r++) percorso[r] = percorso[r - 1] as number;
    return percorso;
  };
  return { costo, segui };
}

interface Valle {
  x: number;
  /** Costo per riga di testo. */
  costo: number;
}

/**
 * Le valli del costo, cioè i corridoi: chi sta tra due rilievi, o tra un rilievo e il bordo della foto.
 * `forse` sono quelle che potrebbero essere una piega, e non si prendono.
 */
function valli(costo: Float32Array): { vere: Valle[]; forse: Valle[] } {
  const valore = (x: number) => costo[x] as number;
  const trovate: number[] = [];
  let [minimo, massimo, scende] = [0, 0, true];
  for (let x = 0; x < costo.length; x++) {
    if (valore(x) < valore(minimo)) minimo = x;
    if (valore(x) > valore(massimo)) massimo = x;
    if (scende && valore(x) > valore(minimo) + RILIEVO) {
      trovate.push(minimo);
      [massimo, scende] = [x, false];
    } else if (!scende && valore(x) < valore(massimo) - RILIEVO) {
      [minimo, scende] = [x, true];
    }
  }
  if (scende) trovate.push(minimo);
  const cima = (da: number, a: number) => costo.subarray(da, a).reduce((m, v) => Math.max(m, v), 0);
  const fuori = (x: number) => Math.min(cima(0, x), cima(x, costo.length)) < RILIEVO;
  const valle = (x: number): Valle => {
    // In un corridoio largo tanti percorsi costano uguale: si prende quello nel mezzo.
    const pari = (y: number) => Math.abs(valore(y) - valore(x)) < 0.002;
    let [da, a] = [x, x];
    while (da > 0 && pari(da - 1)) da--;
    while (a < costo.length - 1 && pari(a + 1)) a++;
    return { x: (da + a) >> 1, costo: valore(x) };
  };
  return {
    vere: trovate.filter((x) => fuori(x) || valore(x) < PIEGA).map(valle),
    forse: trovate.filter((x) => !fuori(x) && valore(x) >= PIEGA && valore(x) < FORSE).map(valle),
  };
}

/** Se un punto sta nella foto: raddrizzandola, agli angoli resta del vuoto. */
export type Dentro = (x: number, y: number) => boolean;

export function trovaConfini(
  ink: Float32Array,
  w: number,
  h: number,
  testo: PuntoTesto[],
  { scelto, dentro }: { scelto?: PuntoTesto | undefined; dentro?: Dentro } = {},
): Confini | null {
  if (!testo.length) return null;
  const m = mappa(ink, w, h);
  const { larga, alta, colonne, righe, scritta, distanza } = m;
  const alti = testo.map(({ y }) => y).sort((a, b) => a - b);
  const quota = (f: number) => alti[Math.round(f * (alti.length - 1))] as number;
  const da = Math.max(0, Math.floor((quota(0.01) - 30) / alta));
  const a = Math.min(righe, Math.ceil((quota(0.99) + 30) / alta));
  const n = a - da;
  if (n < 8) return null;
  const conTesto = new Set(
    testo.flatMap(({ y }) => [-3, -2, -1, 0, 1, 2, 3].map((d) => Math.floor(y / alta) + d)),
  );
  for (const r of conTesto) {
    if (!scritta.subarray(r * colonne, (r + 1) * colonne).some((v) => v)) conTesto.delete(r);
  }
  const { costo, segui } = percorsi(m, da, a, dentro);
  const { vere, forse } = valli(costo.map((v) => v / conTesto.size));
  const linee = vere.map(({ x }) => segui(x));
  linee.unshift(new Int32Array(n).fill(0));
  linee.push(new Int32Array(n).fill(colonne));

  /** Quanto testo c'è tra due percorsi, e da dove a dove arriva. */
  const pagine = linee.slice(1).map((dopo, i) => {
    const prima = linee[i] as Int32Array;
    let [testo, inizio, fine] = [0, colonne, 0];
    for (let r = 0; r < n; r++) {
      const riga = (da + r) * colonne;
      for (let x = prima[r] as number; x < (dopo[r] as number); x++) {
        if (!scritta[riga + x]) continue;
        testo++;
        [inizio, fine] = [Math.min(inizio, x), Math.max(fine, x)];
      }
    }
    return { testo, inizio, fine };
  });
  // La pagina inquadrata è quella larga: a fine capitolo può avere meno righe della striscia accanto.
  const punteggi = pagine.map(({ testo, inizio, fine }) => testo * Math.max(0, fine - inizio));
  let quale = punteggi.indexOf(Math.max(...punteggi));
  if (scelto) {
    const r = Math.min(n - 1, Math.max(0, Math.floor(scelto.y / alta) - da));
    const x = scelto.x / larga;
    const toccata = pagine.findIndex(
      ({ testo }, i) => testo > 0 && x >= (linee[i]?.[r] ?? 0) && x < (linee[i + 1]?.[r] ?? 0),
    );
    if (toccata >= 0) quale = toccata;
  }
  const [prima, dopo] = [linee[quale] as Int32Array, linee[quale + 1] as Int32Array];
  /** Se di là c'è testo per un bel tratto: un dito o un tappeto occupano poche righe. */
  const accanto = (linea: Int32Array, verso: 1 | -1) => {
    let piene = 0;
    for (let r = 0; r < n; r++) {
      const riga = (da + r) * colonne;
      const [x0, x1] = verso > 0 ? [linea[r] as number, colonne] : [0, linea[r] as number];
      if (scritta.subarray(riga + x0, riga + x1).some((v) => v)) piene++;
    }
    return piene > n * RIGHE_ACCANTO;
  };
  const vicini = { sinistra: accanto(prima, -1), destra: accanto(dopo, 1) };

  // Dove accanto non c'è nulla basta poco oltre il testo: il margine può essere molto largo.
  const { inizio, fine } = pagine[quale] ?? { inizio: 1, fine: 0 };
  if (inizio > fine) return null;
  const stretto = (linea: Int32Array, verso: 1 | -1) =>
    linea.map((x) => (verso > 0 ? Math.min(x, fine + 1 + MARGINE) : Math.max(x, inizio - MARGINE)));
  const libera = (valle: Valle | undefined) => valle !== undefined && valle.costo < SICURA;
  const [nessuna, tutta] = [linee[0] as Int32Array, linee.at(-1) as Int32Array];
  const lati = [
    vicini.sinistra ? prima : stretto(libera(vere[quale - 1]) ? prima : nessuna, -1),
    vicini.destra ? dopo : stretto(libera(vere[quale]) ? dopo : tutta, 1),
  ];
  const dubbie = new Set<number>();
  for (const linea of lati) {
    for (let r = 0; r < n; r++) {
      const x = Math.min(colonne - 1, linea[r] as number);
      if (distanza[(da + r) * colonne + x] !== 0) continue;
      const y = (da + r + 0.5) * alta;
      // Sotto il testo ci sono dita e tovaglie: lì non c'è una riga da rovinare.
      const vicino = (p: PuntoTesto) => Math.abs(p.y - y) < 50 && Math.abs(p.x - x * larga) < 80;
      if (testo.some(vicino)) dubbie.add(y);
    }
  }
  const [primo, ultimo] = [prima[n >> 1] as number, dopo[n >> 1] as number];
  const scelte = [vicini.sinistra && vere[quale - 1], vicini.destra && vere[quale]].filter(
    (valle) => valle !== undefined && valle !== false,
  );
  const incerti =
    scelte.some(({ costo }) => costo > SICURA) ||
    (conTesto.size < POCHE_RIGHE && vere.length > 0 && (vicini.sinistra || vicini.destra)) ||
    forse.some(({ x }) => x > primo && x < ultimo);
  const [sinistra, destra] = lati.map((linea) => inPixel(linea, da, m, w, h)) as [
    Float32Array<ArrayBuffer>,
    Float32Array<ArrayBuffer>,
  ];
  return { sinistra, destra, accanto: vicini, dubbie: [...dubbie].sort((x, y) => x - y), incerti };
}

/** Il percorso ammorbidito, una misura per ogni riga di pixel; sopra e sotto il testo va diritto. */
function inPixel(
  linea: Int32Array,
  da: number,
  { larga, alta }: Mappa,
  w: number,
  h: number,
): Float32Array<ArrayBuffer> {
  const n = linea.length;
  let punti = Float64Array.from(linea, (x) => x * larga);
  const raggio = 5;
  for (let giro = 0; giro < 2; giro++) {
    punti = punti.map((_, r) => {
      const quanti = Math.min(raggio, r, n - 1 - r);
      let somma = 0;
      for (let k = -quanti; k <= quanti; k++) somma += punti[r + k] as number;
      return somma / (2 * quanti + 1);
    });
  }
  const valore = (r: number) => {
    const i = Math.min(n - 2, Math.max(0, Math.floor(r)));
    const [p, q] = [punti[i] as number, punti[i + 1] as number];
    return p + (q - p) * Math.min(1, Math.max(0, r - i));
  };
  const coda = Math.min(n - 1, 20);
  const pende = [
    ((punti[coda] as number) - (punti[0] as number)) / coda,
    ((punti[n - 1] as number) - (punti[n - 1 - coda] as number)) / coda,
  ].map((p) => Math.min(1, Math.max(-1, p))) as [number, number];
  return Float32Array.from({ length: h }, (_, y) => {
    const r = y / alta - 0.5 - da;
    const fuori = r < 0 ? r * pende[0] : r > n - 1 ? (r - n + 1) * pende[1] : 0;
    return Math.min(w, Math.max(0, valore(r) + fuori));
  });
}
