import { sorte } from './forme';
import { perConfronto } from './normalizza';
import type { Lettura, Libro, Utente } from './schemi';
import { eMio } from './stesso';

// L'emblema del profilo: un simbolo, o le iniziali del nome, con un colore e un motivo di sfondo. I
// valori stanno in questi elenchi: aggiungerne va bene, toglierne o rinominarne no, perché sono
// scritti nei profili.

/** Come si chiamano; il valore dei colori dipende dall'aspetto e sta in `variabili.css`. */
export const COLORI = {
  notte: 'Notte',
  vino: 'Vino',
  bosco: 'Bosco',
  prugna: 'Prugna',
  cuoio: 'Cuoio',
  mare: 'Mare',
  inchiostro: 'Inchiostro',
  oliva: 'Oliva',
} as const;
export type Colore = keyof typeof COLORI;

export const SFONDI = {
  unita: 'Tinta unita',
  raggi: 'Raggi',
  squame: 'Squame',
  stelle: 'Stelle',
  gradini: 'Greca',
} as const;
export type Sfondo = keyof typeof SFONDI;

interface Descrizione {
  nome: string;
  gruppo: 'libri' | 'animali';
  /** L'opera in breve, sotto il nome. */
  opera: string;
  /** Una frase intera, per chi vuole sapere da dove viene. */
  racconto: string;
  /**
   * Come si riconosce l'opera tra i libri: una parola del nome dell'autore e una parte del titolo.
   * Servono entrambe, perché «Inferno» e «Il corvo» li hanno scritti in molti.
   */
  autori: readonly string[];
  titoli: readonly string[];
}

const OMERO = { autori: ['omero'], titoli: ['odissea'] };
const CERVANTES = { autori: ['cervantes'], titoli: ['chisciotte'] };
const ESOPO = { autori: ['esopo'], titoli: ['favole', 'favola'] };
const CARROLL = {
  autori: ['carroll'],
  titoli: ['alice', 'attraverso lo specchio'],
};

