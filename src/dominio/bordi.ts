import type { Angoli, Immagine, Punto } from './prospettiva';

/**
 * Cerca i quattro angoli di un libro in una foto. Codice puro: gira anche in Node.
 *
 * 1. Si cercano le rette con più contorni, si tengono le più continue e si provano tutti i riquadri
 *    che formano.
 * 2. Un lato vale se il colore cambia lungo tutto il lato, sempre nello stesso modo: la trama di un
 *    tessuto si annulla, un bordo debole ma continuo no. Quanto è marcato non conta, altrimenti
 *    vincerebbe la cornice stampata. Un passaggio sfumato, come un'ombra, vale poco.
 * 3. Ogni lato deve vedersi fino ai suoi due angoli, e finire lì.
 * 4. A parità vince il riquadro più grande, e chi sta dentro un altro da tutti i lati è una cornice.
 *
 * Le soglie sono misurate con `npm run ocr:bench -- --bordi`: chi le cambia lo rifà.
 */

/** Lato lungo della foto da esaminare: le misure in pixel qui sotto valgono per questo. */
export const LATO_RICERCA = 640;

const PENDENZA_MASSIMA = Math.tan((24 * Math.PI) / 180);
const PASSO = Math.tan((0.75 * Math.PI) / 180);
/** Quante rette si cercano per verso: su una tovaglia a quadretti le più forti sono i quadretti. */
const TROVATE = 45;
/** Quante se ne tengono, le più continue. */
const RETTE = 28;
/** In quanti pezzi si divide una retta per sapere dove si vede il bordo. */
const PEZZI = 48;
/** Quanti riquadri, tra i più promettenti, si accostano ai bordi e si giudicano davvero. */
const PROVATI = 30;
/**
 * Quanto vicino all'angolo si guarda, in parti del lato. La misura giusta non è una sola: dipende da
 * quanto l'angolo è consumato. La media di quattro cambia poco se si spostano tutte insieme.
 */
const VICINO = [0.024, 0.042, 0.066, 0.096];
/** Salto di colore che basta per dire che c'è un bordo. */
const NETTO = 6;
/** Rapporto tra il salto visto da vicino e da lontano: sotto il primo è sfumato, sopra il secondo no. */
const NITIDO = [0.45, 0.8] as const;
/** Quanto vale un lato che esce dalla foto: non si vede, e non è né a favore né contro. */
const IGNOTO = 0.5;
/** Una cornice stampata dista dal bordo della copertina da questo a quello, in parti della foto. */
const CORNICE = [0.008, 0.1] as const;
/**
 * Se il riquadro dista così poco dai bordi della foto, da tutti i lati, l'immagine è già una
 * copertina ritagliata e quella è la sua cornice.
 */
const MARGINE = 0.06;
/** Sotto questi valori non si propone nulla: di solito l'immagine è già solo la copertina. */
const MINIMO = { voto: 4, area: 0.35, lato: 0.35, angolo: 0.35 };
/** Se il libro esce dalla foto da un lato, quel lato non si vede e gli altri devono convincere di più. */
const MINIMO_USCITO = { voto: 4.3, lato: 0.45, angolo: MINIMO.angolo };
/**
 * Sopra questi ci si può fidare senza guardare. Nel dubbio no: l'app chiede di controllare. Qui il
 * voto è senza l'area: un libro piccolo nella foto può vedersi benissimo. Al massimo fa 3,4.
 */
const AFFIDABILE = { voto: 3.2, lato: 0.85, angolo: 0.85 };

/** La foto in tre canali: luce e due differenze di colore. */
interface Mappa {
  canali: Float32Array[];
  w: number;
  h: number;
}
/** Una retta quasi verticale `x = a + m·(y - metà)`, o quasi orizzontale con x e y scambiate. */
interface Retta {
  a: number;
  m: number;
  /** È il bordo della foto: il libro può uscirne, ma di solito non lo fa. */
  orlo?: boolean;
}
interface Vista extends Retta {
  /** Quanto si vede il bordo dall'inizio della retta fino a ogni pezzo. */
  somma: Float32Array;
}
interface Riquadro {
  /** In pixel, in senso orario dall'angolo in alto a sinistra. */
  punti: Punto[];
  voto: number;
}
interface Giudicato extends Riquadro {
  /** Il lato che si vede peggio, e l'estremità di lato che si vede peggio. Da 0 a 1. */
  lato: number;
  angolo: number;
}

