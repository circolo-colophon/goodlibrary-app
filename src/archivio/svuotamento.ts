import { z } from '../dominio/zod';
import type { Tabelle } from './deposito';

// Chi cancella tutta la propria libreria lascia un segno nel proprio profilo (`svuotata`). Un altro
// suo dispositivo lo riconosce da lì, e invece di rimettere al loro posto i libri con modifiche non
// inviate li tiene sospesi: non partono finché l'utente non decide.

export const SVUOTAMENTO = 'svuotamento';

const schema = z.object({
  io: z.string(),
  /** I segni già trattati su questo dispositivo. */
  viste: z.array(z.string()),
  /** Libri cancellati così: se qualcosa li richiama si chiede, invece di farli tornare. */
  tolti: z.array(z.string()),
  /** In attesa di una decisione. `altrove`: su GitHub il libro c'era ancora. */
  sospesi: z.array(z.object({ id: z.string(), altrove: z.boolean() })),
});
export type Svuotamento = z.infer<typeof schema>;

export async function leggiSvuotamento(t: Pick<Tabelle, 'meta'>, io: string): Promise<Svuotamento> {
  const noto = schema.safeParse((await t.meta.leggi(SVUOTAMENTO))?.valore).data;
  // Chi usava prima il dispositivo non conta.
  return noto?.io === io ? noto : { io, viste: [], tolti: [], sospesi: [] };
}

export const scriviSvuotamento = (t: Pick<Tabelle, 'meta'>, valore: Svuotamento): Promise<void> =>
  t.meta.scrivi({ id: SVUOTAMENTO, valore });

/** I libri su cui decidere. Uno cancellato a mano nel frattempo non aspetta più nulla. */
export async function sospesi(
  t: Pick<Tabelle, 'meta' | 'libri'>,
  io: string,
): Promise<Map<string, { altrove: boolean }>> {
  const trovati = new Map<string, { altrove: boolean }>();
  for (const { id, altrove } of (await leggiSvuotamento(t, io)).sospesi) {
    const riga = await t.libri.leggi(id);
    if (riga && !riga.cancellato) trovati.set(id, { altrove });
  }
  return trovati;
}
