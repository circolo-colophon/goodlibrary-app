import { type Angoli, type Immagine, ORDINE_ANGOLI, type Punto, validi } from './prospettiva';
import type { Angolo } from './riquadro';

/** Cerca i quattro angoli di un libro in una foto. Codice puro: gira anche in Node. */

/** Lato lungo consigliato per la foto da esaminare: di più non aiuta, e costa. */
export const LATO_RICERCA = 320;

/** Quanto è credibile un quadrilatero, e se lo è abbastanza da usarlo senza guardarlo. */
interface Giudizio {
  voto: number;
  affidabile: boolean;
}
interface Candidato extends Giudizio {
  /** In pixel, in senso orario dall'angolo in alto a sinistra. */
  punti: Punto[];
}
interface Contorni {
  x: Float32Array;
  y: Float32Array;
}

/** Una retta quasi verticale `x = a + m·(y - metà)`, o quasi orizzontale con x e y scambiate. */
interface Retta {
  a: number;
  m: number;
}

const PENDENZA_MASSIMA = Math.tan((24 * Math.PI) / 180);
const PASSO = Math.tan((0.75 * Math.PI) / 180);
const RETTE = 14;
const CAMPIONI = 28;
const RIFINITI = 40;
const RIENTRO = 0.992;
/**
 * Sotto questi valori è più probabile che si tratti di un disegno sulla copertina che del suo
 * bordo. Scelti sulle 20 foto di `samples/`: passano tutte, mentre su 14 delle stesse copertine già
 * ritagliate, dove non c'è nulla da trovare, non si propone nulla.
 */
const CERTEZZA = { netti: 0.8, minimo: 0.55, stacco: 0.08, area: 0.35 };
/**
 * Sopra questi, l'utente trova la copertina già scelta. Su 30 foto intere (le 20 di `samples/` e 10
 * copertine salvate) passano 26 proposte, di cui una taglia un angolo; l'unica del tutto sbagliata
 * resta fuori.
 */
const AFFIDABILE = { netti: 0.85, minimo: 0.7, voto: 1.7 };

/**
 * Gli angoli del rettangolo in prospettiva che ha contorni netti su tutti i lati e che, appena
 * fuori, somiglia al tavolo. `null` se nessuno convince: allora li indica l'utente.
 */
export function trovaBordi(foto: Immagine): { angoli: Angoli; affidabile: boolean } | null {
  const { larghezza: w, altezza: h } = foto;
  if (w < 32 || h < 32) return null;
  const canali = sfoca(opponenti(foto), w, h);
  const bordi = contorni(canali, w, h);
  const estraneo = distanzaDalTavolo(canali, w, h);
  const verticali = rette(bordi.x, bordi.y, w, h, false);
  const orizzontali = rette(bordi.y, bordi.x, h, w, true);

  const candidati: Candidato[] = [];
  for (const [sinistra, destra] of coppie(verticali, w * 0.25)) {
    for (const [sopra, sotto] of coppie(orizzontali, h * 0.25)) {
      const punti = [
        incrocio(sinistra, sopra, w, h),
        incrocio(destra, sopra, w, h),
        incrocio(destra, sotto, w, h),
        incrocio(sinistra, sotto, w, h),
      ];
      if (!plausibile(punti, w, h)) continue;
      const giudizio = giudica(punti, bordi, estraneo, w, h);
      if (giudizio) candidati.push({ punti, ...giudizio });
    }
  }
  // Le rette trovate sono a passi di quasi un grado: le più promettenti si accostano ai contorni.
  let migliore: Candidato | null = null;
  for (const candidato of candidati.sort((x, y) => y.voto - x.voto).slice(0, RIFINITI)) {
    let punti = candidato.punti;
    for (const raggio of [5, 3]) punti = accosta(punti, bordi, raggio, w, h);
    if (!plausibile(punti, w, h)) continue;
    const giudizio = giudica(punti, bordi, estraneo, w, h);
    if (giudizio && giudizio.voto > (migliore?.voto ?? 0)) migliore = { punti, ...giudizio };
  }
  if (!migliore) return null;
  // Appena dentro il contorno: meglio perdere un filo di copertina che tenere un filo di tavolo.
  const centro = (chiave: 'x' | 'y') => migliore.punti.reduce((s, p) => s + p[chiave] / 4, 0);
  const [cx, cy] = [centro('x'), centro('y')];
  const [as, ad, bd, bs] = migliore.punti.map(({ x, y }) => ({
    x: Math.min(1, Math.max(0, (cx + RIENTRO * (x - cx) + 0.5) / w)),
    y: Math.min(1, Math.max(0, (cy + RIENTRO * (y - cy) + 0.5) / h)),
  }));
  if (!as || !ad || !bd || !bs) return null;
  return {
    angoli: { 'alto-sinistra': as, 'alto-destra': ad, 'basso-destra': bd, 'basso-sinistra': bs },
    affidabile: migliore.affidabile,
  };
}

