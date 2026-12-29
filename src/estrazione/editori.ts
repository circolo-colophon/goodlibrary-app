import { perConfronto, perConfrontoOcr, somiglianza } from '../dominio/normalizza';
import { z } from '../dominio/zod';
import dati from './editori.json';

const schema = z.array(
  z.strictObject({
    nome: z.string(),
    varianti: z.array(z.string()).default([]),
    /** Collana → altri modi di scriverla. */
    collane: z.record(z.string(), z.array(z.string())).default({}),
    /** Chi può comparire nel © al posto del marchio. */
    gruppo: z.string().optional(),
    /** Ricavato dai campioni controllati: conferma l'editore, non lo decide. */
    isbn: z.string().optional(),
    /** Il nome è una parola comune: vale solo se la riga non contiene altro. */
    ambiguo: z.boolean().default(false),
  }),
);
export type Editore = z.output<typeof schema>[number];
export const EDITORI: Editore[] = schema.parse(dati);

const senzaSpazi = (testo: string) => testo.replaceAll(' ', '');

/** Parole che accompagnano il nome di un editore senza farne parte. */
const CONTORNO =
  /\b(editore|editori|editrice|edizioni|casa|societa|gruppo|editoriale|libri|spa|srl|s p a|s r l|sas|snc|s a s|s n c|in|di|by|per|milano|torino|roma|firenze|bologna|palermo|napoli|venezia|padova|verona|bari|genova|vicenza|cles|trieste|parma|segrate|\d+)\b/g;

interface Forma {
  editore: Editore;
  testo: string;
  parole: number;
}
const FORME: Forma[] = EDITORI.flatMap((editore) =>
  [...new Set([editore.nome, ...editore.varianti].map(perConfronto))].map((testo) => ({
    editore,
    testo,
    parole: testo.split(' ').length,
  })),
).sort((a, b) => b.testo.length - a.testo.length);

export interface EditoreTrovato {
  editore: Editore;
  /** Da 0 a 1: quanto il testo coincide con una forma nota. */
  quanto: number;
  /** La riga non contiene altro che il nome dell'editore e il suo contorno. */
  daSolo: boolean;
}

/**
 * `SE` o `Garzanti` in caratteri da titolo: alcuni editori si chiamano come una parola comune, ma il
 * loro marchio è piccolo o sta in fondo. `massimo` è la riga più grande della pagina.
 */
export const parolaDelTitolo = (
  { editore }: EditoreTrovato,
  riga: { corpo: number; y: number; conPosizione: boolean },
  massimo: number,
): boolean => editore.ambiguo && riga.conPosizione && riga.y < 0.7 && riga.corpo > 0.6 * massimo;

/** L'editore nominato in una riga. A parità vince la forma più lunga: `Einaudi scuola`. */
export function trovaEditore(riga: string): EditoreTrovato | null {
  const testo = perConfronto(riga);
  const compatto = perConfrontoOcr(riga).replaceAll(' ', '');
  let migliore: (EditoreTrovato & { lunghezza: number }) | null = null;
  for (const forma of FORME) {
    const resto = ` ${testo} `.replace(` ${forma.testo} `, '  ');
    const esatto = resto !== ` ${testo} `;
    const daSolo = esatto
      ? !resto.replace(CONTORNO, '').trim()
      : senzaSpazi(perConfrontoOcr(forma.testo)) === compatto;
    let quanto = esatto || daSolo ? 1 : 0;
    if (!quanto && forma.testo.length >= 7 && !forma.editore.ambiguo) {
      const parole = testo.split(' ');
      for (let i = 0; i + forma.parole <= parole.length; i++) {
        const pezzo = parole.slice(i, i + forma.parole).join(' ');
        quanto = Math.max(
          quanto,
          somiglianza(perConfrontoOcr(pezzo), perConfrontoOcr(forma.testo)),
        );
      }
      if (quanto < 0.86) quanto = 0;
    }
    if (!quanto || (forma.editore.ambiguo && !daSolo)) continue;
    if (migliore && migliore.quanto >= quanto) continue;
    migliore = { editore: forma.editore, quanto, daSolo, lunghezza: forma.testo.length };
  }
  return (
    migliore && { editore: migliore.editore, quanto: migliore.quanto, daSolo: migliore.daSolo }
  );
}

