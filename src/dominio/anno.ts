import { annoDi, type Finita } from './diario';
import type { Lettura, Libro } from './schemi';
import { z } from './zod';

// «Il tuo anno in libri»: quali libri ci vanno, qual è il preferito e quando proporlo.

/** Un libro finito in un certo anno. Se lo si è riletto conta una volta sola. */
export interface LibroDellAnno {
  libro: Libro;
  /** Dato in quell'anno: l'ultimo, se le letture sono più d'una. */
  voto: number | null;
}

/** Dal finito più di recente. `finite` è ciò che dà `lettureFinite`, nello stesso ordine. */
export function libriDellAnno(finite: Finita[], anno: number): LibroDellAnno[] {
  const perId = new Map<string, LibroDellAnno>();
  for (const finita of finite) {
    if (annoDi(finita) !== anno) continue;
    const { libro, lettura } = finita;
    const gia = perId.get(libro.id);
    if (gia) gia.voto ??= lettura.voto;
    else perId.set(libro.id, { libro, voto: lettura.voto });
  }
  return [...perId.values()];
}

/** Gli anni con almeno un libro finito, dal più recente. */
export const anniConLibri = (finite: Finita[]): number[] =>
  [...new Set(finite.flatMap((finita) => annoDi(finita) ?? []))].sort((a, b) => b - a);

/** Le letture finite senza data: di che anno siano non si sa, e a ogni anno mancherebbero. */
export const senzaData = (finite: Finita[]): { libro: Libro; lettura: Lettura }[] =>
  finite.filter((finita) => annoDi(finita) === null);

/** Il voto più alto e, a parità, il finito più di recente. Se l'utente ne ha scelto uno, è quello. */
export function preferitoDi(libri: LibroDellAnno[], scelto: string | null): LibroDellAnno | null {
  const suo = libri.find(({ libro }) => libro.id === scelto);
  if (suo) return suo;
  return libri.reduce<LibroDellAnno | null>(
    (primo, altro) => (primo && (primo.voto ?? 0) >= (altro.voto ?? 0) ? primo : altro),
    null,
  );
}

/** Le pagine di tutti i libri insieme; `null` se anche di uno solo non si sa il numero. */
export function pagineDi(libri: LibroDellAnno[]): number | null {
  let somma = 0;
  for (const { libro } of libri) {
    if (libro.pagine === null) return null;
    somma += libro.pagine;
  }
  return somma || null;
}

const ricordoAnno = z.object({
  /** Scelto toccando una copertina; `null` se decide il voto. */
  preferito: z.string().nullable().default(null),
  nascosti: z.array(z.string()).default([]),
  /** L'ultima volta che si è guardato, e quali libri c'erano. */
  visto: z
    .object({ il: z.string(), libri: z.array(z.string()) })
    .nullable()
    .default(null),
  /** «Più tardi»: fino a questo giorno non si ripropone. */
  dopo: z.string().nullable().default(null),
  /** «Non quest'anno». */
  mai: z.boolean().default(false),
});
export type RicordoAnno = z.output<typeof ricordoAnno>;

/** Riga di `meta`: le scelte e le risposte di una persona, solo su questo dispositivo. */
export const RICORDO = 'anno-in-libri';
export const SCHEMA_RICORDO = z.object({
  io: z.string().nullable(),
  anni: z.record(z.string(), ricordoAnno),
});
export type Ricordo = z.output<typeof SCHEMA_RICORDO>;

export const NESSUN_RICORDO: RicordoAnno = {
  preferito: null,
  nascosti: [],
  visto: null,
  dopo: null,
  mai: false,
};

/** Ciò che `io` ha scelto per un anno. Quello di chi usava prima questo dispositivo non vale. */
export const ricordoDi = (ricordo: Ricordo | null, io: string | null, anno: number): RicordoAnno =>
  (ricordo?.io === io && ricordo.anni[anno]) || NESSUN_RICORDO;

export function cambiaRicordo(
  ricordo: Ricordo | null,
  io: string | null,
  anno: number,
  parte: Partial<RicordoAnno>,
): Ricordo {
  const anni = ricordo?.io === io ? ricordo.anni : {};
  return { io, anni: { ...anni, [anno]: { ...ricordoDi(ricordo, io, anno), ...parte } } };
}

/** Quanti libri servono perché valga la pena di proporlo. */
export const MINIMO_DA_PROPORRE = 3;
/** Dopo quanti giorni «Più tardi» lo ripropone. */
export const GIORNI_PIU_TARDI = 3;

/** L'anno da raccontare: dal 15 dicembre quello in corso, fino al 15 gennaio quello appena finito. */
export function annoDaProporre(oggi: string): number | null {
  const [anno, giorno] = [Number(oggi.slice(0, 4)), oggi.slice(5)];
  if (giorno >= '12-15') return anno;
  return giorno <= '01-15' ? anno - 1 : null;
}

/** Se invitare a guardare l'anno dato da `annoDaProporre`. `libri` sono gli id di quell'anno. */
export function daProporre(
  oggi: string,
  anno: number,
  libri: string[],
  { mai, dopo, visto }: RicordoAnno,
): boolean {
  if (mai || libri.length < MINIMO_DA_PROPORRE || (dopo && oggi < dopo)) return false;
  // Chi lo ha guardato in autunno ha visto un anno ancora a metà: non conta.
  if (!visto || visto.il < `${anno}-12-01`) return true;
  if (visto.il > `${anno}-12-31`) return false;
  // Guardato in dicembre: una volta ancora, ad anno finito, e solo se c'è qualcosa di nuovo.
  return oggi > `${anno}-12-31` && libri.some((id) => !visto.libri.includes(id));
}