/** Solo gli angoli, per quando il risultato lo guarda comunque l'utente. */
export const trovaAngoli = (foto: Immagine): Angoli | null => trovaBordi(foto)?.angoli ?? null;

/** I contorni di una foto, da calcolare una volta sola per agganciarci più angoli. */
export interface Mappa extends Contorni {
  larghezza: number;
  altezza: number;
}

export function mappaContorni(foto: Immagine): Mappa {
  const { larghezza, altezza } = foto;
  const canali = sfoca(opponenti(foto), larghezza, altezza);
  return { ...contorni(canali, larghezza, altezza), larghezza, altezza };
}

/** Quanto lontano si cerca un bordo, rispetto al lato lungo della foto: circa mezzo polpastrello. */
const VICINO = 0.022;
/** Il pezzo di lato, vicino all'angolo, su cui si cerca. Più in là l'altro angolo può essere fuori posto. */
const TRATTO = 0.4;

/**
 * Dove va un angolo appena lasciato, se lì accanto si incrociano due bordi netti. `null` se non è
 * chiaro: allora resta dove lo ha messo l'utente.
 */
export function aggancia(mappa: Mappa, angoli: Angoli, angolo: Angolo): Punto | null {
  const { larghezza: w, altezza: h } = mappa;
  const punti = ORDINE_ANGOLI.map((nome) => ({ x: angoli[nome].x * w, y: angoli[nome].y * h }));
  const i = ORDINE_ANGOLI.indexOf(angolo as (typeof ORDINE_ANGOLI)[number]);
  const [p, prima, dopo] = [punti[i], punti[(i + 3) % 4], punti[(i + 1) % 4]];
  if (!p || !prima || !dopo) return null;
  const raggio = VICINO * Math.max(w, h);
  const [a, b] = [bordoVicino(mappa, p, prima, raggio), bordoVicino(mappa, p, dopo, raggio)];
  const trovato = a && b && incontro(a, b);
  if (!trovato || Math.hypot(trovato.x - p.x, trovato.y - p.y) > raggio) return null;
  // Appena dentro il contorno, come in `trovaBordi`.
  const centro = (chiave: 'x' | 'y') => punti.reduce((s, q) => s + q[chiave] / 4, 0);
  const dentro = (valore: number, c: number, lungo: number) =>
    Math.min(1, Math.max(0, (c + RIENTRO * (valore - c) + 0.5) / lungo));
  const nuovo = {
    x: dentro(trovato.x, centro('x'), w),
    y: dentro(trovato.y, centro('y'), h),
  };
  return validi({ ...angoli, [angolo]: nuovo }) ? nuovo : null;
}