/** Gli angoli del libro, sul suo bordo. `null` se nessun riquadro convince. */
export function trovaBordi(foto: Immagine): { angoli: Angoli; affidabile: boolean } | null {
  const { larghezza: w, altezza: h } = foto;
  if (w < 32 || h < 32) return null;
  const intera = inCanali(foto);
  const mappa = sfoca(intera);
  const verticali: Vista[] = [];
  const orizzontali: Vista[] = [];
  // A metà della misura le rette si trovano prima, e la grana disturba meno.
  const piccola = sfoca(dimezza(intera));
  const { x, y } = contorni(piccola);
  for (const [viste, trovate, sdraiate] of [
    [verticali, rette(x, y, piccola.w, piccola.h, false), false],
    [orizzontali, rette(y, x, piccola.h, piccola.w, true), true],
  ] as const) {
    const fine = (sdraiate ? h : w) - 1;
    const guardate = trovate
      .map(({ a, m }) => guarda(mappa, { a: 2 * a + 0.5, m }, sdraiate))
      .sort((a, b) => (b.somma[PEZZI] ?? 0) - (a.somma[PEZZI] ?? 0));
    viste.push(...guardate.slice(0, RETTE));
    for (const a of [0, fine]) viste.push(guarda(mappa, { a, m: 0, orlo: true }, sdraiate));
  }

  const giudicati: Giudicato[] = [];
  const considera = (circa: Punto[]) => {
    let punti = circa;
    for (const [raggio, tratto] of [
      [0.012, 0.45],
      [0.01, 0.3],
      [0.008, 0.22],
    ] as const) {
      punti = accosta(mappa, punti, raggio * Math.max(w, h), tratto);
    }
    if (plausibile(punti, w, h)) giudicati.push(giudica(mappa, punti));
  };
  for (const { punti } of promettenti(verticali, orizzontali, w, h)) considera(punti);
  // Su un fondo pieno di righe quelle del libro possono mancare: si guarda apposta lì intorno.
  const primo = scegli(giudicati, Math.max(w, h));
  const intorno = primo && attorno(mappa, primo.punti);
  if (intorno) considera(intorno);
  const scelto = scegli(giudicati, Math.max(w, h));
  if (!scelto) return null;
  const [as, ad, bd, bs] = scelto.punti.map((p) => ({
    x: Math.min(1, Math.max(0, (p.x + 0.5) / w)),
    y: Math.min(1, Math.max(0, (p.y + 0.5) / h)),
  }));
  if (!as || !ad || !bd || !bs) return null;
  const margini = [as.x, bs.x, as.y, ad.y, 1 - ad.x, 1 - bd.x, 1 - bd.y, 1 - bs.y];
  if (Math.max(...margini) < MARGINE) return null;
  const area = areaDi(scelto.punti) / (w * h);
  const supera = (soglie: { voto: number; lato: number; angolo: number }, voto = scelto.voto) =>
    voto >= soglie.voto && scelto.lato >= soglie.lato && scelto.angolo >= soglie.angolo;
  const usciti = latiFuori(scelto.punti, w, h);
  if (!supera(usciti ? MINIMO_USCITO : MINIMO) || usciti > 1 || area < MINIMO.area) return null;
  const forseCornice = giudicati.some(
    (altro) => altro.lato >= 0.25 && incornicia(altro.punti, scelto.punti, Math.max(w, h)),
  );
  return {
    angoli: { 'alto-sinistra': as, 'alto-destra': ad, 'basso-destra': bd, 'basso-sinistra': bs },
    affidabile: supera(AFFIDABILE, scelto.voto - 2 * Math.sqrt(area)) && !usciti && !forseCornice,
  };
}

/** Solo gli angoli, per quando non importa quanto sono sicuri. */
export const trovaAngoli = (foto: Immagine): Angoli | null => trovaBordi(foto)?.angoli ?? null;

/** Un libro chiaro su un tavolo chiaro si distingue dalla tinta, che per questo pesa di più. */
function inCanali({ dati, larghezza: w, altezza: h }: Immagine): Mappa {
  const [luce, rosso, blu] = [0, 1, 2].map(() => new Float32Array(w * h));
  if (!luce || !rosso || !blu) return { canali: [], w, h };
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    const [r, g, b] = [dati[j] ?? 0, dati[j + 1] ?? 0, dati[j + 2] ?? 0];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    luce[i] = y;
    rosso[i] = 1.3 * (r - y);
    blu[i] = 1.3 * (b - y);
  }
  return { canali: [luce, rosso, blu], w, h };
}

