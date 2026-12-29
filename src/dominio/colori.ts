/**
 * I colori di una copertina ricavati dai suoi pixel: gli stessi pixel danno sempre gli stessi
 * colori. I conti sono in OKLab, dove le distanze somigliano a quelle percepite dall'occhio.
 */
type Terna = [number, number, number];

const lineare = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function inLab([r, g, b]: Terna): Terna {
  const [R, G, B] = [lineare(r / 255), lineare(g / 255), lineare(b / 255)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function inRgb([L, a, b]: Terna): Terna {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const byte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, gamma(Math.max(0, v)))));
  return [
    byte(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    byte(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    byte(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const esa = (c: Terna) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const daEsa = (h: string): Terna => {
  const n = Number.parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const croma = (c: Terna) => Math.hypot(c[1], c[2]);
const distanza = (a: Terna, b: Terna) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function luminanza([r, g, b]: Terna): number {
  return 0.2126 * lineare(r / 255) + 0.7152 * lineare(g / 255) + 0.0722 * lineare(b / 255);
}

/** Rapporto di contrasto WCAG tra due colori `#rrggbb`, da 1 a 21. */
export function contrasto(a: string, b: string): number {
  const [x, y] = [luminanza(daEsa(a)), luminanza(daEsa(b))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Toglie il grigio che la luce di casa lascia su un colore fotografato. */
function rifinisci(c: Terna): Terna {
  const k = croma(c);
  const nuova = k < 0.022 ? k * 0.6 : Math.min(0.17, k * 1.35 + 0.012);
  const f = k ? nuova / k : 0;
  return [Math.min(0.96, Math.max(0.24, c[0])), c[1] * f, c[2] * f];
}

/** Porta i punti più chiari verso il bianco e toglie la dominante gialla delle lampadine. */
function correggiLuce(punti: Terna[]): void {
  const quanti = Math.max(1, Math.floor(punti.length * 0.04));
  const chiari = [...punti].sort((a, b) => b[0] - a[0]).slice(0, quanti);
  const media = (i: 0 | 1 | 2) => chiari.reduce((t, c) => t + c[i], 0) / quanti;
  const [alto, da, db] = [media(0), media(1), media(2)];
  if (!alto) return; // tutta nera
  const guadagno = Math.min(1.35, 0.95 / alto);
  // Una dominante più forte di così è il colore vero della copertina.
  const togli = Math.hypot(da, db) < 0.1 ? 0.8 : 0;
  for (const p of punti) {
    const k = (togli * p[0]) / alto;
    p[1] -= da * k;
    p[2] -= db * k;
    p[0] *= guadagno;
  }
}

/** K-medie con partenza fissa. Restituisce i centri e la parte di punti che spetta a ciascuno. */
function raggruppa(punti: Terna[]): { colore: Terna; peso: number }[] {
  const partenza = punti[Math.floor(punti.length / 2)] ?? [0, 0, 0];
  let centri: Terna[] = [partenza];
  while (centri.length < 7) {
    let lontano = partenza;
    let massima = -1;
    for (let i = 0; i < punti.length; i += 7) {
      const punto = punti[i] ?? partenza;
      const d = Math.min(...centri.map((c) => distanza(c, punto)));
      if (d > massima) {
        massima = d;
        lontano = punto;
      }
    }
    centri.push(lontano);
  }
  let pesi: number[] = [];
  for (let giro = 0; giro < 14; giro++) {
    const somme = centri.map(() => ({ L: 0, a: 0, b: 0, n: 0 }));
    for (const p of punti) {
      let vicino = somme[0];
      let minima = Number.POSITIVE_INFINITY;
      centri.forEach((c, i) => {
        const d = distanza(c, p);
        if (d < minima) {
          minima = d;
          vicino = somme[i];
        }
      });
      if (!vicino) continue;
      vicino.L += p[0];
      vicino.a += p[1];
      vicino.b += p[2];
      vicino.n++;
    }
    centri = centri.map((c, i) => {
      const s = somme[i];
      return s?.n ? [s.L / s.n, s.a / s.n, s.b / s.n] : c;
    });
    pesi = somme.map((s) => s.n / punti.length);
  }
  return centri.map((colore, i) => ({ colore, peso: pesi[i] ?? 0 }));
}

/**
 * Fino a 4 colori `#rrggbb`: il primo è il più esteso, gli altri i più diversi e vivaci. Bastano
 * i pixel della copertina ridotta a circa 96 px di lato, in RGBA o in RGB.
 */
export function coloriDaFoto(pixel: ArrayLike<number>, canali: 3 | 4 = 4): string[] {
  const punti: Terna[] = [];
  for (let i = 0; i + 2 < pixel.length; i += canali) {
    punti.push(inLab([pixel[i] ?? 0, pixel[i + 1] ?? 0, pixel[i + 2] ?? 0]));
  }
  if (!punti.length) return [];
  correggiLuce(punti);
  const gruppi = raggruppa(punti)
    .filter(({ peso }) => peso > 0.004)
    .map(({ colore, peso }) => ({ colore: rifinisci(colore), peso }))
    .sort((a, b) => b.peso - a.peso);
  const scelti = gruppi.splice(0, 1).map(({ colore }) => colore);
  const lontananza = (c: Terna) => Math.min(...scelti.map((s) => distanza(s, c)));
  while (scelti.length < 4 && gruppi.length) {
    const voto = ({ colore, peso }: { colore: Terna; peso: number }) =>
      Math.min(0.35, lontananza(colore)) * (0.35 + 4 * croma(colore)) * peso ** 0.18;
    gruppi.sort((a, b) => voto(b) - voto(a));
    for (const { colore } of gruppi.splice(0, 1)) {
      if (lontananza(colore) > 0.09) scelti.push(colore);
    }
  }
  return scelti.map((c) => esa(inRgb(c)));
}

/** Il colore del testo su quel fondo: chiaro o scuro, con un contrasto di almeno 4,5:1. */
export function inchiostroSu(fondo: string): string {
  const [, a, b] = inLab(daEsa(fondo));
  const tinta = (L: number, estremo: string) => {
    const t = esa(inRgb([L, a * 0.3, b * 0.3]));
    return contrasto(fondo, t) >= 4.5 ? t : estremo;
  };
  const [chiaro, scuro] = [tinta(0.98, '#ffffff'), tinta(0.2, '#000000')];
  return contrasto(fondo, chiaro) >= contrasto(fondo, scuro) ? chiaro : scuro;
}

/** Su un fondo così chiaro il segnalibro bianco sparirebbe. */
export function troppoChiaro(pixel: ArrayLike<number>): boolean {
  let somma = 0;
  const quanti = Math.floor(pixel.length / 4);
  for (let i = 0; i < quanti; i++) {
    const k = i * 4;
    somma += luminanza([pixel[k] ?? 0, pixel[k + 1] ?? 0, pixel[k + 2] ?? 0]);
  }
  return quanti > 0 && 1.05 / (somma / quanti + 0.05) < 1.4;
}
