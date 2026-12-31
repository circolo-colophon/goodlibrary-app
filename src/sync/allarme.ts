import type { Tabelle } from '../archivio/deposito';
import { z } from '../dominio/zod';

// Chi ha la chiave del circolo può cancellare i file di chiunque, e per l'app sarebbe una
// cancellazione come le altre: toglierebbe i libri anche da qui. Se stanno per sparire troppi libri
// di chi usa il dispositivo, o se la cronologia è stata riscritta, ci si ferma prima di ricevere e si
// chiede. Il segno di «Cancella la mia libreria» non basta a fidarsi: sta nel profilo, e chi ha la
// chiave può scriverlo.

/**
 * Da quanti libri in su si chiede. Uno o due si cancellano, o si uniscono, di continuo e non devono
 * disturbare; dal terzo una domanda di troppo costa un tocco, una di meno può costare i libri.
 */
export const SOGLIA = 3;
/** Le citazioni di un libro solo possono essere tante: da quante in su si chiede anche per quelle. */
export const SOGLIA_CITAZIONI = 10;

const ALLARME = 'allarme';

const schema = z.object({
  io: z.string(),
  /** Il commit che si stava per ricevere. */
  commit: z.string(),
  /** L'ultimo commit visto qui non fa più parte della cronologia. */
  riscritta: z.boolean(),
  /** I miei libri che sparirebbero. */
  libri: z.array(z.string()),
  /** Quelli che resterebbero senza una lettura, una citazione o la copertina o, se è riscritta, cambierebbero. */
  toccati: z.array(z.string()),
  /**
   * `chiedi`: si aspetta una risposta. `toglili`: li ho cancellati io. `tieni`: non sono stato io, è
   * tutto fermo. `rimetti`: si riparte rimandando i miei libri nel circolo.
   */
  scelta: z.enum(['chiedi', 'toglili', 'tieni', 'rimetti']),
});
export type RigaAllarme = z.infer<typeof schema>;
export type Risposta = Exclude<RigaAllarme['scelta'], 'chiedi'>;

export interface Allarme extends RigaAllarme {
  /** Copertine dei miei libri che non sono ancora su questo dispositivo. */
  copertineMancanti: number;
}

type Meta = Pick<Tabelle, 'meta'>;

export async function leggiAllarme(t: Meta, io: string): Promise<RigaAllarme | null> {
  const riga = schema.safeParse((await t.meta.leggi(ALLARME))?.valore).data;
  // Quello di chi usava prima il dispositivo non conta.
  return riga?.io === io ? riga : null;
}

export const scriviAllarme = (t: Meta, valore: RigaAllarme): Promise<void> =>
  t.meta.scrivi({ id: ALLARME, valore });

export async function chiudiAllarme(t: Meta): Promise<void> {
  if (await t.meta.leggi(ALLARME)) await t.meta.elimina(ALLARME);
}