/** Media dei nove vicini, prima per righe e poi per colonne. */
function sfoca({ canali, w, h }: Mappa): Mappa {
  const media = (da: Float32Array, passo: number, primo: (x: number, y: number) => boolean) => {
    const esito = new Float32Array(da.length);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const prima = da[primo(x, y) ? i : i - passo] ?? 0;
        // Oltre l'ultimo si ripete l'ultimo.
        const dopo = da[primo(w - 1 - x, h - 1 - y) ? i : i + passo] ?? 0;
        esito[i] = (prima + (da[i] ?? 0) + dopo) / 3;
      }
    }
    return esito;
  };
  const righe = (canale: Float32Array) => media(canale, 1, (x) => x === 0);
  return { w, h, canali: canali.map((c) => media(righe(c), w, (_, y) => y === 0)) };
}

function dimezza({ canali, w, h }: Mappa): Mappa {
  const [mw, mh] = [w >> 1, h >> 1];
  const ridotti = canali.map((canale) => {
    const esito = new Float32Array(mw * mh);
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const i = 2 * (y * w + x);
        const sopra = (canale[i] ?? 0) + (canale[i + 1] ?? 0);
        esito[y * mw + x] = (sopra + (canale[i + w] ?? 0) + (canale[i + w + 1] ?? 0)) / 4;
      }
    }
    return esito;
  });
  return { canali: ridotti, w: mw, h: mh };
}

/** Quanto è netto il contorno in ogni punto, da 0 a 1, scomposto nelle due direzioni. */
function contorni({ canali, w, h }: Mappa): { x: Float32Array; y: Float32Array } {
  const orizzontale = new Float32Array(w * h);
  const verticale = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let massimo = 0;
      for (const c of canali) {
        const [as, bd] = [c[i - w - 1] ?? 0, c[i + w + 1] ?? 0];
        const [ad, bs] = [c[i - w + 1] ?? 0, c[i + w - 1] ?? 0];
        const gx = ad + bd - as - bs + 2 * ((c[i + 1] ?? 0) - (c[i - 1] ?? 0));
        const gy = bs + bd - as - ad + 2 * ((c[i + w] ?? 0) - (c[i - w] ?? 0));
        const forza = Math.sqrt(gx * gx + gy * gy);
        if (forza <= massimo) continue;
        massimo = forza;
        // Oltre una certa soglia un contorno più forte non è un contorno migliore.
        orizzontale[i] = gx / (forza + 25);
        verticale[i] = gy / (forza + 25);
      }
    }
  }
  return { x: orizzontale, y: verticale };
}

/**
 * Le rette quasi verticali con più contorni (Hough). `attraverso` è la derivata attraverso la retta;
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
  const voti = new Float32Array(w * (2 * pendenze + 1));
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
      for (let k = Math.max(-pendenze, centro - 8); k <= Math.min(pendenze, centro + 8); k++) {
        const a = Math.round(x - k * PASSO * (y - h / 2));
        if (a < 0 || a >= w) continue;
        const cella = (k + pendenze) * w + a;
        voti[cella] = (voti[cella] ?? 0) + forza;
      }
    }
  }
  const trovate: Retta[] = [];
  const ordine = [...voti.keys()]
    .filter((cella) => (voti[cella] ?? 0) > h * 0.08)
    .sort((a, b) => (voti[b] ?? 0) - (voti[a] ?? 0));
  for (const cella of ordine) {
    const m = (Math.floor(cella / w) - pendenze) * PASSO;
    const a = cella % w;
    const vicina = trovate.some(
      (r) => Math.abs(r.a - a) + (Math.abs(r.m - m) * h) / 2 < 0.016 * w + 1.5,
    );
    if (vicina) continue;
    trovate.push({ a, m });
    if (trovate.length >= TROVATE) break;
  }
  return trovate;
}

const rampa = (x: number, da: number, a: number) => Math.min(1, Math.max(0, (x - da) / (a - da)));
const lungoLato = (p: Punto, q: Punto, t: number): Punto => ({
  x: p.x + t * (q.x - p.x),
  y: p.y + t * (q.y - p.y),
});

/** Fin dove si guarda ai due lati di un bordo. */
const LONTANO = 8;

/**
 * Quanto il tratto da `p` a `q` è un bordo, da 0 a 1, spostandolo al massimo di `gioco` pixel. Prima
 * si fa la media lungo il tratto, poi si misura il salto: ciò che cambia da punto a punto si annulla.
 */
