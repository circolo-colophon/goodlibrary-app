import { cognome } from './id';
import { perConfronto, perConfrontoOcr, somiglianza } from './normalizza';
import { COMUNI, Parole, paroleDi, peso, traSalvate } from './parole';
import type { Libro } from './schemi';
import { originiDi, stessaOrigine } from './stesso';
import { volumeDi } from './volume';

/**
 * L'unico giudizio su due libri salvati: se sono lo stesso, un'altra edizione o un altro libro. Un
 * libro appena fotografato si cerca con `ritrova.ts`, che per l'edizione usa `stessaEdizione`.
 */
export type Classe = 'stessa-edizione' | 'altra-edizione' | 'diverso';

export interface Confronto {
  classe: Classe;
  /** Quanto si somigliano, da 0 a 1. Un campo che manca non lo abbassa. */
  punti: number;
  /** Quanto c'era da confrontare, da 0 a 1: con due libri salvati in fretta è poco. */
  certezza: number;
}

/** Ciò che distingue un'edizione. Ristampa, anno di stampa e testo di `edizione` sono la tiratura. */
export type Edizione = Pick<Libro, 'editore' | 'collana' | 'annoEdizione' | 'isbn'>;

/** Sotto, di un'edizione si sa troppo poco per dire che è proprio la stessa. */
export const CERTEZZA_SUFFICIENTE = 0.5;

const TITOLO_UGUALE = 0.8;
const DIVERSO: Confronto = { classe: 'diverso', punti: 0, certezza: 1 };

// Edizione

const DI_EDITORI = new Set(
  'editore editori editrice editoriale edizioni edizione ed casa libri srl spa s r l p a & e'
    .split(' ')
    .map(perConfrontoOcr),
);
const senza = (parole: string[], togli: Set<string>) => {
  const resto = parole.filter((parola) => !togli.has(parola));
  return resto.length ? resto : parole;
};
const marchio = (testo: string) =>
  senza(paroleDi(testo.replace(/\bBUR\b/i, 'Biblioteca Universale Rizzoli')), DI_EDITORI);

/** `null` se una sta dentro l'altra: `Oscar` e `Oscar classici` possono essere lo stesso o no. */
function stesseParole(a: string[], b: string[]): boolean | null {
  const [x, y] = [new Parole(b, traSalvate).copre(a), new Parole(a, traSalvate).copre(b)];
  if (Math.min(x, y) >= TITOLO_UGUALE) return true;
  return Math.max(x, y) >= 0.9 ? null : false;
}

const isbnDi = (isbn: string | null) => isbn?.replace(/[^\dXx]/g, '').toUpperCase() || null;
/** Le ultime cifre, senza quella di controllo: le stesse in un codice a 10 e in uno a 13. */
export const cuoreIsbn = (isbn: string | null): string | null => {
  const cifre = isbnDi(isbn);
  return cifre && cifre.length >= 10 ? cifre.slice(-10, -1) : null;
};
const stessoIsbn = (a: string | null, b: string | null) => {
  const [x, y] = [cuoreIsbn(a), cuoreIsbn(b)];
  return Boolean(x) && x === y;
};

/** Se due edizioni della stessa opera sono la stessa. Un campo che manca non è un disaccordo. */
export function stessaEdizione(a: Edizione, b: Edizione): { si: boolean; certezza: number } {
  const esiti: [boolean | null, number][] = [
    [
      // `Einaudi` e `Giulio Einaudi editore`: il nome intero comprende quello breve.
      a.editore && b.editore
        ? (stesseParole(marchio(a.editore), marchio(b.editore)) ?? true)
        : null,
      0.4,
    ],
    [a.collana && b.collana ? stesseParole(paroleDi(a.collana), paroleDi(b.collana)) : null, 0.2],
    [a.annoEdizione && b.annoEdizione ? a.annoEdizione === b.annoEdizione : null, 0.4],
  ];
  const contrari = esiti.filter(([esito]) => esito === false).length;
  const certezza = esiti.reduce((t, [esito, quanto]) => t + (esito === null ? 0 : quanto), 0);
  // Un ISBN uguale copre un solo dato scritto male; uno diverso non dice nulla.
  const isbn = stessoIsbn(a.isbn, b.isbn);
  const si = contrari <= (isbn ? 1 : 0);
  return { si, certezza: si ? Math.min(1, certezza + (isbn ? 0.4 : 0)) : 1 };
}

// Persone