export const SIMBOLI = {
  mulino: {
    nome: 'Mulino',
    gruppo: 'libri',
    opera: 'Don Chisciotte',
    racconto: 'I mulini a vento del «Don Chisciotte» di Miguel de Cervantes.',
    ...CERVANTES,
  },
  balena: {
    nome: 'Balena',
    gruppo: 'libri',
    opera: 'Moby Dick',
    racconto: 'La balena bianca di «Moby Dick», di Herman Melville.',
    autori: ['melville'],
    titoli: ['moby dick'],
  },
  nave: {
    nome: 'Nave',
    gruppo: 'libri',
    opera: 'Odissea',
    racconto: 'La nave di Ulisse, dall’«Odissea» di Omero.',
    ...OMERO,
  },
  monte: {
    nome: 'Monte',
    gruppo: 'libri',
    opera: 'Divina Commedia',
    racconto: 'Il monte del Purgatorio, dalla «Divina Commedia» di Dante.',
    autori: ['dante', 'alighieri'],
    titoli: ['commedia', 'inferno', 'purgatorio', 'paradiso'],
  },
  teschio: {
    nome: 'Teschio',
    gruppo: 'libri',
    opera: 'Amleto',
    racconto: 'Il teschio di Yorick, dall’«Amleto» di William Shakespeare.',
    autori: ['shakespeare'],
    titoli: ['amleto'],
  },
  ciliegie: {
    nome: 'Ciliegie',
    gruppo: 'libri',
    opera: 'Il giardino dei ciliegi',
    racconto: 'Da «Il giardino dei ciliegi» di Anton Čechov.',
    autori: ['cechov', 'chekhov'],
    titoli: ['il giardino dei ciliegi'],
  },
  treno: {
    nome: 'Treno',
    gruppo: 'libri',
    opera: 'Anna Karenina',
    racconto: 'Il treno di «Anna Karenina», di Lev Tolstoj.',
    autori: ['tolstoj', 'tolstoi', 'tolstoy'],
    titoli: ['anna karenina'],
  },
  cappotto: {
    nome: 'Cappotto',
    gruppo: 'libri',
    opera: 'Gogol’',
    racconto: 'Da «Il cappotto» di Nikolaj Gogol’.',
    autori: ['gogol'],
    titoli: ['cappotto', 'racconti di pietroburgo'],
  },
  scarabeo: {
    nome: 'Scarabeo',
    gruppo: 'libri',
    opera: 'La metamorfosi',
    racconto: 'Da «La metamorfosi» di Franz Kafka.',
    autori: ['kafka'],
    titoli: ['metamorfosi'],
  },
  lente: {
    nome: 'Lente',
    gruppo: 'libri',
    opera: 'Sherlock Holmes',
    racconto: 'La lente di Sherlock Holmes, dalle storie di Arthur Conan Doyle.',
    autori: ['doyle'],
    titoli: [
      'sherlock holmes',
      'uno studio in rosso',
      'il segno dei quattro',
      'il mastino dei baskerville',
      'la valle della paura',
    ],
  },
  candela: {
    nome: 'Candelabro',
    gruppo: 'libri',
    opera: 'I miserabili',
    racconto: 'I candelabri del vescovo, da «I miserabili» di Victor Hugo.',
    autori: ['hugo'],
    titoli: ['i miserabili'],
  },
  orologio: {
    nome: 'Orologio',
    gruppo: 'libri',
    opera: 'Alice',
    racconto:
      'L’orologio del Bianconiglio, da «Alice nel paese delle meraviglie» di Lewis Carroll.',
    ...CARROLL,
  },
  sottomarino: {
    nome: 'Sottomarino',
    gruppo: 'libri',
    opera: 'Ventimila leghe sotto i mari',
    racconto: 'Il Nautilus, da «Ventimila leghe sotto i mari» di Jules Verne.',
    autori: ['verne'],
    titoli: ['ventimila leghe', '20000 leghe', '20 000 leghe'],
  },
  penna: {
    nome: 'Penna d’oca',
    gruppo: 'libri',
    opera: 'Cyrano de Bergerac',
    racconto:
      'La penna con cui Cyrano scrive a Rossana, dal «Cyrano de Bergerac» di Edmond Rostand.',
    autori: ['rostand'],
    titoli: ['cyrano', 'cirano'],
  },
  libro: {
    nome: 'Libro aperto',
    gruppo: 'libri',
    opera: 'Se una notte d’inverno un viaggiatore',
    racconto:
      'Il libro appena cominciato di «Se una notte d’inverno un viaggiatore», di Italo Calvino.',
    autori: ['calvino'],
    titoli: ['se una notte d inverno'],
  },
  burattino: {
    nome: 'Burattino',
    gruppo: 'libri',
    opera: 'Pinocchio',
    racconto: 'Da «Le avventure di Pinocchio» di Carlo Collodi.',
    autori: ['collodi'],
    titoli: ['pinocchio'],
  },
  gatto: {
    nome: 'Gatto',
    gruppo: 'animali',
    opera: 'Il gatto nero',
    racconto: 'Da «Il gatto nero» di Edgar Allan Poe.',
    autori: ['poe'],
    titoli: ['il gatto nero'],
  },
  cane: {
    nome: 'Cane',
    gruppo: 'animali',
    opera: 'Argo, Odissea',
    racconto: 'Argo, il cane di Ulisse, dall’«Odissea» di Omero.',
    ...OMERO,
  },
  volpe: {
    nome: 'Volpe',
    gruppo: 'animali',
    opera: 'Favole di Esopo',
    racconto: 'Dalle favole di Esopo, come «La volpe e l’uva».',
    ...ESOPO,
  },
  coniglio: {
    nome: 'Coniglio',
    gruppo: 'animali',
    opera: 'Alice',
    racconto: 'Il Bianconiglio, da «Alice nel paese delle meraviglie» di Lewis Carroll.',
    ...CARROLL,
  },
  gufo: {
    nome: 'Gufo',
    gruppo: 'animali',
    opera: 'Favole di La Fontaine',
    racconto: 'Dalle favole di La Fontaine, come «L’aquila e il gufo».',
    autori: ['la fontaine'],
    titoli: ['favole', 'favola'],
  },
  corvo: {
    nome: 'Corvo',
    gruppo: 'animali',
    opera: 'Il corvo',
    racconto: 'Da «Il corvo» di Edgar Allan Poe.',
    autori: ['poe'],
    titoli: ['il corvo'],
  },
  cavallo: {
    nome: 'Cavallo',
    gruppo: 'animali',
    opera: 'Ronzinante',
    racconto: 'Ronzinante, il cavallo del «Don Chisciotte» di Miguel de Cervantes.',
    ...CERVANTES,
  },
  tartaruga: {
    nome: 'Tartaruga',
    gruppo: 'animali',
    opera: 'Favole di Esopo',
    racconto: 'Dalle favole di Esopo, come quella della tartaruga e della lepre.',
    ...ESOPO,
  },
} as const satisfies Record<string, Descrizione>;
export type Simbolo = keyof typeof SIMBOLI;

const chiavi = <K extends string>(elenco: Record<K, unknown>) => Object.keys(elenco) as K[];
export const TUTTI_I_SIMBOLI = chiavi(SIMBOLI);
export const TUTTI_I_COLORI = chiavi(COLORI);
export const TUTTI_GLI_SFONDI = chiavi(SFONDI);

export interface Emblema {
  /** `null` sono le iniziali del nome. */
  simbolo: Simbolo | null;
  colore: Colore;
  sfondo: Sfondo;
}