/** La retta del bordo più netto accanto al lato che va da `p` a `q`, vista vicino a `p`. */
function bordoVicino(mappa: Mappa, p: Punto, q: Punto, raggio: number): [Punto, Punto] | null {
  const { larghezza: w, altezza: h } = mappa;
  const lungo = Math.hypot(q.x - p.x, q.y - p.y);
  if (lungo < 4 * raggio) return null;
  const [ux, uy] = [(q.x - p.x) / lungo, (q.y - p.y) / lungo];
  const quanti = 32;
  const tratto = TRATTO * lungo;
  const trovati: { t: number; d: number; peso: number }[] = [];
  for (let k = 0; k < quanti; k++) {
    // Proprio nell'angolo si confondono i due bordi.
    const t = raggio + ((tratto - raggio) * k) / (quanti - 1);
    let migliore = { d: 0, peso: 0 };
    for (let d = -raggio; d <= raggio; d += 0.5) {
      const [x, y] = [Math.round(p.x + t * ux - d * uy), Math.round(p.y + t * uy + d * ux)];
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      const j = y * w + x;
      const forza = Math.abs((mappa.y[j] ?? 0) * ux - (mappa.x[j] ?? 0) * uy);
      const peso = forza * (1 - (0.4 * Math.abs(d)) / raggio);
      if (peso > migliore.peso) migliore = { d, peso };
    }
    if (migliore.peso > 0.25) trovati.push({ t, ...migliore });
  }
  let buoni = trovati;
  let retta = { a: 0, b: 0 };
  for (const limite of [3, 2, 1.25]) {
    if (buoni.length < quanti * 0.7) return null;
    retta = minimiQuadrati(buoni);
    const { a, b } = retta;
    buoni = trovati.filter(({ t, d }) => Math.abs(d - a - b * t) < limite);
  }
  if (buoni.length < quanti * 0.7) return null;
  const punto = (t: number) => {
    const d = retta.a + retta.b * t;
    return { x: p.x + t * ux - d * uy, y: p.y + t * uy + d * ux };
  };
  return [punto(0), punto(tratto)];
}

/** Luminosità e due differenze di colore: un libro chiaro su legno chiaro si distingue dalla tinta. */
function opponenti({ dati, larghezza: w, altezza: h }: Immagine): Float32Array[] {
  const [luce, rosso, blu] = [0, 1, 2].map(() => new Float32Array(w * h));
  if (!luce || !rosso || !blu) return [];
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    const [r, g, b] = [dati[j] ?? 0, dati[j + 1] ?? 0, dati[j + 2] ?? 0];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    luce[i] = y;
    rosso[i] = r - y;
    blu[i] = b - y;
  }
  return [luce, rosso, blu];
}

/** Media dei nove vicini: toglie la grana e la trama fine del legno. */
function sfoca(canali: Float32Array[], w: number, h: number): Float32Array[] {
  return canali.map((canale) => {
    const esito = new Float32Array(canale.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let somma = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const riga = Math.min(h - 1, Math.max(0, y + dy)) * w;
          for (let dx = -1; dx <= 1; dx++) {
            somma += canale[riga + Math.min(w - 1, Math.max(0, x + dx))] ?? 0;
          }
        }
        esito[y * w + x] = somma / 9;
      }
    }
    return esito;
  });
}

/** Quanto è netto il contorno in ogni punto, da 0 a 1, scomposto nelle due direzioni. */
function contorni(canali: Float32Array[], w: number, h: number) {
  const orizzontale = new Float32Array(w * h);
  const verticale = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let massimo = 0;
      for (const c of canali) {
        const v = (k: number) => c[i + k] ?? 0;
        const gx = v(1 - w) + 2 * v(1) + v(1 + w) - v(-1 - w) - 2 * v(-1) - v(w - 1);
        const gy = v(w - 1) + 2 * v(w) + v(w + 1) - v(-w - 1) - 2 * v(-w) - v(1 - w);
        const forza = Math.hypot(gx, gy);
        if (forza <= massimo) continue;
        massimo = forza;
        // Oltre una certa soglia un contorno più forte non è un contorno migliore.
        const quota = 1 / (forza + 60);
        orizzontale[i] = gx * quota;
        verticale[i] = gy * quota;
      }
    }
  }
  return { x: orizzontale, y: verticale };
}

/**
 * Le rette quasi verticali con più contorni (Hough). `lungo` è la derivata attraverso la retta;
 * con `scambiate` si cercano quelle quasi orizzontali leggendo l'immagine per colonne.
 */