/** Nomi russi che in Italia si traducono, come li scrive `traslittera`. */
const NOMI = [
  ['lev', 'leone', 'leo', 'leon'],
  ['fedor', 'fiodor', 'teodoro', 'teodor'],
  ['nicolai', 'nicola'],
  ['micail', 'micele', 'miail'],
  ['alecsandr', 'alecsander', 'alesandro'],
  ['anton', 'antonio'],
  ['petr', 'piotr', 'pietro'],
  ['pavel', 'paolo'],
  ['sergei', 'sergio'],
];
const NOME_COMUNE = new Map(NOMI.flatMap(([primo = '', ...altri]) => altri.map((n) => [n, primo])));

/**
 * Una forma sola per i modi di scrivere un nome russo: `Čechov`, `Chekhov` e `Cechov`; `Tolstoj` e
 * `Tolstoy`. Solo per confrontare: anche gli altri nomi perdono qualche lettera, tutti allo stesso modo.
 */
function traslittera(parola: string): string {
  const forma = parola
    .replace(/shch/g, 'sc')
    .replace(/tch|kh|ch|ts|tz|k/g, 'c')
    .replace(/w/g, 'v')
    .replace(/[jy]/g, 'i')
    .replace(/x/g, 'cs')
    .replace(/ph/g, 'f')
    .replace(/h/g, '')
    .replace(/ie/g, 'e')
    .replace(/(.)\1+/g, '$1')
    .replace(/(?<=[eo])f$/, 'v');
  return NOME_COMUNE.get(forma) ?? forma;
}

export interface Persona {
  parole: string[];
  cognome: string[];
}
const nomeInParole = (nome: string) =>
  perConfronto(nome).split(' ').map(traslittera).map(perConfrontoOcr).filter(Boolean);

export const personaDi = (nome: string): Persona => ({
  parole: nomeInParole(nome),
  cognome: nomeInParole(cognome(nome)),
});

/** Quanto due nomi possono essere la stessa persona, da 0 a 1. */
export function stessaPersona(a: Persona, b: Persona): number {
  const [breve, lungo] = a.parole.length <= b.parole.length ? [a, b] : [b, a];
  const libere = [...lungo.parole];
  let [esatte, iniziali, simili] = [0, 0, 0];
  const prendi = (va: (altra: string) => boolean) => {
    const i = libere.findIndex(va);
    if (i >= 0) libere.splice(i, 1);
    return i >= 0;
  };
  // Prima le parole intere: un'iniziale non deve prendersi il cognome.
  for (const parola of [...breve.parole].sort((x, y) => y.length - x.length)) {
    if (prendi((altra) => altra === parola)) parola.length > 1 ? esatte++ : iniziali++;
    else if (
      prendi((altra) => (parola.length === 1 || altra.length === 1) && altra[0] === parola[0])
    ) {
      iniziali++;
    } else if (parola.length >= 5 && prendi((altra) => traSalvate(parola, altra) > 0)) simili++;
    else return 0;
  }
  // Una lettera sbagliata nel cognome si perdona solo se il nome torna.
  if (!esatte && !(simili && iniziali)) return 0;
  if (breve.parole.length === 1 && !lungo.cognome.includes(breve.parole[0] ?? '')) return 0;
  return 1 - 0.1 * simili - 0.02 * iniziali;
}

// Titolo

/** Sottotitoli che non dicono quale libro è. */
const GENERICHE = new Set(
  (
    'romanzo racconti racconto novelle novella poesie versi teatro saggio saggi lettere opere ' +
    'edizione integrale nuova traduzione testo originale fronte illustrata'
  )
    .split(' ')
    .map(perConfrontoOcr),
);
/** Un titolo originale fatto solo di queste non dice di che opera si tratta. */
const RACCOLTE = new Set(
  'racconti opere poesie lettere rasskazy stories short tales poems letters erzahlungen contes'
    .split(' ')
    .map(perConfrontoOcr),
);
const dice = (parola: string) => peso(parola) >= 3;
/** Come si scrive il volume: `vol. 1` e `volume primo` si confrontano come numeri, non come parole. */
const DEL_VOLUME =
  /^(?:vol|volume|tomo|parte|libro|\d{1,2}|[ivx]{1,5}|(?:prim|second|terz|quart|quint|sest|settim|ottav|non)[oa])$/;