function bordo({ canali, w, h }: Mappa, p: Punto, q: Punto, gioco: number): number {
  const lungo = Math.hypot(q.x - p.x, q.y - p.y);
  const [ux, uy] = [(q.x - p.x) / lungo, (q.y - p.y) / lungo];
  const n = Math.max(6, Math.round(lungo / 2));
  const z = gioco + LONTANO + 1;
  const quante = 2 * z + 1;
  const [luce, rosso, blu] = canali;
  if (!luce || !rosso || !blu) return 0;
  const [sl, sr, sb] = [0, 1, 2].map(() => new Float64Array(quante + 1)) as [
    Float64Array,
    Float64Array,
    Float64Array,
  ];
  const quadrati = new Float64Array(quante);
  const conta = new Uint16Array(quante);
  for (let k = 0; k < n; k++) {
    const t = ((k + 0.5) * lungo) / n;
    const [x0, y0] = [p.x + t * ux, p.y + t * uy];
    for (let d = -z; d <= z; d++) {
      const x = Math.round(x0 - d * uy);
      const y = Math.round(y0 + d * ux);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const [i, j] = [y * w + x, d + z];
      const l = luce[i] ?? 0;
      conta[j] = (conta[j] ?? 0) + 1;
      sl[j + 1] = (sl[j + 1] ?? 0) + l;
      sr[j + 1] = (sr[j + 1] ?? 0) + (rosso[i] ?? 0);
      sb[j + 1] = (sb[j + 1] ?? 0) + (blu[i] ?? 0);
      quadrati[j] = (quadrati[j] ?? 0) + l * l;
    }
  }
  // Vicino al bordo della foto una parte delle strisce è fuori.
  const visibile = (j: number) => (conta[j] ?? 0) >= 0.6 * n;
  let [prima, ultima] = [0, quante - 1];
  while (prima < quante && !visibile(prima)) prima++;
  while (ultima >= 0 && !visibile(ultima)) ultima--;
  // Quanto la luce cambia lungo la striscia: sotto questa incertezza un salto non dice nulla.
  const varia = new Float64Array(quante);
  for (let j = 0; j < quante; j++) {
    const c = conta[j] || 1;
    varia[j] = (quadrati[j] ?? 0) / c - ((sl[j + 1] ?? 0) / c) ** 2;
    // Da somme a somme progressive delle medie, per avere subito la media di più strisce.
    for (const s of [sl, sr, sb]) s[j + 1] = (s[j] ?? 0) + (s[j + 1] ?? 0) / c;
  }
  const salto = (a0: number, a1: number, b0: number, b1: number) => {
    let somma = 0;
    for (const s of [sl, sr, sb]) {
      const a = ((s[a1 + 1] ?? 0) - (s[a0] ?? 0)) / (a1 - a0 + 1);
      const b = ((s[b1 + 1] ?? 0) - (s[b0] ?? 0)) / (b1 - b0 + 1);
      somma += (b - a) * (b - a);
    }
    return Math.sqrt(somma);
  };
  let [migliore, visti] = [0, 0];
  for (let d = -gioco; d <= gioco; d++) {
    const j = d + z;
    if (j - 2 < prima || j + 2 > ultima) continue;
    visti++;
    const vicino = salto(j - 2, j - 1, j + 1, j + 2);
    const [a0, b1] = [Math.max(prima, j - LONTANO), Math.min(ultima, j + LONTANO)];
    const lontano = a0 <= j - 6 && b1 >= j + 6 ? salto(a0, j - 4, j + 4, b1) : vicino;
    const incerto = Math.sqrt(Math.max(0, (varia[j - 2] ?? 0) + (varia[j + 2] ?? 0)) / n);
    const forza = Math.min(1, Math.max(0, vicino - 1.2 * incerto) / NETTO);
    const nitidezza = Math.min(1, vicino / Math.max(1, 0.75 * Math.max(vicino, lontano)));
    const [sfumato, nitido] = NITIDO;
    const peso =
      nitidezza < sfumato
        ? (0.25 * nitidezza) / sfumato
        : 0.25 + 0.75 * rampa(nitidezza, sfumato, nitido);
    migliore = Math.max(migliore, forza * peso * (1 - (0.12 * Math.abs(d)) / gioco));
  }
  return visti < gioco ? Math.max(migliore, IGNOTO) : migliore;
}

function guarda(mappa: Mappa, retta: Retta, sdraiata: boolean): Vista {
  const lunga = sdraiata ? mappa.w : mappa.h;
  const punto = (k: number): Punto => {
    const y = (k * lunga) / PEZZI;
    const x = retta.a + retta.m * (y - lunga / 2);
    return sdraiata ? { x: y, y: x } : { x, y };
  };
  const somma = new Float32Array(PEZZI + 1);
  for (let k = 0; k < PEZZI; k++) {
    somma[k + 1] = (somma[k] ?? 0) + bordo(mappa, punto(k), punto(k + 1), 4);
  }
  return { ...retta, somma };
}