function rette(
  attraverso: Float32Array,
  lungo: Float32Array,
  w: number,
  h: number,
  scambiate: boolean,
): Retta[] {
  const pendenze = Math.round(PENDENZA_MASSIMA / PASSO);
  const colonne = 2 * pendenze + 1;
  const voti = new Float32Array(w * colonne);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = scambiate ? x * h + y : y * w + x;
      const g = attraverso[i] ?? 0;
      const forza = Math.abs(g);
      if (forza < 0.2) continue;
      // La direzione del contorno dice quale pendenza votare, con un po' di tolleranza.
      const suggerita = -(lungo[i] ?? 0) / g;
      if (Math.abs(suggerita) > PENDENZA_MASSIMA + 0.1) continue;
      const centro = Math.round(suggerita / PASSO);
      for (let k = Math.max(-pendenze, centro - 10); k <= Math.min(pendenze, centro + 10); k++) {
        const a = Math.round(x - k * PASSO * (y - h / 2));
        if (a < 0 || a >= w) continue;
        const cella = (k + pendenze) * w + a;
        voti[cella] = (voti[cella] ?? 0) + forza;
      }
    }
  }
  const trovate: Retta[] = [
    // Il libro può uscire dalla foto: anche i bordi sono lati possibili.
    { a: 0, m: 0 },
    { a: w - 1, m: 0 },
  ];
  const ordine = [...voti.keys()]
    .filter((cella) => (voti[cella] ?? 0) > h * 0.08)
    .sort((a, b) => (voti[b] ?? 0) - (voti[a] ?? 0));
  for (const cella of ordine) {
    const m = (Math.floor(cella / w) - pendenze) * PASSO;
    const a = cella % w;
    const vicina = trovate.slice(2).some((r) => {
      const [centro, estremi] = [Math.abs(r.a - a), (Math.abs(r.m - m) * h) / 2];
      return centro + estremi < 0.022 * w + 2;
    });
    if (vicina) continue;
    trovate.push({ a, m });
    if (trovate.length >= RETTE + 2) break;
  }
  return trovate;
}

function* coppie(trovate: Retta[], distanza: number): Generator<[Retta, Retta]> {
  for (const prima of trovate) {
    for (const seconda of trovate) if (seconda.a - prima.a > distanza) yield [prima, seconda];
  }
}

function incrocio(verticale: Retta, orizzontale: Retta, w: number, h: number): Punto {
  // x = a + m(y - h/2), y = b + n(x - w/2)
  const { a, m } = verticale;
  const { a: b, m: n } = orizzontale;
  const y = (b + n * (a - (m * h) / 2 - w / 2)) / (1 - m * n);
  return { x: a + m * (y - h / 2), y };
}

function plausibile(punti: Punto[], w: number, h: number): boolean {
  const lati = punti.map((p, i) => {
    const q = punti[(i + 1) % 4] ?? p;
    return Math.hypot(q.x - p.x, q.y - p.y);
  });
  const [sopra = 0, destra = 0, sotto = 0, sinistra = 0] = lati;
  if (punti.some(({ x, y }) => x < -0.04 * w || x > 1.04 * w || y < -0.04 * h || y > 1.04 * h)) {
    return false;
  }
  const simili = (a: number, b: number) => Math.min(a, b) / Math.max(a, b) > 0.72;
  if (!simili(sopra, sotto) || !simili(destra, sinistra)) return false;
  const [largo, alto] = [(sopra + sotto) / 2, (destra + sinistra) / 2];
  // Dai libri quadrati a quelli stretti e alti, anche fotografati di traverso.
  const proporzione = Math.min(largo, alto) / Math.max(largo, alto);
  return proporzione > 0.45 && largo * alto > 0.12 * w * h;
}

