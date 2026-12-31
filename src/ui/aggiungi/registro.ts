import { z } from '../../dominio/zod';
import { CAMPI_ESTRATTI } from '../../estrazione/tipi';
import { TIPI_FOTO } from './bozza';

/**
 * Che cosa l'app ha letto male, libro per libro, e quanto ci ha messo. Resta su questo dispositivo:
 * non si sincronizza e non entra nelle copie. Esce solo se l'utente lo esporta.
 */
export const SCHEMA_VOCE = z.object({
  quando: z.string(),
  titolo: z.string(),
  modello: z.string(),
  /** `veloce` con la sola copertina, `copia` da un amico, `completamento` di un libro già salvato. */
  modo: z.enum(['completo', 'veloce', 'copia', 'completamento']).default('completo'),
  /** Dal primo gesto al salvataggio. */
  secondi: z.number().nullable(),
  /** Di cui a fotografare o incollare il testo, e poi a controllare. Mancano nelle voci vecchie. */
  secondiFoto: z.number().nullable().default(null),
  secondiControllo: z.number().nullable().default(null),
  /** Preparazione del motore, se è servita. */
  avvioMs: z.number().nullable(),
  foto: z.array(
    z.object({ tipo: z.enum(TIPI_FOTO), ms: z.number().nullable(), tentativi: z.number() }),
  ),
  proposti: z.number(),
  correzioni: z.array(
    z.object({
      campo: z.enum(CAMPI_ESTRATTI),
      proposto: z.string(),
      confermato: z.string(),
      foto: z.enum(TIPI_FOTO).nullable(),
      righe: z.array(z.string()),
      regola: z.string().nullable(),
      punteggio: z.number().nullable(),
      traLeAlternative: z.boolean(),
    }),
  ),
});
export type VoceRegistro = z.infer<typeof SCHEMA_VOCE>;
export const SCHEMA_REGISTRO = z.array(SCHEMA_VOCE);

export const mediana = (numeri: number[]): number | null => {
  const n = numeri.toSorted((a, b) => a - b);
  const [prima, dopo] = [n[(n.length - 1) >> 1], n[n.length >> 1]];
  return prima === undefined || dopo === undefined ? null : (prima + dopo) / 2;
};

export const MODI = {
  completo: 'Con tutte le foto',
  veloce: 'In fretta, dalla copertina',
  copia: 'Copiati da un amico',
  completamento: 'Completati dopo',
} as const satisfies Record<VoceRegistro['modo'], string>;

/** Le mediane dei tempi, separate per modo di aggiungere: mescolate non direbbero nulla. */
export const perModo = (voci: VoceRegistro[]) =>
  (Object.keys(MODI) as VoceRegistro['modo'][]).flatMap((modo) => {
    const sue = voci.filter((v) => v.modo === modo);
    return sue.length ? [{ modo, ...riassumi(sue) }] : [];
  });

export function riassumi(voci: VoceRegistro[]) {
  const letture = voci.flatMap((v) => v.foto.flatMap((f) => f.ms ?? []));
  return {
    libri: voci.length,
    correzioni: voci.reduce((t, v) => t + v.correzioni.length, 0),
    secondi: mediana(voci.flatMap((v) => v.secondi ?? [])),
    secondiFoto: mediana(voci.flatMap((v) => v.secondiFoto ?? [])),
    secondiControllo: mediana(voci.flatMap((v) => v.secondiControllo ?? [])),
    letturaMediana: mediana(letture),
    letturaMassima: letture.length ? Math.max(...letture) : null,
  };
}

export const inSecondi = (ms: number): string => (ms / 1000).toFixed(1).replace('.', ',');