/** Quanto si vede in media una retta tra due punti, da 0 a 1 in parti della foto. */
function tra({ somma }: Vista, da: number, a: number): number {
  const fino = (t: number) => {
    const u = Math.min(PEZZI, Math.max(0, t * PEZZI));
    const i = Math.min(PEZZI - 1, Math.floor(u));
    return (somma[i] ?? 0) + ((somma[i + 1] ?? 0) - (somma[i] ?? 0)) * (u - i);
  };
  const lungo = Math.max(1e-3, (Math.min(1, a) - Math.max(0, da)) * PEZZI);
  return (fino(a) - fino(da)) / lungo;
}

/** Oltre 0,7 un lato è un lato: di più conta poco. */
const pieno = (x: number) => (x < 0.7 ? (0.9 * x) / 0.7 : 0.9 + (x - 0.7) / 3);

/** Un voto da quattro lati, le loro otto estremità e l'area, tutto da 0 a 1. */
function vota(lati: number[], estremi: number[], area: number): number {
  const media = (valori: number[]) => valori.reduce((s, v) => s + pieno(v), 0) / valori.length;
  const [peggiore = 0, seconda = 0] = estremi.toSorted((a, b) => a - b);
  return (
    media(lati) +
    0.8 * pieno(Math.min(...lati)) +
    0.8 * media(estremi) +
    0.8 * media([peggiore, seconda]) +
    2 * Math.sqrt(area)
  );
}

const areaDi = ([a, b, c, d]: Punto[]): number =>
  a && b && c && d ? Math.abs((c.x - a.x) * (d.y - b.y) - (d.x - b.x) * (c.y - a.y)) / 2 : 0;

/** Quanti lati stanno sul bordo della foto: lì il libro continua fuori. */
const latiFuori = (punti: Punto[], w: number, h: number): number =>
  punti.filter((p, i) => {
    const q = punti[(i + 1) % 4] ?? p;
    const [sinistra, sopra] = [Math.max(p.x, q.x), Math.max(p.y, q.y)];
    const [destra, sotto] = [w - 1 - Math.min(p.x, q.x), h - 1 - Math.min(p.y, q.y)];
    return Math.min(sinistra, sopra, destra, sotto) < 2;
  }).length;

/** I riquadri con il voto più alto, giudicati alla svelta e tutti un po' diversi tra loro. */
function promettenti(verticali: Vista[], orizzontali: Vista[], w: number, h: number): Riquadro[] {
  const candidati: Riquadro[] = [];
  for (const [sinistra, destra] of coppie(verticali, w * 0.25)) {
    for (const [sopra, sotto] of coppie(orizzontali, h * 0.25)) {
      const punti = [
        incrocio(sinistra, sopra, w, h),
        incrocio(destra, sopra, w, h),
        incrocio(destra, sotto, w, h),
        incrocio(sinistra, sotto, w, h),
      ] as const;
      if (!plausibile(punti, w, h)) continue;
      const [as, ad, bd, bs] = punti;
      const tratti = [
        [sopra, as.x / w, ad.x / w],
        [destra, ad.y / h, bd.y / h],
        [sotto, bs.x / w, bd.x / w],
        [sinistra, as.y / h, bs.y / h],
      ] as const;
      const lati = tratti.map(([vista, da, a]) => tra(vista, da, a));
      if (Math.min(...lati) < 0.3) continue;
      const estremi = tratti.flatMap(([vista, da, a]) => [
        mediaVicino((t) => tra(vista, da, da + t * (a - da))),
        mediaVicino((t) => tra(vista, a - t * (a - da), a)),
      ]);
      const orli = tratti.filter(([vista]) => vista.orlo).length;
      const voto = vota(lati, estremi, areaDi([...punti]) / (w * h)) - 0.4 * orli;
      candidati.push({ punti: [...punti], voto });
    }
  }
  const scelti: Riquadro[] = [];
  const vicini = 0.008 * Math.max(w, h);
  for (const candidato of candidati.sort((a, b) => b.voto - a.voto)) {
    if (scelti.length >= PROVATI) break;
    if (!scelti.some(({ punti }) => distanza(punti, candidato.punti) < vicini)) {
      scelti.push(candidato);
    }
  }
  return scelti;
}

const mediaVicino = (valore: (t: number) => number) =>
  VICINO.reduce((somma, t) => somma + valore(t), 0) / VICINO.length;

/** Di quanto sono lontani i due angoli più diversi. */
const distanza = (a: Punto[], b: Punto[]) =>
  Math.max(...a.map((p, i) => Math.hypot(p.x - (b[i]?.x ?? 0), p.y - (b[i]?.y ?? 0))));

function* coppie(trovate: Vista[], minima: number): Generator<[Vista, Vista]> {
  for (const prima of trovate) {
    for (const seconda of trovate) if (seconda.a - prima.a > minima) yield [prima, seconda];
  }
}

