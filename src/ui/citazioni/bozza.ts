import { z } from '../../dominio/zod';

/** Una citazione a metà, come si conserva su questo dispositivo. La foto sta a parte. */

const misura = z.number().min(-0.5).max(1.5);
const riga = z.object({
  testo: z.string(),
  confidenza: z.number(),
  box: z.object({ x: misura, y: misura, w: misura, h: misura }),
  capo: z.boolean(),
  sospetta: z.boolean().default(false),
});

/** Un punto toccato, da 0 a 1 rispetto alla foto. */
const punto = z.object({ x: misura, y: misura });
export type Punto = z.infer<typeof punto>;

const lato = z.array(z.number()).min(2);
/** Che parte della foto spianata è la pagina: vedi `Taglio` in `ocr/spiana.ts`. */
const taglio = z.object({
  bordi: z.object({ sinistra: lato, destra: lato }),
  tratto: z.object({ da: z.number(), a: z.number() }),
  accanto: z.object({ sinistra: z.boolean(), destra: z.boolean() }),
  dubbie: z.array(z.number()),
  incerti: z.boolean(),
});

const foto = z.object({
  larghezza: z.number(),
  altezza: z.number(),
  avvisi: z.array(z.enum(['sfocata', 'scura'])),
  /** `illeggibile`: letta, ma il testo non ha senso. */
  stato: z.enum(['attesa', 'motore', 'lettura', 'letta', 'illeggibile', 'annullata', 'errore']),
  errore: z.string().nullable(),
  righe: z.array(riga),
  /** I millisecondi per spianarla e per leggerla. */
  msSpiana: z.number(),
  msLettura: z.number().nullable(),
  /** Manca solo nelle bozze di quando non si riconosceva ancora la pagina accanto. */
  taglio: taglio.nullable().default(null),
  /** Ciò che si è deciso a mano: la pagina toccata, o i suoi lati. In punti della foto di partenza. */
  scelta: z
    .object({
      punto: punto.optional(),
      lati: z.object({ sinistra: z.array(punto), destra: z.array(punto) }).optional(),
    })
    .default({}),
  /** La foto si mostra capovolta rispetto a com'è uscita spianandola. */
  capovolta: z.boolean().default(false),
});
export type FotoCitazione = z.infer<typeof foto>;

export const SCHEMA_BOZZA = z.object({
  versione: z.literal(1),
  libroId: z.string(),
  /** `mano`: si scrive o si incolla. La foto, se c'è, resta e si può riprendere. */
  modo: z.enum(['foto', 'mano']),
  foto: foto.nullable(),
  /** Prima e ultima riga toccate prima che la pagina fosse letta. */
  tocchi: z.array(punto),
  /** Le righe scelte, dalla prima all'ultima; con una sola manca ancora l'altra. */
  estremi: z.array(z.number().int().nonnegative()).max(2),
  /** Il testo ricavato dalle righe, con le correzioni fatte a mano. */
  testo: z.string(),
  corretto: z.boolean(),
  /** Pezzi del testo da ricontrollare sul libro. */
  dubbi: z.array(z.string()),
  /** Ciò che si è scritto o incollato: non si mescola con quello della foto. */
  aMano: z.string(),
  /** Com'è scritto nella casella; `null` se non la si è toccata, e vale quello letto. */
  pagina: z.string().nullable(),
  paginaLetta: z.number().nullable(),
  /** Millisecondi per preparare il motore, se è servito. */
  avvio: z.number().nullable(),
});
export type Bozza = z.infer<typeof SCHEMA_BOZZA>;

export const bozzaVuota = (libroId: string): Bozza => ({
  versione: 1,
  libroId,
  modo: 'foto',
  foto: null,
  tocchi: [],
  estremi: [],
  testo: '',
  corretto: false,
  dubbi: [],
  aMano: '',
  pagina: null,
  paginaLetta: null,
  avvio: null,
});

export const inLettura = (f: FotoCitazione | null): boolean =>
  f?.stato === 'attesa' || f?.stato === 'motore' || f?.stato === 'lettura';

/** Se c'è qualcosa da riprendere: aver aperto la pagina non basta. */
export const daRiprendere = ({ foto: f, aMano, testo }: Bozza): boolean =>
  f !== null || aMano.trim() !== '' || testo.trim() !== '';

/** Il testo che si salverebbe adesso. */
export const testoDi = ({ modo, testo, aMano }: Bozza): string => (modo === 'mano' ? aMano : testo);

/** Ciò che si legge nella casella della pagina. */
export const paginaDi = ({ pagina, paginaLetta }: Bozza): string =>
  pagina ?? (paginaLetta === null ? '' : String(paginaLetta));

/** Se si vedono i lati della pagina senza che nessuno li chieda: non è sicuro che siano giusti. */
export const bordiIncerti = (f: FotoCitazione | null): boolean =>
  f?.taglio != null &&
  (f.taglio.incerti ||
    f.righe.some(({ sospetta }) => sospetta) ||
    // Il testo non torna, e accanto c'è un'altra pagina: può essere il taglio.
    (f.stato === 'illeggibile' && (f.taglio.accanto.sinistra || f.taglio.accanto.destra)));
