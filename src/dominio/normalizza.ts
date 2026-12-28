/** Riduce un testo a lettere minuscole senza accenti, cifre e trattini: `Perché no?` → `perche-no`. */
export function slug(testo: string): string {
  return testo
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Lettere che la scomposizione Unicode non separa dal loro segno. */
const SPECIALI: Record<string, string> = { ł: 'l', ø: 'o', đ: 'd', ß: 'ss', æ: 'ae', œ: 'oe' };

/** Minuscole, senza accenti né punteggiatura, spazi unici: `L’Età` e `L'ETA` diventano `l eta`. */
export function perConfronto(testo: string): string {
  return testo
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[łøđßæœ]/g, (lettera) => SPECIALI[lettera] ?? lettera)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Quanto bene `cercato` compare dentro `testo`, da 0 a 1: una distanza di Levenshtein che non
 * conta ciò che precede e ciò che segue. Entrambi vanno prima normalizzati.
 */
export function somiglianzaParziale(cercato: string, testo: string): number {
  if (!cercato) return 0;
  let prima = new Uint16Array(testo.length + 1);
  for (let i = 1; i <= cercato.length; i++) {
    const ora = new Uint16Array(testo.length + 1);
    ora[0] = i;
    for (let j = 1; j <= testo.length; j++) {
      const cambio = (prima[j - 1] ?? 0) + (cercato[i - 1] === testo[j - 1] ? 0 : 1);
      ora[j] = Math.min(cambio, (prima[j] ?? 0) + 1, (ora[j - 1] ?? 0) + 1);
    }
    prima = ora;
  }
  return Math.max(0, 1 - Math.min(...prima) / cercato.length);
}

/** Lettere che l'OCR scambia tra loro: ogni gruppo si riduce a un solo segno. */
const SCAMBI: [RegExp, string][] = [
  [/rn/g, 'm'],
  [/0/g, 'o'],
  [/[1i|]/g, 'l'],
  [/5/g, 's'],
];

/**
 * Come `perConfronto`, ma considera uguali i segni che l'OCR confonde (`0/O`, `1/l/I`, `rn/m`,
 * `5/S`). Solo per confrontare: il risultato non va mai mostrato.
 */
export function perConfrontoOcr(testo: string): string {
  return SCAMBI.reduce((t, [da, a]) => t.replace(da, a), perConfronto(testo.replace(/\|/g, 'l')));
}

/** Somiglianza tra due testi interi, da 0 a 1 (Levenshtein diviso la lunghezza maggiore). */
export function somiglianza(a: string, b: string): number {
  if (a === b) return 1;
  let prima = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const ora = [i];
    for (let j = 1; j <= b.length; j++) {
      const cambio = (prima[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      ora[j] = Math.min(cambio, (prima[j] ?? 0) + 1, (ora[j - 1] ?? 0) + 1);
    }
    prima = ora;
  }
  return 1 - (prima[b.length] ?? 0) / Math.max(a.length, b.length);
}

/** Parole in comune, senza contare ordine e ripetizioni, da 0 a 1 (indice di Dice). */
export function somiglianzaParole(a: string, b: string): number {
  const [x, y] = [a, b].map((t) => new Set(perConfronto(t).split(' ').filter(Boolean)));
  if (!x?.size || !y?.size) return 0;
  return (2 * [...x].filter((parola) => y.has(parola)).length) / (x.size + y.size);
}

export function tuttoMaiuscolo(testo: string): boolean {
  return /\p{Lu}/u.test(testo) && !/\p{Ll}/u.test(testo);
}

/**
 * `IL FARO DI ANNA` → `Il faro di Anna`: maiuscola solo all'inizio e nelle parole di `nomi`, che
 * sono quelle viste altrove in forma mista. Un testo già in forma mista resta com'è.
 */
export function minuscoloDaTitolo(testo: string, nomi: Iterable<string> = []): string {
  if (!tuttoMaiuscolo(testo)) return testo;
  const forme = new Map([...nomi].map((nome) => [nome.toLowerCase(), nome]));
  return testo
    .toLowerCase()
    .replace(/[\p{L}\p{M}]+/gu, (parola) => forme.get(parola) ?? parola)
    .replace(/\p{L}/u, (lettera) => lettera.toUpperCase());
}