function incrocio(verticale: Retta, orizzontale: Retta, w: number, h: number): Punto {
  // x = a + m(y - h/2), y = b + n(x - w/2)
  const { a, m } = verticale;
  const { a: b, m: n } = orizzontale;
  const y = (b + n * (a - (m * h) / 2 - w / 2)) / (1 - m * n);
  return { x: a + m * (y - h / 2), y };
}

function plausibile(punti: readonly Punto[], w: number, h: number): boolean {
  for (const { x, y } of punti) {
    if (x < -0.02 * w || x > 1.02 * w || y < -0.02 * h || y > 1.02 * h) return false;
  }
  const lato = (i: number) => {
    const [p, q] = [punti[i], punti[(i + 1) % 4]];
    return p && q ? Math.hypot(q.x - p.x, q.y - p.y) : 0;
  };
  const [sopra, destra, sotto, sinistra] = [lato(0), lato(1), lato(2), lato(3)];
  const simili = (a: number, b: number) => Math.min(a, b) / Math.max(a, b) > 0.72;
  if (!simili(sopra, sotto) || !simili(destra, sinistra)) return false;
  const [largo, alto] = [(sopra + sotto) / 2, (destra + sinistra) / 2];
  // Dai libri quadrati a quelli stretti e alti, anche fotografati di traverso.
  return Math.min(largo, alto) / Math.max(largo, alto) > 0.45 && largo * alto > 0.2 * w * h;
}

/**
 * Sposta ogni angolo dove si incrociano i due bordi vicino a lui. Un libro è un po' curvo: si guarda
 * solo il `tratto` di lato vicino all'angolo.
 */
function accosta(mappa: Mappa, punti: Punto[], raggio: number, tratto: number): Punto[] {
  return punti.map((p, i) => {
    const [prima, dopo] = [punti[(i + 3) % 4], punti[(i + 1) % 4]];
    if (!prima || !dopo) return p;
    const nuovo = incontro(
      bordoVicino(mappa, p, prima, raggio, tratto) ?? [p, prima],
      bordoVicino(mappa, p, dopo, raggio, tratto) ?? [p, dopo],
    );
    return nuovo && Math.hypot(nuovo.x - p.x, nuovo.y - p.y) <= 1.6 * raggio ? nuovo : p;
  });
}

