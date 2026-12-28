/** Riduce un testo a lettere minuscole senza accenti, cifre e trattini: `Perché no?` → `perche-no`. */
export function slug(testo: string): string {
  return testo
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
