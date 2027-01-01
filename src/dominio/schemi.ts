import { annoPlausibile, confrontaDate, dataParzialeValida } from './date';
import { ID_LETTURA, ID_LIBRO, LOGIN } from './id';
import { z } from './zod';

export const VERSIONE_SCHEMA = 1;

export const STATI = ['da-leggere', 'in-lettura', 'letto', 'abbandonato'] as const;
export type Stato = (typeof STATI)[number];
/**
 * Dove sta un libro, per chi usa l'app. `desiderato` non è uno stato nei file: è `da-leggere` con il
 * segno `desiderato`. Uno stato nuovo farebbe scartare la lettura alle versioni di prima, e da lì una
 * modifica o una cancellazione andrebbe persa. Il segno invece lo conservano senza capirlo.
 */
export const DESTINAZIONI = [
  'in-lettura',
  'letto',
  'da-leggere',
  'desiderato',
  'abbandonato',
] as const;
export type Destinazione = (typeof DESTINAZIONI)[number];

/**
 * Molto oltre ciò che una persona scrive: serve solo a non farsi bloccare l'app da un file costruito
 * apposta. Le caselle dell'interfaccia si fermano qui.
 */
export const TESTO_MASSIMO = 5_000;
export const RECENSIONE_MASSIMA = 100_000;
/** Tre o quattro pagine fitte: una citazione è molto meno. */
export const CITAZIONE_MASSIMA = 10_000;

const pulisci = (testo: string) => testo.normalize('NFC').trim();

// Un campo vuoto ha una sola forma, `null`: altrimenti lo stesso dato darebbe byte diversi.
const testo = z
  .string()
  .max(TESTO_MASSIMO)
  .nullable()
  .default(null)
  .transform((valore) => (valore && pulisci(valore)) || null);

const elenco = z
  .array(z.string().max(TESTO_MASSIMO))
  .default([])
  .transform((voci) => [...new Set(voci.map(pulisci).filter(Boolean))]);

const anno = z.number().refine(annoPlausibile, 'anno non plausibile').nullable().default(null);
const quantita = z.number().int().positive().nullable().default(null);
const data = z.string().refine(dataParzialeValida, 'data non valida').nullable().default(null);
const momento = z.iso.datetime().nullable().default(null);

const versione = z.number().int().min(1);
const idLibro = z.string().regex(ID_LIBRO, 'id del libro non valido');
const login = z.string().regex(LOGIN, 'login non valido');
/** Ordinato, così lo stesso insieme dà sempre gli stessi byte. */
const insiemeDiLibri = z
  .array(idLibro)
  .default([])
  .transform((id) => [...new Set(id)].sort());

// L'ordine dei campi qui sotto è anche l'ordine in cui vengono scritti nei file JSON.
// `looseObject` conserva i campi sconosciuti, scritti da versioni più recenti dell'app.

