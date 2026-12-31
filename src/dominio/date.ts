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

/** Quanti giorni mancano a una data intera, negativo se è passata. */
export function giorniA(data: string, da: string = oggi()): number {
  return Math.round((Date.parse(data) - Date.parse(da)) / 86_400_000);
}

/** Il giorno che viene `giorni` dopo una data intera. */
export const fraGiorni = (data: string, giorni: number): string =>
  new Date(Date.parse(data) + giorni * 86_400_000).toISOString().slice(0, 10);

const MESE_E_ANNO = new Intl.DateTimeFormat('it', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export const MESI = Array.from({ length: 12 }, (_, mese) =>
  new Intl.DateTimeFormat('it', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, mese)),
);

/** `2026-12-28` → `28 dicembre 2026`, `2026-12` → `dicembre 2026`, `2026` → `2026`. */
export function dataInParole(data: string): string {
  const [anno, mese, giorno] = data.split('-').map(Number);
  if (!anno || !mese) return data;
  const resto = MESE_E_ANNO.format(Date.UTC(anno, mese - 1));
  return giorno ? `${giorno === 1 ? '1º' : giorno} ${resto}` : resto;
}

/** Una data mentre la si scrive: tre campi, di cui il giorno e il mese possono mancare. */
export interface PartiData {
  giorno: string;
  mese: string;
  anno: string;
}

export function dividiData(data: string | null): PartiData {
  const [anno = '', mese = '', giorno = ''] = data?.split('-') ?? [];
  return { anno, mese, giorno: giorno.replace(/^0/, '') };
}

/** La data scritta, `null` se i campi sono tutti vuoti, o che cosa non va. */
export function componiData({ giorno, mese, anno }: PartiData): {
  data: string | null;
  errore: string | null;
} {
  const [g, m, a] = [giorno.trim(), mese.trim(), anno.trim()];
  const sbagliata = (errore: string) => ({ data: null, errore });
  if (!g && !m && !a) return { data: null, errore: null };
  if (!/^\d{4}$/.test(a) || !dataParzialeValida(a)) {
    return sbagliata('Scrivi l’anno con quattro cifre. Giorno e mese possono mancare.');
  }
  if (g && !m) return sbagliata('Se indichi il giorno serve anche il mese.');
  const data = [a, m, g]
    .filter(Boolean)
    .map((parte) => parte.padStart(2, '0'))
    .join('-');
  return dataParzialeValida(data) ? { data, errore: null } : sbagliata('Questo giorno non esiste.');
}
