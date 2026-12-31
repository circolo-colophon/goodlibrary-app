import { ID_LIBRO, LOGIN } from './id';
import type { Libro } from './schemi';
import { eMio } from './stesso';
import { z } from './zod';

// Il file con i numeri di pagina cercati dal Mac (`npm run pagine`), e che cosa se ne può usare.

/** Oltre questi giorni la copia da cui viene non somiglia più alla libreria: il file si rifà. */
export const GIORNI_VALIDO = 30;
/** Un file vero pesa pochi kB, anche con migliaia di libri. */
export const PESO_MASSIMO = 5_000_000;

const pagine = z.number().int().min(1).max(99_999);
const voce = z.object({
  id: z.string().regex(ID_LIBRO),
  /** Com'era nella copia: serve a nominare un libro che non c'è più. */
  titolo: z.string().max(5_000),
  /** L'ultima modifica del libro quando si è fatta la copia: se è un'altra, il libro è cambiato. */
  modificatoIl: z.string().nullable(),
  pagine,
  sicuro: z.boolean(),
  alternative: z.array(pagine).max(50),
  nota: z.string().max(500).nullable(),
});
export type VoceNumeri = z.output<typeof voce>;

const intestazione = z.object({
  formato: z.literal('goodlibrary-numeri-di-pagina'),
  versione: z.number().int().min(1),
});
const file = intestazione.extend({
  di: z.string().regex(LOGIN),
  copiaDel: z.iso.datetime(),
  libri: z
    .array(voce)
    .max(20_000)
    .refine((libri) => new Set(libri.map(({ id }) => id)).size === libri.length),
});
export type FileNumeri = z.output<typeof file>;

const NULLA = 'Non è cambiato nulla.';

/** Legge il file scelto. Se non va bene lancia un errore da mostrare così com'è. */
export function leggiNumeri(testo: string, io: string | null, adesso = new Date()): FileNumeri {
  let grezzo: unknown;
  try {
    grezzo = JSON.parse(testo);
  } catch {
    grezzo = null;
  }
  const testa = intestazione.safeParse(grezzo);
  if (testa.success && testa.data.versione > 1) {
    throw new Error(`Questo file è di una versione più recente: aggiorna l’app. ${NULLA}`);
  }
  const letto = file.safeParse(grezzo);
  if (!letto.success) throw new Error(`Questo non è un file di numeri di pagina. ${NULLA}`);
  if (letto.data.di !== io) throw new Error(`Questo file è di un’altra persona. ${NULLA}`);
  const giorni = (adesso.getTime() - Date.parse(letto.data.copiaDel)) / 86_400_000;
  if (giorni > GIORNI_VALIDO) {
    throw new Error(`Questo file ha più di ${GIORNI_VALIDO} giorni: preparane uno nuovo. ${NULLA}`);
  }
  return letto.data;
}

/** Perché un numero non si può scrivere. `assente`: cancellato, o non è tra i miei libri. */
export type Impedimento = 'assente' | 'cambiato' | 'pieno';

export function impedimento(
  libro: Libro | null | undefined,
  { modificatoIl }: Pick<VoceNumeri, 'modificatoIl'>,
  io: string | null,
): Impedimento | null {
  if (!libro || !eMio(libro, io)) return 'assente';
  if (libro.pagine !== null) return 'pieno';
  return libro.modificatoIl === modificatoIl ? null : 'cambiato';
}

/** Ciò che una persona scrive in una casella; `null` se non è un numero di pagine. */
export function numeroScritto(testo: string): number | null {
  const pulito = testo.trim();
  return /^\d{1,5}$/.test(pulito) && Number(pulito) > 0 ? Number(pulito) : null;
}
