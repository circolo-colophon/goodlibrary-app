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