/** Le stesse parole da tutte e due le parti: nessuna che conti può mancare. */
function stessoTesto(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  if (a.join('') === b.join('')) return 1;
  const [diA, diB] = [new Parole(a, traSalvate), new Parole(b, traSalvate)];
  const manca = (parole: string[], dove: Parole) =>
    parole.some((parola) => dice(parola) && !dove.credito(parola));
  if (manca(a, diB) || manca(b, diA)) return 0;
  return Math.min(diB.copre(a), diA.copre(b));
}

interface Scheda {
  titolo: string[];
  /** Il titolo fino al primo punto o due punti, e tutto il resto. */
  testa: string[];
  coda: string[];
  originale: string[];
  volume: number | null;
  persone: Persona[];
}
const schede = new WeakMap<Libro, Scheda>();

function schedaDi(libro: Libro): Scheda {
  const pronta = schede.get(libro);
  if (pronta) return pronta;
  const { titolo, sottotitolo, titoloOriginale, autori, curatori } = libro;
  const volume = volumeDi(titolo, true) ?? volumeDi(sottotitolo ?? '');
  const parole = (...testi: (string | null)[]) =>
    paroleDi(
      ...testi.map((testo) =>
        perConfronto(testo ?? '')
          .split(' ')
          .filter((parola) => volume === null || !DEL_VOLUME.test(parola))
          .join(' '),
      ),
    );
  const [testa = '', ...resto] = titolo.split(/[.:;(–—]\s+|\s[-–—(]\s?/);
  const originale = paroleDi(titoloOriginale);
  const scheda: Scheda = {
    titolo: parole(titolo),
    testa: parole(testa),
    coda: parole(...resto, sottotitolo).filter((p) => !GENERICHE.has(p) && !COMUNI.has(p)),
    originale: originale.every((p) => RACCOLTE.has(p) || !dice(p)) ? [] : originale,
    volume,
    // Un'antologia può avere solo un curatore.
    persone: (autori.length ? autori : curatori)
      .map(personaDi)
      .filter(({ parole }) => parole.length > 0),
  };
  schede.set(libro, scheda);
  return scheda;
}

/** Quanto due titoli sono lo stesso. Un sottotitolo può esserci da una parte sola, non essere diverso. */
function stessoTitolo(a: Scheda, b: Scheda): number {
  const code = a.coda.length && b.coda.length ? stessoTesto(a.coda, b.coda) : null;
  if (code !== null && code < 0.6) {
    // Può essere spezzato in due modi: `A. B` come titolo, oppure `A` con sottotitolo `B`.
    return stessoTesto([...a.testa, ...a.coda], [...b.testa, ...b.coda]);
  }
  return Math.max(stessoTesto(a.titolo, b.titolo), stessoTesto(a.testa, b.testa));
}

/** Gli autori di un libro, o i curatori se non ne ha, pronti per `stessaPersona`. */
export const personeDi = (libro: Libro): Persona[] => schedaDi(libro).persone;

/**
 * Le parole di un titolo, senza articoli, e quelle che possono dire di che libro si tratta: senza
 * `racconti` o `lettere`, a meno che non ci sia altro.
 */
export function paroleImportanti(...testi: (string | null)[]) {
  const tutte = paroleDi(...testi).filter((parola) => !COMUNI.has(parola));
  const dicono = tutte.filter((parola) => dice(parola) && !GENERICHE.has(parola));
  return { tutte, importanti: dicono.length ? dicono : tutte };
}

export function confronta(uno: Libro, altro: Libro): Confronto {
  const [a, b] = [schedaDi(uno), schedaDi(altro)];
  const copia = stessaOrigine(uno, altro);
  // Se il volume è detto da una parte sola, l'altro può essere quello intero, o il primo.
  if (a.volume !== b.volume && !(copia && !(a.volume && b.volume))) return DIVERSO;
  if (copia) return { classe: 'stessa-edizione', punti: 1, certezza: 1 };

  const noti = a.persone.length > 0 && b.persone.length > 0;
  let persone = 1;
  if (noti) {
    persone = Math.max(
      ...a.persone.flatMap((una) => b.persone.map((altra) => stessaPersona(una, altra))),
    );
    if (!persone) return DIVERSO;
  }
  const isbn = stessoIsbn(uno.isbn, altro.isbn);
  let titolo = stessoTitolo(a, b);
  if (isbn && titolo < TITOLO_UGUALE) {
    const simile = somiglianza(a.titolo.join(' '), b.titolo.join(' '));
    if (simile >= 0.7) titolo = TITOLO_UGUALE;
  }
  if (!noti) {
    // Senza autori serve un titolo quasi uguale; se uno ce li ha, che non sia una parola qualunque.
    const lungo = a.titolo.reduce((t, parola) => t + peso(parola), 0) >= 9;
    const nessuno = !a.persone.length && !b.persone.length;
    if (titolo < 0.95 || !(nessuno || lungo || isbn)) return DIVERSO;
  }
  const punti = titolo * persone;
  if (titolo >= TITOLO_UGUALE) {
    const { si, certezza } = stessaEdizione(uno, altro);
    if (!si) return { classe: 'altra-edizione', punti: punti * 0.9, certezza };
    return { classe: 'stessa-edizione', punti, certezza: certezza * (noti ? 1 : 0.6) };
  }
  // Lo stesso libro può avere un altro titolo in un'altra traduzione.
  const originale = noti ? stessoTesto(a.originale, b.originale) : 0;
  if (originale < 0.9) return DIVERSO;
  return { classe: 'altra-edizione', punti: 0.8 * originale * persone, certezza: 1 };
}

export interface Uguale extends Confronto {
  libro: Libro;
}

/** La parola che dice di più: la più lunga, la stessa in tutti e due i libri se il titolo è uguale. */
const spicca = (parole: string[]): string[] =>
  [...parole].sort((a, b) => b.length - a.length || (a < b ? -1 : 1)).slice(0, 1);

/** Con che cosa un libro si può cercare: basta averne una in comune per essere confrontati. */
function chiaviDi(libro: Libro): string[] {
  const { testa, originale, persone } = schedaDi(libro);
  const isbn = isbnDi(libro.isbn)?.slice(-10, -1);
  return [
    ...originiDi(libro).map((id) => `=${id}`),
    ...persone.flatMap((persona) => persona.cognome.map((parola) => `@${parola}`)),
    // Il titolo serve se il nome manca, è scritto male o ha il cognome davanti.
    ...spicca(testa),
    ...spicca(originale),
    ...(isbn ? [`#${isbn}`] : []),
  ];
}

/**
 * Le altre edizioni e le altre copie di un libro tra molti, dalla più simile. Senza guardare ogni
 * coppia: si preparano una volta, e poi si chiede quante volte serve.
 */
export function cercaUguali(tra: Libro[]): (libro: Libro) => Uguale[] {
  const perChiave = new Map<string, Libro[]>();
  for (const libro of tra) {
    for (const chiave of new Set(chiaviDi(libro))) {
      const altri = perChiave.get(chiave);
      if (altri) altri.push(libro);
      else perChiave.set(chiave, [libro]);
    }
  }
  return (libro) => {
    const candidati = new Set(chiaviDi(libro).flatMap((chiave) => perChiave.get(chiave) ?? []));
    candidati.delete(libro);
    return [...candidati]
      .map((altro) => ({ libro: altro, ...confronta(libro, altro) }))
      .filter(({ classe }) => classe !== 'diverso')
      .sort(
        (x, y) =>
          Number(y.classe === 'stessa-edizione') - Number(x.classe === 'stessa-edizione') ||
          y.punti - x.punti ||
          y.certezza - x.certezza ||
          (x.libro.id < y.libro.id ? -1 : 1),
      );
  };
}

/** Il più vecchio per primo. È lo stesso su ogni dispositivo: due unioni fatte insieme concordano. */
export const inOrdine = (a: Libro, b: Libro): [Libro, Libro] => {
  const chiave = ({ creatoIl, id }: Libro) => `${creatoIl ?? ''} ${id}`;
  return chiave(a) <= chiave(b) ? [a, b] : [b, a];
};

const distinti = (a: Libro, b: Libro) =>
  [b.id, ...b.uniti].some((id) => a.distintoDa.includes(id)) ||
  [a.id, ...a.uniti].some((id) => b.distintoDa.includes(id));

/** Coppie di miei libri che sembrano lo stesso, tranne quelle di cui si è già detto di no. */
export function possibiliDoppioni(miei: Libro[]): [Libro, Libro][] {
  const uguali = cercaUguali(miei);
  return miei.flatMap((libro) =>
    uguali(libro).flatMap(({ libro: altro, classe }): [Libro, Libro][] => {
      const coppia = inOrdine(libro, altro);
      const daDire = classe === 'stessa-edizione' && coppia[0] === libro && !distinti(libro, altro);
      return daDire ? [coppia] : [];
    }),
  );
}