/** Il colore di chi non ne ha scelto uno: sempre lo stesso, su ogni dispositivo. */
export const coloreDi = (login: string): Colore =>
  TUTTI_I_COLORI[Math.floor(sorte(`emblema ${login}`) * TUTTI_I_COLORI.length)] ?? 'notte';

function tra<K extends string>(elenco: Record<K, unknown>, valore: unknown): K | null {
  // Non `in`: un file può contenere `constructor`.
  return typeof valore === 'string' && Object.hasOwn(elenco, valore) ? (valore as K) : null;
}

const oggetto = (valore: unknown): Record<string, unknown> =>
  typeof valore === 'object' && valore !== null && !Array.isArray(valore) ? { ...valore } : {};

/**
 * L'emblema da mostrare. Un valore che questa versione non conosce, perché viene da una più recente o
 * da un file scritto male, mostra le iniziali: meglio che un simbolo con i colori di un altro.
 */
export function emblemaDi({ login, emblema }: Pick<Utente, 'login' | 'emblema'>): Emblema {
  const grezzo = oggetto(emblema);
  const colore = tra(COLORI, grezzo.colore);
  const sfondo = tra(SFONDI, grezzo.sfondo);
  const noti = (colore || !grezzo.colore) && (sfondo || !grezzo.sfondo);
  return {
    simbolo: noti ? tra(SIMBOLI, grezzo.simbolo) : null,
    colore: colore ?? coloreDi(login),
    sfondo: sfondo ?? 'unita',
  };
}

/** Cambia ciò che si è toccato. Il resto si conserva, anche se qui non lo si sa mostrare. */
export function conEmblema(utente: Utente, parte: Partial<Emblema>): Utente {
  const { colore, sfondo, simbolo } = emblemaDi(utente);
  const grezzo = oggetto(utente.emblema);
  // Chi sceglie un simbolo lo deve vedere: con un colore sconosciuto resterebbero le iniziali.
  const resto =
    'simbolo' in parte ? { ...grezzo, colore, sfondo } : { simbolo, colore, sfondo, ...grezzo };
  return { ...utente, emblema: { ...resto, ...parte } };
}

/** `Anna Maria Verdi` → `AV`. Senza lettere nel nome si usa il login. */
export function iniziali(nome: string, login: string): string {
  const parole = nome.split(/\s+/).flatMap((parola) => /[\p{L}\p{N}]/u.exec(parola)?.[0] ?? []);
  const prime = parole.length > 1 ? [parole[0], parole.at(-1)] : [parole[0] ?? login[0]];
  return prime.map((lettera) => lettera?.toLocaleUpperCase('it')[0] ?? '').join('');
}

/** I simboli la cui opera è tra i miei libri letti. */
export function simboliLetti(
  libri: Libro[],
  letture: Lettura[],
  io: string | null,
): ReadonlySet<Simbolo> {
  const letti = new Set(
    letture
      .filter(({ utente, stato }) => utente === io && stato === 'letto')
      .map(({ libroId }) => libroId),
  );
  const miei = libri
    .filter((libro) => letti.has(libro.id) && eMio(libro, io))
    .map(({ titolo, autori }) => ({ titolo: intero(titolo), autori: intero(autori.join(' ')) }));
  return new Set(
    TUTTI_I_SIMBOLI.filter((simbolo) => {
      const opera: Descrizione = SIMBOLI[simbolo];
      return miei.some(
        ({ titolo, autori }) =>
          opera.autori.some((nome) => autori.includes(` ${nome} `)) &&
          opera.titoli.some((parte) => titolo.includes(` ${parte} `)),
      );
    }),
  );
}
/** Con uno spazio ai lati, per cercare parole intere: `poe` non è in `poesie`. */
const intero = (testo: string) => ` ${perConfronto(testo)} `;

/** Una combinazione qualunque, con un simbolo diverso da quello di adesso. */
export function aCaso(ora: Emblema, caso: () => number = Math.random): Emblema {
  const uno = <V>(voci: V[], riserva: V): V => voci[Math.floor(caso() * voci.length)] ?? riserva;
  return {
    simbolo: uno(
      TUTTI_I_SIMBOLI.filter((simbolo) => simbolo !== ora.simbolo),
      'libro',
    ),
    colore: uno(TUTTI_I_COLORI, ora.colore),
    sfondo: uno(TUTTI_GLI_SFONDI, ora.sfondo),
  };
}

/** Che cosa si vede, in parole. */
export const descrivi = ({ simbolo, colore, sfondo }: Emblema): string =>
  `${simbolo ? SIMBOLI[simbolo].nome : 'Le iniziali'}, colore ${COLORI[colore]}, sfondo ${SFONDI[sfondo]}`;
