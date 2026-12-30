import { perConfrontoOcr, somiglianza } from './normalizza';

// Titoli e nomi come insiemi di parole, ognuna con il suo peso. Lo usano sia `ritrova.ts`, per una
// copertina appena letta, sia `confronta.ts`, per due libri già salvati.

/** Parole che ci sono in quasi tutti i titoli: contano poco. */
export const COMUNI = new Set(
  (
    'il lo la i gli le l un uno una di a da in con su per tra fra e ed o d del dello della dei degli ' +
    'delle al allo alla ai agli alle dal dalla nel nello nella nei nelle sul sullo sulla sui che non'
  )
    .split(' ')
    .map(perConfrontoOcr),
);
export const peso = (parola: string) =>
  COMUNI.has(parola) ? 0.5 : /\d/.test(parola) ? 6 : Math.min(8, Math.max(2, parola.length));
export const paroleDi = (...testi: (string | null | undefined)[]): string[] =>
  testi.flatMap((testo) => perConfrontoOcr(testo ?? '').split(' ')).filter(Boolean);

/** Quanto due parole diverse possono essere la stessa, da 0 a 1. */
type Simile = (a: string, b: string) => number;

/** Il credito di due parole che si somigliano per `simile`, se sono abbastanza vicine. */
function vicine(a: string, b: string, minimo: number): number {
  if (Math.min(a.length, b.length) / Math.max(a.length, b.length) < minimo) return 0;
  const simile = somiglianza(a, b);
  return simile >= minimo ? (simile - 0.4) / 0.6 : 0;
}

/** Una delle due è appena uscita dall'OCR: può avere più lettere sbagliate. */
const unaLettura: Simile = (a, b) => vicine(a, b, 0.7);

/** Lettere che l'OCR confonde, oltre a quelle che `perConfrontoOcr` ha già reso uguali. */
const CONFUSE = new Set([
  'ce',
  'co',
  'ef',
  'ft',
  'hn',
  'nu',
  'uv',
  'bh',
  'lt',
  'gq',
  'pr',
  'mn',
  'fp',
  'cg',
  'z2',
  'b8',
]);
const VOCALE = /[aeioul]/; // `perConfrontoOcr` scrive `l` anche le `i`

/**
 * Tutte e due sono in libri già controllati: gli errori sono pochi, e `sale` e `sole`, o `guardiano`
 * e `guardiana`, sono parole diverse.
 */
export const traSalvate: Simile = (a, b) => {
  const [x, y] = [a.at(-1) ?? '', b.at(-1) ?? ''];
  if (a.slice(0, -1) === b.slice(0, -1) && VOCALE.test(x) && VOCALE.test(y)) return 0;
  if (Math.max(a.length, b.length) >= 7) return vicine(a, b, 0.8);
  if (a.length !== b.length) return 0;
  const diverse = [...a].flatMap((c, i) => (c === b[i] ? [] : [[c, b[i]].sort().join('')]));
  return diverse.length === 1 && CONFUSE.has(diverse[0] ?? '') ? 0.7 : 0;
};

/** Parole tra cui cercarne altre, ricordando quelle già cercate: nei titoli si ripetono. */
export class Parole {
  readonly #tutte: Set<string>;
  readonly #attaccate: string;
  readonly #gia = new Map<string, number>();
  readonly #simile: Simile;

  constructor(parole: string[], simile: Simile = unaLettura) {
    this.#simile = simile;
    this.#tutte = new Set(parole);
    this.#attaccate = parole.join('');
  }

  /** Quanto bene c'è una parola, da 0 a 1, con qualche lettera sbagliata o attaccata ad altre. */
  credito(parola: string): number {
    if (this.#tutte.has(parola)) return 1;
    // Un numero sbagliato di una cifra è un altro numero.
    if (/\d/.test(parola) || parola.length < 3) return 0;
    let migliore = this.#gia.get(parola);
    if (migliore !== undefined) return migliore;
    migliore = parola.length >= 5 && this.#attaccate.includes(parola) ? 0.95 : 0;
    for (const altra of this.#tutte) {
      if (migliore >= 0.95) break;
      migliore = Math.max(migliore, this.#simile(parola, altra));
    }
    this.#gia.set(parola, migliore);
    return migliore;
  }

  /** Quanta parte di queste parole c'è, contando di più quelle lunghe. */
  copre(parole: string[]): number {
    let [presenti, totale] = [0, 0];
    for (const parola of parole) {
      totale += peso(parola);
      presenti += peso(parola) * this.credito(parola);
    }
    return totale ? presenti / totale : 0;
  }
}