/** Quanto ogni punto è diverso dai colori lungo il bordo della foto, da 0 a 1. */
function distanzaDalTavolo(canali: Float32Array[], w: number, h: number): Float32Array {
  const spessore = Math.max(2, Math.round(Math.min(w, h) * 0.03));
  const bordo: number[] = [];
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (x < spessore || y < spessore || x >= w - spessore || y >= h - spessore) {
        bordo.push(y * w + x);
      }
    }
  }
  const colore = (i: number) => canali.map((c) => c[i] ?? 0);
  // Poca luce in più o in meno non fa un altro materiale: la luminosità pesa meno della tinta.
  const lontani = (a: number[], b: number[]) =>
    Math.hypot(
      0.45 * ((a[0] ?? 0) - (b[0] ?? 0)),
      (a[1] ?? 0) - (b[1] ?? 0),
      (a[2] ?? 0) - (b[2] ?? 0),
    );
  // K-medie, partendo da punti distribuiti per luminosità.
  const ordinati = bordo.toSorted((a, b) => (canali[0]?.[a] ?? 0) - (canali[0]?.[b] ?? 0));
  let centri = [0.1, 0.35, 0.65, 0.9].map((q) =>
    colore(ordinati[Math.floor(q * (ordinati.length - 1))] ?? 0),
  );
  let quote = centri.map(() => 1);
  for (let giro = 0; giro < 8; giro++) {
    const somme = centri.map(() => [0, 0, 0, 0]);
    for (const i of bordo) {
      const c = colore(i);
      let vicino = 0;
      for (let k = 1; k < centri.length; k++) {
        if (lontani(c, centri[k] ?? []) < lontani(c, centri[vicino] ?? [])) vicino = k;
      }
      const somma = somme[vicino];
      if (!somma) continue;
      for (let k = 0; k < 3; k++) somma[k] = (somma[k] ?? 0) + (c[k] ?? 0);
      somma[3] = (somma[3] ?? 0) + 1;
    }
    centri = centri.map((c, k) => {
      const [a = 0, b = 0, d = 0, n = 0] = somme[k] ?? [];
      return n ? [a / n, b / n, d / n] : c;
    });
    quote = somme.map((s) => (s[3] ?? 0) / bordo.length);
  }
  const tavolo = centri.filter((_, k) => (quote[k] ?? 0) >= 0.12);
  const esito = new Float32Array(w * h);
  for (let i = 0; i < esito.length; i++) {
    const c = colore(i);
    const distanza = Math.min(...tavolo.map((centro) => lontani(c, centro)));
    esito[i] = Math.min(1, distanza / 45);
  }
  return esito;
}

/** Sposta ogni lato sul contorno più netto lì accanto, con una retta ai minimi quadrati. */
function accosta(punti: Punto[], bordi: Contorni, raggio: number, w: number, h: number): Punto[] {
  const lati = punti.map((p, i) => {
    const q = punti[(i + 1) % 4] ?? p;
    const lungo = Math.hypot(q.x - p.x, q.y - p.y);
    const [ux, uy] = [(q.x - p.x) / lungo, (q.y - p.y) / lungo];
    // Per ogni punto del lato, di quanto spostarsi lungo la perpendicolare per trovare il contorno.
    const trovati: { t: number; d: number; peso: number }[] = [];
    for (let k = 0; k <= 48; k++) {
      const t = lungo * (0.04 + (0.92 * k) / 48);
      const forza = (d: number) => {
        const [x, y] = [Math.round(p.x + t * ux - d * uy), Math.round(p.y + t * uy + d * ux)];
        if (x < 0 || y < 0 || x >= w || y >= h) return 0;
        const j = y * w + x;
        return Math.abs(-(bordi.x[j] ?? 0) * uy + (bordi.y[j] ?? 0) * ux);
      };
      let migliore = { d: 0, peso: 0 };
      for (let d = -raggio; d <= raggio; d += 0.5) {
        const peso = forza(d) * (1 - (0.4 * Math.abs(d)) / raggio);
        if (peso > migliore.peso) migliore = { d, peso };
      }
      if (migliore.peso > 0.15) trovati.push({ t, ...migliore });
    }
    let retta = { a: 0, b: 0 };
    let buoni = trovati;
    for (let giro = 0; giro < 4 && buoni.length >= 12; giro++) {
      retta = minimiQuadrati(buoni);
      const { a, b } = retta;
      const limite = [2.5, 1.5, 1][giro] ?? 1;
      buoni = trovati.filter(({ t, d }) => Math.abs(d - a - b * t) < limite);
    }
    const { a, b } = retta;
    const sposta = (t: number) => ({
      x: p.x + t * ux - (a + b * t) * uy,
      y: p.y + t * uy + (a + b * t) * ux,
    });
    return [sposta(0), sposta(lungo)] as const;
  });
  return punti.map((p, i) => {
    const [prima, dopo] = [lati[(i + 3) % 4], lati[i]];
    return (prima && dopo && incontro(prima, dopo)) || p;
  });
}

