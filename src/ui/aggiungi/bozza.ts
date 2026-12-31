import { DESTINAZIONI } from '../../dominio/schemi';
import { z } from '../../dominio/zod';
import { estrai } from '../../estrazione/estrai';
import type { Estrazione, Noti, Pagine, TipoFoto } from '../../estrazione/tipi';
import { CAMPI_SCHEDA, type Fonte } from './scheda';

/** Un libro a metà, come si conserva su questo dispositivo. Le immagini stanno a parte. */

export const TIPI_FOTO = [
  'copertina',
  'frontespizio',
  'colophon',
  'finito',
] as const satisfies TipoFoto[];

const quota = z.number().min(0).max(1);
/** L'OCR può uscire di qualche pixel dal bordo della foto. */
const misura = z.number().min(-0.5).max(1.5);
const punto = z.object({ x: quota, y: quota });

const riga = z.object({
  testo: z.string(),
  confidenza: z.number(),
  box: z.object({ x: misura, y: misura, w: misura, h: misura }),
  altezza: z.number(),
});

const foto = z.object({
  /** Cambia ogni volta che cambia l'immagine. */
  id: z.string(),
  larghezza: z.number(),
  altezza: z.number(),
  avvisi: z.array(z.enum(['sfocata', 'scura'])),
  /** Il verso è già deciso, da una lettura riuscita o dall'utente: non va più cercato. */
  dritta: z.boolean(),
  stato: z.enum(['attesa', 'motore', 'lettura', 'letta', 'annullata', 'errore']),
  righe: z.array(riga),
  ms: z.number().nullable(),
  tentativi: z.number(),
  errore: z.string().nullable(),
});
export type FotoBozza = z.infer<typeof foto>;

const fonte = z.object({ foto: z.enum(TIPI_FOTO), righe: z.array(z.number()) });
const scelta = z.object({
  testo: z.string(),
  fonte: fonte.nullable(),
  ripreso: z.boolean().optional(),
});

export const SCHEMA_BOZZA = z.object({
  versione: z.literal(1),
  /** Il primo gesto, da cui si misura il tempo per libro. */
  iniziata: z.number().nullable(),
  /** Millisecondi già passati nel passo delle foto; `null` se non si sa. */
  tempoFoto: z.number().nullable().default(null),
  /** Da quando si è nel passo delle foto, se ci si è. */
  fotoDal: z.number().nullable().default(null),
  /**
   * `veloce`: solo titolo e autori, il resto dopo. `copia`: è lo stesso libro di un amico, e si
   * prendono i suoi dati.
   */
  passo: z.enum(['foto', 'scheda', 'veloce', 'copia']),
  /** Il libro da copiare, nel passo `copia`; quello da completare, se non se ne aggiunge uno nuovo. */
  libroId: z.string().nullable().default(null),
  /** All'avviso «sembra che tu ce l'abbia già» si è risposto: non torna. */
  risposto: z.boolean().default(false),
  /** A che punto si è, se lo si dice prima di salvare. */
  lettura: z
    .object({ stato: z.enum(DESTINAZIONI).nullable(), voto: z.number().nullable() })
    .default({ stato: null, voto: null }),
  foto: z.partialRecord(z.enum(TIPI_FOTO), foto),
  /** Il testo del colophon incollato: se c'è, vale al posto della foto. */
  testo: z.string(),
  scelte: z.partialRecord(z.enum(CAMPI_SCHEDA), scelta),
  /** Come ricavare dalla foto la copertina da conservare; `null` se i bordi sono da cercare. */
  ritocco: z
    .object({
      angoli: z
        .object({
          'alto-sinistra': punto,
          'alto-destra': punto,
          'basso-destra': punto,
          'basso-sinistra': punto,
        })
        .nullable(),
      coloriOriginali: z.boolean(),
      dubbi: z.boolean().optional(),
    })
    .nullable()
    .default(null),
  /** Millisecondi per preparare il motore, l'ultima volta che è servito. */
  avvio: z.number().nullable(),
});
export type Bozza = z.infer<typeof SCHEMA_BOZZA>;

export const BOZZA_VUOTA: Bozza = {
  versione: 1,
  iniziata: null,
  tempoFoto: 0,
  fotoDal: null,
  passo: 'foto',
  libroId: null,
  risposto: false,
  lettura: { stato: null, voto: null },
  foto: {},
  testo: '',
  scelte: {},
  ritocco: null,
  avvio: null,
};

export const daLeggere = (f: FotoBozza | undefined): boolean =>
  f?.stato === 'attesa' || f?.stato === 'motore' || f?.stato === 'lettura';

export const incollato = (bozza: Pick<Bozza, 'testo'>): boolean => Boolean(bozza.testo.trim());

/** Se c'è qualcosa da riprendere. Aver aperto la fotocamera e averla chiusa non basta. */
export const daRiprendere = ({ foto, testo, scelte }: Bozza): boolean =>
  Object.keys(foto).length > 0 || incollato({ testo }) || Object.keys(scelte).length > 0;

/** Ciò che serve per ricavare i campi: le righe lette e il testo incollato. */
export interface Letto {
  foto: { [T in TipoFoto]?: Pick<FotoBozza, 'righe'> | undefined };
  testo: string;
}

/** Le righe di ogni pagina, con le posizioni a cui si riferiscono le prove dell'estrazione. */
export function pagineDi({ foto, testo }: Letto): Pagine {
  const pagine: Pagine = {};
  for (const tipo of TIPI_FOTO) {
    const righe = foto[tipo]?.righe;
    if (righe?.length) pagine[tipo] = righe;
  }
  if (incollato({ testo })) pagine.colophon = testo;
  return pagine;
}

export const estraiDa = (bozza: Letto, noti: Noti): Estrazione => estrai(pagineDi(bozza), noti);

/** I testi delle righe di una pagina, letti o incollati. */
export function testiDi(bozza: Letto, tipo: TipoFoto): string[] {
  const pagina = pagineDi(bozza)[tipo] ?? [];
  return typeof pagina === 'string' ? pagina.split('\n') : pagina.map((r) => r.testo);
}

export const testiDellaFonte = (bozza: Letto, fonte: Fonte): string[] => {
  const testi = testiDi(bozza, fonte.foto);
  return fonte.righe.flatMap((i) => testi[i] ?? []);
};