/** La retta più continua, non la più marcata, accanto al lato da `p` a `q` e vicino a `p`. */
function bordoVicino(
  { canali, w, h }: Mappa,
  p: Punto,
  q: Punto,
  raggio: number,
  tratto: number,
): [Punto, Punto] | null {
  const lato = Math.hypot(q.x - p.x, q.y - p.y);
  const [ux, uy] = [(q.x - p.x) / lato, (q.y - p.y) / lato];
  const quanti = 14;
  const gioco = Math.ceil(raggio);
  const z = gioco + 2;
  const lungo = tratto * lato;
  // Per ogni pezzo del lato, quanto è marcato il salto a ogni distanza dal lato.
  const pezzi = Array.from({ length: quanti }, (_, k) => {
    const inizio = 0.02 * lato + ((lungo - 0.02 * lato) * k) / quanti;
    const largo = (lungo - 0.02 * lato) / quanti;
    const n = Math.max(4, Math.round(largo));
    const salti = new Float32Array(2 * z + 1);
    for (const canale of canali) {
      const medie = new Float32Array(2 * z + 1);
      for (let j = 0; j < n; j++) {
        const t = inizio + ((j + 0.5) * largo) / n;
        for (let d = -z; d <= z; d++) {
          const x = Math.min(w - 1, Math.max(0, Math.round(p.x + t * ux - d * uy)));
          const y = Math.min(h - 1, Math.max(0, Math.round(p.y + t * uy + d * ux)));
          medie[d + z] = (medie[d + z] ?? 0) + (canale[y * w + x] ?? 0) / n;
        }
      }
      for (let d = 1; d < 2 * z; d++) {
        salti[d] = (salti[d] ?? 0) + ((medie[d + 1] ?? 0) - (medie[d - 1] ?? 0)) ** 2;
      }
    }
    return { t: inizio + largo / 2, salti: salti.map(Math.sqrt) };
  });
  // Si provano tutte le rette lì accanto. Ogni pezzo conta al massimo uno.
  let migliore = { voto: 0, da: 0, a: 0 };
  for (let da = -gioco; da <= gioco; da++) {
    for (let a = -gioco; a <= gioco; a++) {
      let voto = 0;
      for (const { t, salti } of pezzi) {
        voto += Math.min(1, (salti[Math.round(da + ((a - da) * t) / lungo) + z] ?? 0) / 12);
      }
      voto *= 1 - (0.15 * (Math.abs(da) + Math.abs(a))) / (2 * gioco);
      if (voto > migliore.voto) migliore = { voto, da, a };
    }
  }
  if (migliore.voto < 0.2 * quanti) return null;
  const { da, a } = migliore;
  const trovati = pezzi.flatMap(({ t, salti }) => {
    const centro = Math.round(da + ((a - da) * t) / lungo);
    let [d, peso] = [0, 0];
    for (let e = Math.max(-gioco, centro - 2); e <= Math.min(gioco, centro + 2); e++) {
      const forza = salti[e + z] ?? 0;
      if (forza > peso) [d, peso] = [e, forza];
    }
    if (peso < 1.5) return [];
    // Tra un pixel e l'altro: il vertice della parabola per i tre valori più alti.
    const [prima, dopo] = [salti[d + z - 1] ?? 0, salti[d + z + 1] ?? 0];
    const curva = prima - 2 * peso + dopo;
    const oltre = curva < 0 ? Math.min(0.5, Math.max(-0.5, (prima - dopo) / 2 / curva)) : 0;
    return [{ t, d: d + oltre, peso: Math.min(25, peso) }];
  });
  let buoni = trovati;
  let retta = { a: 0, b: 0 };
  for (const limite of [2.5, 1.5, 1]) {
    if (buoni.length < 5) return null;
    retta = minimiQuadrati(buoni);
    buoni = trovati.filter(({ t, d }) => Math.abs(d - retta.a - retta.b * t) < limite);
  }
  if (buoni.length < 5) return null;
  const punto = (t: number): Punto => {
    const d = retta.a + retta.b * t;
    return { x: p.x + t * ux - d * uy, y: p.y + t * uy + d * ux };
  };
  return [punto(0), punto(lungo)];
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

/** Il voto vero, misurato sul riquadro già accostato ai bordi. */
function giudica(mappa: Mappa, punti: Punto[]): Giudicato {
  const lati: number[] = [];
  const estremi: number[] = [];
  /** Per ogni lato, quanto prosegue oltre il suo primo angolo e oltre il secondo. */
  const oltre: [number, number][] = [];
  const lungo = Math.max(mappa.w, mappa.h);
  for (const [i, p] of punti.entries()) {
    const q = punti[(i + 1) % 4] ?? p;
    let somma = 0;
    for (let k = 0; k < 10; k++) {
      const da = 0.03 + 0.094 * k;
      somma += bordo(mappa, lungoLato(p, q, da), lungoLato(p, q, da + 0.094), 2);
    }
    lati.push(somma / 10);
    for (const [a, b] of [
      [p, q],
      [q, p],
    ] as const) {
      const inizio = lungoLato(a, b, 0.015);
      estremi.push(mediaVicino((t) => bordo(mappa, inizio, lungoLato(a, b, t), 3)));
    }
    const fuori = lungo / Math.hypot(q.x - p.x, q.y - p.y);
    const prosegue = (a: Punto, b: Punto, verso: 1 | -1) =>
      continua(
        colori(mappa, a, b, 0.85, 0.97, verso),
        colori(mappa, a, b, 1 + 0.008 * fuori, 1 + 0.03 * fuori, verso),
      );
    oltre.push([prosegue(q, p, -1), prosegue(p, q, 1)]);
  }
  // A un angolo vero i bordi finiscono. Se i due lati accanto proseguono, quello in mezzo è una riga
  // stampata; se ne prosegue uno solo può essere un caso.
  const chiuso = Math.max(
    ...oltre.map((_, i) => Math.min(oltre[(i + 3) % 4]?.[1] ?? 0, oltre[(i + 1) % 4]?.[0] ?? 0)),
  );
  const penalita = chiuso + 0.2 * Math.max(...oltre.flat());
  const voto = vota(lati, estremi, areaDi(punti) / (mappa.w * mappa.h)) - penalita;
  return { punti, voto, lato: Math.min(...lati), angolo: Math.min(...estremi) };
}

interface Colori {
  dentro: number[];
  fuori: number[];
}

/** I colori ai due lati di un pezzo della retta da `p` a `q`. `verso` dice da che parte sta il libro. */
function colori(
  { canali, w, h }: Mappa,
  p: Punto,
  q: Punto,
  da: number,
  a: number,
  verso: 1 | -1,
): Colori | null {
  const lungo = Math.hypot(q.x - p.x, q.y - p.y);
  const [nx, ny] = [(-verso * (q.y - p.y)) / lungo, (verso * (q.x - p.x)) / lungo];
  const quanti = 12;
  const media = (lato: 1 | -1): number[] | null => {
    const somme = [0, 0, 0];
    let visti = 0;
    for (let k = 0; k < quanti; k++) {
      const c = lungoLato(p, q, da + ((a - da) * (k + 0.5)) / quanti);
      for (let d = 2; d <= 5; d++) {
        const [x, y] = [Math.round(c.x + lato * d * nx), Math.round(c.y + lato * d * ny)];
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        visti++;
        canali.forEach((canale, e) => {
          somme[e] = (somme[e] ?? 0) + (canale[y * w + x] ?? 0);
        });
      }
    }
    return visti < quanti ? null : somme.map((s) => s / visti);
  };
  const [dentro, fuori] = [media(1), media(-1)];
  return dentro && fuori && { dentro, fuori };
}

/** Quanto il bordo visto in `a` continua in `b`: fuori lo stesso tavolo, dentro ancora altro. */
function continua(a: Colori | null, b: Colori | null): number {
  if (!a || !b) return 0;
  const diversi = (x: number[], y: number[]) => Math.hypot(...x.map((v, i) => v - (y[i] ?? 0)));
  const salto = diversi(a.dentro, a.fuori);
  if (salto < NETTO) return 0;
  const ancora = diversi(b.dentro, b.fuori);
  const stessoTavolo = 1 - rampa(diversi(a.fuori, b.fuori) / salto, 0.3, 0.6);
  return rampa(ancora / salto, 0.6, 0.9) * rampa(ancora, 18, 36) * stessoTavolo;
}

/**
 * Se `dentro` sta in `fuori` come una cornice stampata sta nella copertina: da tutti e quattro i lati,
 * e vicino. Un'ombra invece allarga il riquadro da uno o due lati.
 */
function incornicia(fuori: Punto[], dentro: Punto[], lungo: number): boolean {
  return fuori.every((p, i) => {
    const [q, a, b] = [fuori[(i + 1) % 4], dentro[i], dentro[(i + 1) % 4]];
    if (!q || !a || !b) return false;
    const lato = Math.hypot(q.x - p.x, q.y - p.y);
    const dista = (c: Punto) => ((q.x - p.x) * (c.y - p.y) - (q.y - p.y) * (c.x - p.x)) / lato;
    const minima = Math.min(dista(a), dista(b)) / lungo;
    return minima > CORNICE[0] && minima < CORNICE[1];
  });
}

/** Il riquadro di cui questo sarebbe la cornice, se fuori da ogni lato c'è un bordo parallelo. */
function attorno(mappa: Mappa, punti: Punto[]): Punto[] | null {
  const lungo = Math.max(mappa.w, mappa.h);
  const lati: [Punto, Punto][] = [];
  for (const [i, p] of punti.entries()) {
    const q = punti[(i + 1) % 4] ?? p;
    const lato = Math.hypot(q.x - p.x, q.y - p.y);
    const [nx, ny] = [(q.y - p.y) / lato, (p.x - q.x) / lato];
    let migliore = { voto: 0.5, d: 0 };
    for (let d = CORNICE[0] * lungo + 2; d < CORNICE[1] * lungo; d += 3) {
      const fuori = (t: number): Punto => {
        const { x, y } = lungoLato(p, q, t);
        return { x: x + d * nx, y: y + d * ny };
      };
      // A terzi: un disegno che costeggia solo una parte del lato non basta.
      const voto = Math.min(
        ...[0, 1, 2].map((k) => bordo(mappa, fuori(k / 3), fuori((k + 1) / 3), 3)),
      );
      if (voto > migliore.voto) migliore = { voto, d };
    }
    const { d } = migliore;
    if (!d) return null;
    lati.push([
      { x: p.x + d * nx, y: p.y + d * ny },
      { x: q.x + d * nx, y: q.y + d * ny },
    ]);
  }
  const angoli = lati.map((lato, i) => {
    const prima = lati[(i + 3) % 4];
    return prima ? incontro(prima, lato) : null;
  });
  return angoli.every((p) => p !== null) ? angoli : null;
}

function scegli(giudicati: Giudicato[], lungo: number): Giudicato | undefined {
  giudicati.sort((a, b) => b.voto - a.voto);
  let [scelto] = giudicati;
  // La cornice stampata è sempre netta: basta che il bordo intorno si veda abbastanza.
  for (let giro = 0; giro < 3 && scelto; giro++) {
    const { voto, punti } = scelto;
    const copertina = giudicati.find(
      (altro) =>
        altro.voto > voto - 0.6 &&
        altro.lato >= 0.45 &&
        altro.angolo >= 0.4 &&
        incornicia(altro.punti, punti, lungo),
    );
    if (!copertina) break;
    scelto = copertina;
  }
  return scelto;
}