const libro = z.looseObject({
  schema: versione,
  id: idLibro,
  titolo: z
    .string()
    .max(TESTO_MASSIMO)
    .transform(pulisci)
    .pipe(z.string().min(1, 'il titolo è obbligatorio')),
  sottotitolo: testo,
  autori: elenco,
  curatori: elenco,
  traduttori: elenco,
  editore: testo,
  collana: testo,
  /** Testo e non numero: esistono `12 bis`, `XIV`, `3/a`. */
  numeroCollana: testo,
  /** Edizione nella collana che si ha in mano. */
  annoEdizione: anno,
  /** La più vecchia indicata nel libro. */
  annoPrimaEdizione: anno,
  /** Come stampata, es. `Tredicesima edizione`. */
  edizione: testo,
  /**
   * Numero di tiratura come stampato, anche se l'editore lo chiama "edizione". Due tirature della
   * stessa edizione non sono edizioni diverse.
   */
  ristampa: quantita,
  annoStampa: anno,
  titoloOriginale: testo,
  pagine: quantita,
  /** Facoltativo e mai usato come chiave. */
  isbn: testo,
  altro: testo,
  /** Compilati a mano, mai ricavati dalle foto. */
  generi: elenco,
  operaId: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,100}$/)
    .nullable()
    .default(null),
  /** Id del primo libro da cui deriva questa copia. Può non esistere più: la copia vive da sola. */
  copiaDi: idLibro.nullable().default(null),
  /**
   * Id dei doppioni uniti a questo libro, e delle loro origini: così una copia fatta da un amico si
   * riconosce ancora, e una lettura aggiunta altrove a un doppione trova il libro rimasto.
   */
  uniti: insiemeDiLibri,
  /** Id di libri che gli somigliano ma che chi li ha dice essere un'altra cosa. */
  distintoDa: insiemeDiLibri,
  copertina: z.boolean().default(false),
  /** Chi ha messo l'immagine. Nei libri di quando la libreria era di tutti può essere un altro. */
  copertinaDa: login.nullable().default(null),
  /** Ritagliata sui bordi del libro; `false` se è la foto intera, `null` se non si sa. */
  copertinaDritta: z.boolean().nullable().default(null),
  /** Salvato in fretta: mancano ancora i dati di frontespizio e colophon. Lo vede solo il padrone. */
  daCompletare: z.boolean().default(false),
  /** Di chi è il libro: solo lui lo modifica. Manca finché non ci si è collegati la prima volta. */
  creatoDa: login.nullable().default(null),
  creatoIl: momento,
  modificatoDa: login.nullable().default(null),
  modificatoIl: momento,
});

const lettura = z
  .looseObject({
    schema: versione,
    id: z.string().regex(ID_LETTURA, 'id della lettura non valido'),
    libroId: idLibro,
    utente: login,
    stato: z.enum(STATI),
    /**
     * Un libro che si vorrebbe ma non si ha ancora. Vale solo con `da-leggere`: una versione di prima
     * può cambiare lo stato e lasciarlo qui. Senza valore predefinito, così le altre letture restano
     * scritte come prima. Si legge con `destinazioneDi`.
     */
    desiderato: z.boolean().optional(),
    inizio: data,
    fine: data,
    voto: z.number().min(0.5).max(5).multipleOf(0.5).nullable().default(null),
    recensione: z.string().max(RECENSIONE_MASSIMA).default(''),
    /** La recensione svela la trama: agli altri si mostra coperta. */
    spoiler: z.boolean().default(false),
    /** Quando la recensione è comparsa. Correggerla non la fa tornare nuova. */
    recensitoIl: momento,
    /**
     * Arriva da un altro sito, con «Importa da Goodreads»: senza una data non è una notizia per gli
     * amici. Come `desiderato` non ha un valore predefinito.
     */
    importata: z.boolean().optional(),
    /** Di chi legge, non del libro. Come il resto della lettura, gli amici le possono vedere. */
    etichette: elenco,
    creatoIl: momento,
    modificatoIl: momento,
  })
  .refine(({ inizio, fine }) => !inizio || !fine || confrontaDate(fine, inizio) >= 0, {
    message: 'la fine precede l’inizio',
    path: ['fine'],
  });

/** Un passo copiato da un libro, parola per parola. */
const citazione = z.looseObject({
  schema: versione,
  id: z.string().regex(ID_LETTURA, 'id della citazione non valido'),
  /** Un libro della stessa persona. */
  libroId: idLibro,
  utente: login,
  testo: z
    .string()
    .max(CITAZIONE_MASSIMA)
    .transform((valore) => pulisci(valore.replace(/\r\n?/g, '\n')))
    .pipe(z.string().min(1, 'la citazione è vuota')),
  /** Il numero stampato sulla pagina, solo in cifre arabe. */
  pagina: quantita,
  creatoIl: momento,
  modificatoIl: momento,
});

/** Che cosa una persona ha detto a un'altra. Come si legge lo spiega `amicizie.ts`. */
const parola = z.looseObject({
  /** `rifiuto` e `tolta` sono due «no»: solo il primo lascia credere all'altro di essere in attesa. */
  detto: z.enum(['si', 'rifiuto', 'tolta']),
  /** Quanti «sì» si sono detti, uno per ogni richiesta o accettazione. */
  volta: z.number().int().min(0),
  /** Fino a quale «sì» dell'altro si è risposto di no. */
  chiuse: z.number().int().min(0),
});

