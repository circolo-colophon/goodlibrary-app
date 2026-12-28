import { annoPlausibile } from '../dominio/date';
import { perConfronto, somiglianza } from '../dominio/normalizza';

const UNITA = ['', 'un', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove'];
const PRIMI = 'prima seconda terza quarta quinta sesta settima ottava nona decima'.split(' ');
const DIECI =
  'undicesima dodicesima tredicesima quattordicesima quindicesima sedicesima diciassettesima diciottesima diciannovesima'.split(
    ' ',
  );
const DECINE = ['venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta'];

/** `prima` → 1 ... `ottantanovesima` → 89. Solo al femminile: si parla di edizioni e ristampe. */
const ORDINALI = new Map<string, number>();
for (const [i, parola] of [...PRIMI, ...DIECI].entries()) ORDINALI.set(parola, i + 1);
for (const [i, decina] of DECINE.entries()) {
  const radice = decina.slice(0, -1);
  ORDINALI.set(`${radice}esima`, (i + 2) * 10);
  for (let u = 1; u <= 9; u++) {
    const unita = UNITA[u] ?? '';
    // ventunesima, ventottesima; ventitreesima, ventiseiesima; ventiduesima, trentaquattresima.
    const inizio = u === 1 || u === 8 ? radice : decina;
    const coda = u === 3 || u === 6 ? unita : u === 1 ? unita : unita.slice(0, -1);
    ORDINALI.set(`${inizio}${coda}esima`, (i + 2) * 10 + u);
  }
}

const VALORI: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };

export function daRomano(testo: string): number | null {
  if (!/^(?=[IVXLC])(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(testo)) return null;
  let totale = 0;
  for (let i = 0; i < testo.length; i++) {
    const valore = VALORI[testo[i] ?? ''] ?? 0;
    totale += valore < (VALORI[testo[i + 1] ?? ''] ?? 0) ? -valore : valore;
  }
  return totale;
}

export interface Ordinale {
  numero: number;
  /** Falso se la parola somiglia a un ordinale ma non lo è: `tricesima`. */
  esatto: boolean;
}

/**
 * `Quinta`, `5ª`, `5a`, `5^`, `V`, `Va` → 5. I numeri in lettere valgono solo se esatti: per una
 * parola sbagliata si propone l'ordinale più vicino, segnandolo.
 */
export function leggiOrdinale(parola: string, minimo = 0.75): Ordinale | null {
  const pulita = parola.trim().replace(/[.,:;]$/, '');
  const arabo = /^(\d{1,3})\s?[ªºa°^]?$/i.exec(pulita);
  if (arabo) {
    const numero = Number(arabo[1]);
    return numero > 0 ? { numero, esatto: true } : null;
  }
  // `1a` letto come `la` o `Ia`.
  if (/^[Il][aª]$/.test(pulita)) return { numero: 1, esatto: true };
  const romano = daRomano(pulita.replace(/[ªºa°^]$/, ''));
  if (romano) return { numero: romano, esatto: true };
  const lettere = perConfronto(pulita);
  const numero = ORDINALI.get(lettere);
  if (numero) return { numero, esatto: true };
  if (lettere.length < 6) return null;
  let vicino = { quanto: 0, numero: 0 };
  for (const [ordinale, n] of ORDINALI) {
    const quanto = somiglianza(lettere, ordinale);
    if (quanto > vicino.quanto) vicino = { quanto, numero: n };
  }
  return vicino.quanto >= minimo ? { numero: vicino.numero, esatto: false } : null;
}

export interface Tiratura {
  numero: number | null;
  numeroCerto: boolean;
  anno: number | null;
}

/** In una riga di soli numeri l'OCR scambia le cifre con le lettere: `II` per `11`. */
function cifre(parola: string): number | null {
  if (!/^[\dIlOo|]{1,4}$/.test(parola) || !/[\dIl|]/.test(parola)) return null;
  return Number(parola.replace(/[Il|]/g, '1').replace(/[Oo]/g, '0'));
}

export function soloNumeri(testo: string): number[] | null {
  const parole = testo
    .trim()
    .split(/[\s.,;:·•–-]+/)
    .filter(Boolean);
  const numeri = parole.map(cifre);
  if (!numeri.length || !/\d/.test(testo)) return null;
  return numeri.every((n) => n !== null) ? numeri : null;
}

/**
 * Il più basso di una serie di numeri consecutivi, in qualunque ordine (`3 4 5`, `5 4 3`,
 * `4 6 7 5 3`). Un solo numero può essere letto male; se è proprio il più basso, il valore si
 * deduce dagli altri ma non è certo.
 */
function minimoDellaSerie(serie: number[]): { valore: number; certo: boolean } | null {
  const n = serie.length;
  if (n < 2) return null;
  const ordinati = serie.toSorted((a, b) => a - b);
  const primo = ordinati[0] ?? 0;
  if (ordinati.every((v, i) => v === primo + i)) return { valore: primo, certo: true };
  if (n < 4) return null;
  for (const passo of [1, -1]) {
    for (const [i, v] of serie.entries()) {
      const inizio = v - passo * i;
      const giusti = serie.map((x, j) => x === inizio + passo * j);
      if (giusti.filter(Boolean).length < n - 1) continue;
      const valore = passo === 1 ? inizio : inizio - (n - 1);
      return { valore, certo: giusti[passo === 1 ? 0 : n - 1] ?? false };
    }
  }
  return null;
}

/**
 * `5 6 7 8 9   2021 2022 2023` → quinta tiratura, 2021: valgono i numeri più bassi rimasti. Gli
 * anni possono essere scritti con due cifre dopo la serie delle tirature.
 */
export function leggiSequenza(numeri: number[]): Tiratura | null {
  const anni = numeri.filter((n) => n >= 1900 && n < 2100);
  const piccoli = numeri.filter((n) => n < 200);
  if (anni.length + piccoli.length < numeri.length) return null;
  const serie = minimoDellaSerie(piccoli);
  const serieAnni = anni.length === 1 ? { valore: anni[0] ?? 0 } : minimoDellaSerie(anni);
  if (!serie && (anni.length < 3 || piccoli.length)) return null;
  const anno = serieAnni && annoPlausibile(serieAnni.valore) ? serieAnni.valore : null;
  // Lo zero apre alcune serie: `0 1 2 3` è la prima tiratura, che non è una ristampa.
  const numero = serie && serie.valore > 0 ? serie.valore : null;
  if (numero === null && anno === null) return null;
  return { numero, numeroCerto: serie?.certo ?? false, anno };
}

const MESI =
  'gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre';
export const DATA = new RegExp(
  `(?:\\b(${MESI}|genn?|febbr?|mar|apr|mag|giu|lug|ago|sett?|ott|nov|dic)\\.?\\s+(?:del\\s+)?)?(?<![\\d-])(1[5-9]\\d\\d|20\\d\\d)(?![\\d-])`,
  'i',
);

export interface DataLetta {
  anno: number;
  conMese: boolean;
  inizio: number;
}

export function leggiData(testo: string): DataLetta | null {
  const trovata = DATA.exec(testo);
  const anno = Number(trovata?.[2]);
  if (!trovata || !annoPlausibile(anno)) return null;
  return { anno, conMese: Boolean(trovata[1]), inizio: trovata.index };
}

/** Una riga che contiene solo una data: `marzo 2012`, `" ottobre 1959`. */
export function soloData(testo: string): DataLetta | null {
  const data = leggiData(testo);
  return data && !/[\p{L}\d]/u.test(testo.replace(DATA, '')) ? data : null;
}
