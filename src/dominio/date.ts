const DATA_PARZIALE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

export const ANNO_MINIMO = 1450;

/** Un colophon può portare l'anno successivo: i libri di dicembre escono spesso già datati. */
export function annoPlausibile(anno: number): boolean {
  return Number.isInteger(anno) && anno >= ANNO_MINIMO && anno <= new Date().getFullYear() + 1;
}

/** Accetta `2026`, `2026-12` e `2026-12-28`, solo se esistono nel calendario. */
export function dataParzialeValida(testo: string): boolean {
  const parti = DATA_PARZIALE.exec(testo);
  if (!parti) return false;
  const [anno, mese, giorno] = [Number(parti[1]), Number(parti[2] ?? 1), Number(parti[3] ?? 1)];
  if (!annoPlausibile(anno) || mese < 1 || mese > 12 || giorno < 1) return false;
  return giorno <= new Date(Date.UTC(anno, mese, 0)).getUTCDate();
}

/**
 * Confronta due date valide fin dove entrambe sono note: `2026` e `2026-12-20` risultano
 * pari (0), perché la prima non dice se viene prima o dopo.
 */
export function confrontaDate(a: string, b: string): -1 | 0 | 1 {
  const comune = Math.min(a.length, b.length);
  const [x, y] = [a.slice(0, comune), b.slice(0, comune)];
  if (x === y) return 0;
  return x < y ? -1 : 1;
}

/** Istante in UTC senza millisecondi, es. `2026-12-28T19:10:00Z`. */
export function istante(quando: Date = new Date()): string {
  return quando.toISOString().replace(/\.\d+Z$/, 'Z');
}

/** Il giorno di oggi dove si trova l'utente: `istante` a mezzanotte e mezza darebbe ieri. */
export function oggi(quando: Date = new Date()): string {
  const due = (n: number) => String(n).padStart(2, '0');
  return `${quando.getFullYear()}-${due(quando.getMonth() + 1)}-${due(quando.getDate())}`;
}