const amicizie = z.looseObject({
  /** Usava l'app quando tutti vedevano tutti: con gli altri come lei è amica senza averlo detto. */
  diPrima: z.boolean(),
  verso: z.record(login, parola),
});

const utente = z.looseObject({
  schema: versione,
  login,
  nome: z
    .string()
    .max(TESTO_MASSIMO)
    .transform(pulisci)
    .pipe(z.string().min(1, 'il nome è obbligatorio')),
  /**
   * Id dei propri libri che si hanno anche di carta. L'app non lo mostra e non lo compila più: si
   * conserva ciò che è già scritto.
   */
  copie: insiemeDiLibri,
  /**
   * Dispositivi entrati con un invito, ognuno con l'impronta della chiave che usa: così chi
   * amministra sa chi non è ancora passato a quella nuova.
   */
  dispositivi: z
    .array(z.string())
    .default([])
    .transform((voci) => [...new Set(voci)].sort()),
  /**
   * Un segno per ogni volta che si è cancellata tutta la propria libreria, tranne quelle annullate.
   * Serve agli altri dispositivi della stessa persona: vedi `archivio/svuotamento.ts`.
   */
  svuotata: z
    .array(z.string())
    .default([])
    .transform((voci) => [...new Set(voci)].sort()),
  /** Se manca, il profilo è di prima delle amicizie: l'assenza ha un significato, niente default. */
  amicizie: amicizie.optional(),
  /**
   * Il medaglione accanto al nome. Qui non si controlla che cosa contiene: un valore sconosciuto non
   * deve rendere illeggibile il profilo, e va conservato. Si legge con `emblemaDi`.
   */
  emblema: z.unknown().optional(),
  /**
   * Quanti libri si vorrebbero finire, per anno. Come per l'emblema il contenuto non si controlla
   * qui: si legge con `obiettivoDi`, si scrive con `conObiettivo`. Lo vede solo chi l'ha scritto.
   */
  obiettivi: z.unknown().optional(),
  /**
   * I libri che rappresentano questa persona, fino a cinque id, e il suo ex libris. Come per
   * l'emblema il contenuto non si controlla qui: si leggono con `cinqueDi` ed `exlibrisDi`.
   */
  cinque: z.unknown().optional(),
  exlibris: z.unknown().optional(),
});

/** Toglie la firma `[campo: string]: unknown` di looseObject: nasconderebbe i refusi nei nomi. */
type SoloNoti<T> = { [K in keyof T as string extends K ? never : K]: T[K] };

export type Libro = SoloNoti<z.output<typeof libro>>;
export type Lettura = SoloNoti<z.output<typeof lettura>>;
export type Citazione = SoloNoti<z.output<typeof citazione>>;
export type Utente = Omit<SoloNoti<z.output<typeof utente>>, 'amicizie'> & {
  amicizie?: Amicizie | undefined;
};
export type Parola = SoloNoti<z.output<typeof parola>>;
export interface Amicizie {
  diPrima: boolean;
  verso: Record<string, Parola>;
}

/** Gli oggetti sincronizzabili, con il nome della loro cartella nella repository dei dati. */
export interface Dati {
  libri: Libro;
  letture: Lettura;
  citazioni: Citazione;
  utenti: Utente;
}
export type Tipo = keyof Dati;
export const TIPI = ['libri', 'letture', 'citazioni', 'utenti'] as const satisfies Tipo[];

export const SCHEMI: { [T in Tipo]: z.ZodType<Dati[T]> } = {
  libri: libro,
  letture: lettura,
  citazioni: citazione,
  utenti: utente,
};

export const CAMPI: Record<Tipo, string[]> = {
  libri: Object.keys(libro.shape),
  letture: Object.keys(lettura.shape),
  citazioni: Object.keys(citazione.shape),
  utenti: Object.keys(utente.shape),
};