export interface CollanaTrovata {
  nome: string;
  /** Numero stampato subito dopo il nome: `La memoria ; 915`. */
  numero: string | null;
}

/** La collana di un editore nominata nel testo; vince la forma più lunga. */
export function trovaCollana(testo: string, editore: Editore): CollanaTrovata | null {
  const pulito = perConfronto(testo);
  const nomi = [editore.nome, ...editore.varianti].map(perConfronto);
  const senzaEditore = nomi.reduce((t, n) => ` ${t} `.replace(` ${n} `, ' ').trim(), pulito);
  const forme = Object.entries(editore.collane)
    .flatMap(([nome, varianti]) =>
      [nome, ...varianti].map((f) => ({ nome, forma: perConfronto(f) })),
    )
    .sort((a, b) => b.forma.length - a.forma.length);
  for (const { nome, forma } of forme) {
    const trovata = new RegExp(`(?:^| )${forma}(?: n| vol)?(?: (\\d{1,4}))?(?= |$)`).exec(pulito);
    if (trovata) return { nome, numero: trovata[1] ?? null };
  }
  for (const { nome, forma } of forme) {
    const unita = senzaSpazi(forma);
    const quasi = new RegExp(`^${unita}(\\d{1,4})?$`).exec(senzaSpazi(senzaEditore));
    if (unita.length >= 8 && quasi) return { nome, numero: quasi[1] ?? null };
  }
  return null;
}

/** Comincia con un editore dell'elenco, purché il nome non sia anche una parola comune. */
export function cominciaConEditore(testo: string): boolean {
  const inizio = `${perConfronto(testo)} `;
  return FORME.some(
    ({ editore, testo: forma }) => !editore.ambiguo && inizio.startsWith(`${forma} `),
  );
}

/**
 * Due collane della stessa linea: un editore le ribattezza, e il colophon conserva il nome
 * vecchio. Vale se il nome di una collana dell'elenco apre entrambe: `Oscar`, `Oscar Classici`.
 */
export function stessaLinea(a: string, b: string, editore: Editore): boolean {
  const [x, y] = [`${perConfronto(a)} `, `${perConfronto(b)} `];
  return Object.keys(editore.collane)
    .map((nome) => `${perConfronto(nome)} `)
    .some((nome) => x.startsWith(nome) && y.startsWith(nome));
}

/** Riga che dichiara un editore anche se non è nell'elenco: `Edizioni Inventate`. */
export function sembraEditore(testo: string): boolean {
  return /\b(edizioni|editore|editori|editrice|editoriale|libri|press|s\.?\s?r\.?\s?l|s\.?\s?p\.?\s?a|s\.?\s?a\.?\s?s|s\.?\s?n\.?\s?c)\b/i.test(
    testo,
  );
}

const CITTA =
  /^(?:milano|torino|roma|firenze|bologna|palermo|napoli|venezia|padova|verona|bari|genova|vicenza|trieste|parma|segrate|pisa|lecce|catania|cagliari|perugia|modena|mantova|bergamo|brescia|ravenna|rimini|siena|lucca|ancona|pescara|salerno|udine|trento|bolzano|treviso|como|pavia|novara|ferrara|messina|cosenza|sassari|nuoro|urbino|macerata|cava de' tirreni)$/i;

export const soloCitta = (testo: string) =>
  testo
    .split(/\s*[-–—,/•·]\s*|\s+/)
    .filter((p) => p && !/^\d{4}$/.test(p))
    .every((p) => CITTA.test(p));

/** `Edizioni Inventate s.r.l., Padova` → `Edizioni Inventate`. */
export function nomeEditore(testo: string): string {
  const parti = testo
    .replace(/\bs\.?\s?(?:r\.?\s?l|p\.?\s?a|a\.?\s?s|n\.?\s?c)\b\.?/gi, '')
    .replace(/\b(?:1[89]|20)\d\d\b/g, '')
    .split(/\s*[,•·]\s*|\s+[-–—/]\s+|\s+(?=via\b)/i)
    .map((p) => p.trim())
    .filter(Boolean);
  while (parti.length > 1 && soloCitta(parti.at(-1) ?? '')) parti.pop();
  const parole = (parti[0] ?? '').split(' ');
  while (parole.length > 1 && CITTA.test(parole.at(-1) ?? '')) parole.pop();
  return parole.join(' ').replace(/^[\s.,"-]+|[\s.,"-]+$/g, '');
}