function minimiQuadrati(punti: { t: number; d: number; peso: number }[]) {
  let [s, st, sd, stt, std] = [0, 0, 0, 0, 0];
  for (const { t, d, peso } of punti) {
    s += peso;
    st += peso * t;
    sd += peso * d;
    stt += peso * t * t;
    std += peso * t * d;
  }
  const b = (s * std - st * sd) / (s * stt - st * st || 1);
  return { a: (sd - b * st) / s, b };
}

function incontro([a, b]: readonly [Punto, Punto], [c, d]: readonly [Punto, Punto]): Punto | null {
  const [rx, ry, sx, sy] = [b.x - a.x, b.y - a.y, d.x - c.x, d.y - c.y];
  const incrociati = rx * sy - ry * sx;
  if (Math.abs(incrociati) < 1e-6) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / incrociati;
  return { x: a.x + t * rx, y: a.y + t * ry };
}

/** Un giudizio sul quadrilatero, o `null` se non è credibile che sia il contorno del libro. */
function giudica(
  punti: Punto[],
  bordi: Contorni,
  estraneo: Float32Array,
  w: number,
  h: number,
): Giudizio | null {
  const margine = Math.max(3, Math.round(Math.max(w, h) * 0.014));
  let netti = 0;
  let minimo = 1;
  let stacco = 0;
  let tagliati = 0;
  for (let lato = 0; lato < 4; lato++) {
    const p = punti[lato];
    const q = punti[(lato + 1) % 4];
    if (!p || !q) return null;
    const lungo = Math.hypot(q.x - p.x, q.y - p.y);
    // Verso l'interno: i punti sono in senso orario, con y verso il basso.
    const [nx, ny] = [-(q.y - p.y) / lungo, (q.x - p.x) / lungo];
    let contorno = 0;
    let dentro = 0;
    let fuori = 0;
    let oltre = 0;
    for (let k = 0; k < CAMPIONI; k++) {
      const t = 0.05 + (0.9 * k) / (CAMPIONI - 1);
      const [x, y] = [p.x + t * (q.x - p.x), p.y + t * (q.y - p.y)];
      const valore = (mappa: Float32Array, d: number): number | null => {
        const [cx, cy] = [Math.round(x + d * nx), Math.round(y + d * ny)];
        return cx < 0 || cy < 0 || cx >= w || cy >= h ? null : (mappa[cy * w + cx] ?? 0);
      };
      let forte = 0;
      for (let d = -1.5; d <= 1.5; d += 0.75) {
        const [gx, gy] = [valore(bordi.x, d), valore(bordi.y, d)];
        if (gx !== null && gy !== null) forte = Math.max(forte, Math.abs(gx * nx + gy * ny));
      }
      const esterno = valore(estraneo, -margine);
      // Dove il libro esce dalla foto non c'è un contorno da vedere: né a favore né contro.
      if (esterno === null) oltre++;
      contorno += esterno === null ? 0.35 : Math.min(1, forte / 0.6);
      fuori += esterno ?? 0.25;
      dentro += valore(estraneo, margine) ?? 0;
    }
    contorno /= CAMPIONI;
    if (oltre > CAMPIONI / 2) tagliati++;
    netti += contorno / 4;
    minimo = Math.min(minimo, contorno);
    stacco += (dentro - 1.6 * fuori) / CAMPIONI / 4;
  }
  // Con meno di due lati in vista è la foto intera, non un libro trovato.
  if (minimo < CERTEZZA.minimo || netti < CERTEZZA.netti || tagliati > 2) return null;
  const [a, b, c, d] = punti as [Punto, Punto, Punto, Punto];
  const area = Math.abs((c.x - a.x) * (d.y - b.y) - (d.x - b.x) * (c.y - a.y)) / 2 / (w * h);
  if (stacco < CERTEZZA.stacco || area < CERTEZZA.area) return null;
  const voto = netti + 0.5 * minimo + 0.7 * stacco + 0.5 * Math.sqrt(area);
  const { netti: n, minimo: m, voto: v } = AFFIDABILE;
  return { voto, affidabile: netti >= n && minimo >= m && voto >= v };
}
