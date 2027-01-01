import { dataParzialeValida } from './date';
import { slug } from './normalizza';
import { type Destinazione, RECENSIONE_MASSIMA, TESTO_MASSIMO } from './schemi';

// Il file che Goodreads dà con «Export Library»: dal testo alle sue righe, già nella forma dell'app.
// Tutto ciò che contiene è testo. Che cosa farne, guardando i libri che ci sono già, lo dice `importa.ts`.

/** Un'esportazione vera pesa circa 200 byte a libro, più le recensioni. */
export const PESO_MASSIMO = 10_000_000;
/** Ogni libro è almeno due file nell'archivio del circolo, che ne può elencare un numero limitato. */
export const LIBRI_MASSIMI = 5_000;
const PAGINE_MASSIME = 99_999;

/** Un libro del file. */
export interface Riga {
  /** Il codice di Goodreads: serve solo a distinguere le righe. */
  codice: string;
  titolo: string;
  sottotitolo: string | null;
  autore: string | null;
  /** La serie, tolta dal titolo. */
  altro: string | null;
  editore: string | null;
  annoEdizione: number | null;
  pagine: number | null;
  isbn: string | null;
  /** Lo scaffale principale: a che punto è la lettura. */
  scaffale: string;
  etichette: string[];
  voto: number | null;
  /** Aveva un quarto di stella, che qui non c'è. */
  abbassato: boolean;
  fine: string | null;
  recensione: string;
  spoiler: boolean;
}

export interface FileGoodreads {
  righe: Riga[];
  /** Quelle che non si leggono, con il numero di riga nel file e il titolo, se si capisce. */
  illeggibili: { riga: number; titolo: string | null }[];
  /** Quante volte torna un libro già letto più su. */
  ripetute: number;
  /** Quanti libri hanno una nota privata. Il testo non esce da qui. */
  note: number;
}

const NULLA = 'Non è cambiato nulla.';
const NON_GOODREADS = `Questo non è il file di Goodreads: serve quello che si scarica da «Export Library». ${NULLA}`;

/** Chi ha riaperto il file con un foglio di calcolo può averlo salvato con un'altra codifica. */
export function inTesto(byte: Uint8Array): string {
  if (byte.length > PESO_MASSIMO) {
    throw new Error(`Questo file è troppo grande per essere quello di Goodreads. ${NULLA}`);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(byte);
  } catch {
    return new TextDecoder('windows-1252').decode(byte);
  }
}

// CSV

/** I campi della riga che comincia in `da`, e dove finisce. `null` se le virgolette non si chiudono. */
function campiDa(
  testo: string,
  da: number,
  separatore: string,
): { campi: string[]; fine: number } | null {
  const campi: string[] = [];
  let i = da;
  for (;;) {
    let campo = '';
    if (testo[i] === '"') {
      i++;
      for (;;) {
        const chiude = testo.indexOf('"', i);
        if (chiude < 0) return null;
        campo += testo.slice(i, chiude);
        i = chiude + 1;
        if (testo[i] !== '"') break;
        campo += '"';
        i++;
      }
    }
    let fine = i;
    while (fine < testo.length && testo[fine] !== separatore && testo[fine] !== '\n') fine++;
    campi.push(campo + testo.slice(i, fine).replace(/\r$/, ''));
    if (testo[fine] !== separatore) return { campi, fine: Math.min(fine + 1, testo.length) };
    i = fine + 1;
  }
}

// Le colonne si cercano per nome: Goodreads ne ha aggiunte e tolte più volte.
const OBBLIGATORIE = ['book id', 'title', 'author', 'exclusive shelf'] as const;
type Colonna =
  | (typeof OBBLIGATORIE)[number]
  | 'isbn'
  | 'isbn13'
  | 'my rating'
  | 'publisher'
  | 'number of pages'
  | 'year published'
  | 'date read'
  | 'bookshelves'
  | 'my review'
  | 'spoiler'
  | 'private notes';

function intestazione(testo: string) {
  for (const separatore of [',', ';', '\t']) {
    const letta = campiDa(testo, 0, separatore);
    const nomi = letta?.campi.map((nome) => nome.trim().toLowerCase()) ?? [];
    if (letta && OBBLIGATORIE.every((nome) => nomi.includes(nome))) {
      const posti = new Map(nomi.map((nome, i) => [nome, i]));
      return { separatore, posti, quante: nomi.length, fine: letta.fine };
    }
  }
  throw new Error(NON_GOODREADS);
}

/** Legge il file scelto. Se non va bene lancia un errore da mostrare così com'è. */
export function leggiGoodreads(intero: string): FileGoodreads {
  const testo = intero.replace(/^\uFEFF/, '');
  const { separatore, posti, quante, fine } = intestazione(testo);
  const file: FileGoodreads = { righe: [], illeggibili: [], ripetute: 0, note: 0 };
  const visti = new Set<string>();
  const libro = new RegExp(`\\n"?\\d+"?${separatore}`, 'g');
  let da = 0;
  let numero = 1;
  const avanza = (a: number) => {
    for (let i = da; i < a; i++) if (testo[i] === '\n') numero++;
    da = a;
  };
  avanza(fine);
  while (da < testo.length) {
    const letta = campiDa(testo, da, separatore);
    const campi = letta?.campi ?? [];
    if (letta && campi.every((campo) => !campo.trim())) {
      avanza(letta.fine);
      continue;
    }
    const valore = (colonna: Colonna) => campi[posti.get(colonna) ?? -1]?.trim() ?? '';
    // Con una colonna in meno, o spostata, non si sa più che cosa è che cosa.
    const intera =
      campi.length >= quante &&
      campi.slice(quante).every((campo) => !campo.trim()) &&
      /^\d+$/.test(valore('book id'));
    const riga = intera ? interpreta(valore) : null;
    if (!letta || !riga) {
      const titolo = intera || campi.length > 1 ? unito(valore('title')).slice(0, 80) : '';
      file.illeggibili.push({ riga: numero, titolo: titolo || null });
      // Virgolette rotte possono aver inghiottito i libri dopo: si riparte dal primo che si riconosce.
      libro.lastIndex = da;
      const prossimo = libro.exec(testo);
      avanza(prossimo ? prossimo.index + 1 : testo.length);
      continue;
    }
    avanza(letta.fine);
    if (visti.has(riga.codice)) {
      file.ripetute++;
      continue;
    }
    visti.add(riga.codice);
    if (valore('private notes')) file.note++;
    file.righe.push(riga);
  }
  if (!file.righe.length && !file.illeggibili.length) {
    throw new Error(`In questo file non c’è nessun libro. ${NULLA}`);
  }
  if (file.righe.length > LIBRI_MASSIMI) {
    throw new Error(
      `In questo file ci sono più di ${LIBRI_MASSIMI} libri: sono troppi per l’app. ${NULLA}`,
    );
  }
  // Uno scaffale principale non è anche un'etichetta, nemmeno per i libri che stanno altrove.
  const principali = new Set(file.righe.map(({ scaffale }) => slug(scaffale)));
  for (const riga of file.righe) {
    riga.etichette = riga.etichette.filter((nome) => !principali.has(slug(nome)));
  }
  return file;
}

// Le colonne

const unito = (testo: string) => testo.replace(/\s+/g, ' ').trim();

function interpreta(valore: (colonna: Colonna) => string): Riga | null {
  const { titolo, sottotitolo, altro } = dividiTitolo(valore('title'));
  const autore = unito(valore('author')) || null;
  const editore = unito(valore('publisher')) || null;
  const html = valore('my review');
  const recensione = testoSemplice(html);
  const lunghi = [titolo, sottotitolo, autore, editore, altro, valore('bookshelves')];
  if (!titolo || recensione.length > RECENSIONE_MASSIMA) return null;
  if (lunghi.some((testo) => testo && testo.length > TESTO_MASSIMO)) return null;
  const pagine = intero(valore('number of pages'));
  const anno = valore('year published');
  const { voto, abbassato } = leggiVoto(valore('my rating'));
  return {
    codice: valore('book id'),
    titolo,
    sottotitolo,
    autore,
    altro,
    editore,
    annoEdizione: /^\d{4}$/.test(anno) && dataParzialeValida(anno) ? Number(anno) : null,
    pagine: pagine && pagine <= PAGINE_MASSIME ? pagine : null,
    isbn: leggiIsbn(valore('isbn13')) ?? leggiIsbn(valore('isbn')),
    scaffale: unito(valore('exclusive shelf')),
    etichette: [...new Set(valore('bookshelves').split(',').map(unito).filter(Boolean))].filter(
      (nome) => !scaffaleNoto(nome),
    ),
    voto,
    abbassato,
    fine: leggiData(valore('date read')),
    recensione,
    spoiler:
      recensione !== '' &&
      (/<spoiler\b/i.test(html) || !/^(?:|false|no|0)$/i.test(valore('spoiler'))),
  };
}

const intero = (testo: string) => (/^\d{1,9}$/.test(testo) && Number(testo)) || null;

/** `Il titolo: il sottotitolo (La serie, #2)`. Senza `#` una parentesi può essere parte del titolo. */
function dividiTitolo(scritto: string) {
  let titolo = unito(scritto);
  let altro: string | null = null;
  const serie = /^(.*\S)\s*\(([^()]*#[^()]*)\)$/.exec(titolo);
  if (serie) {
    titolo = serie[1] ?? '';
    altro = `Serie: ${unito(serie[2] ?? '')}`;
  }
  const taglio = /^(.*?\S)\s*:\s+(.+)$/.exec(titolo);
  return { titolo: taglio?.[1] ?? titolo, sottotitolo: taglio?.[2] ?? null, altro };
}

/** `="9788800000000"`. Riaperto con un foglio di calcolo può essere `9,78E+12`: allora non si sa più. */
function leggiIsbn(testo: string): string | null {
  const cifre = testo.replace(/[="'\s-]/g, '').toUpperCase();
  return /^(?:97[89]\d{10}|\d{9}[\dX])$/.test(cifre) ? cifre : null;
}

/** Lo zero è nessun voto, e i quarti scendono alla mezza stella sotto. Sotto la prima non c'è nulla. */
function leggiVoto(testo: string): { voto: number | null; abbassato: boolean } {
  const scritto = Number(testo.replace(',', '.'));
  if (!(scritto > 0 && scritto <= 5)) return { voto: null, abbassato: false };
  const voto = Math.max(0.5, Math.floor(scritto * 2) / 2);
  return { voto, abbassato: voto !== scritto };
}

function leggiData(testo: string): string | null {
  const data = testo.replaceAll('/', '-');
  return dataParzialeValida(data) ? data : null;
}

const SEGNI: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: '’',
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  agrave: 'à',
  egrave: 'è',
  eacute: 'é',
  igrave: 'ì',
  ograve: 'ò',
  ugrave: 'ù',
};

/** Una recensione di Goodreads è HTML: restano le parole e gli a capo. */
export function testoSemplice(html: string): string {
  return html
    .replace(/\r\n?/g, '\n')
    .replace(/<br\b[^<>]*>\n?/gi, '\n')
    .replace(/<\/(?:p|div|blockquote|li|h\d)\s*>\n?/gi, '\n\n')
    .replace(/<\/?[a-z][^<>]*>/gi, '')
    .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,6}));/gi, (tutto, dieci, sedici, nome) => {
      if (nome) return SEGNI[nome.toLowerCase()] ?? tutto;
      const codice = dieci ? Number(dieci) : Number.parseInt(sedici, 16);
      return codice >= 32 && codice <= 0x10ffff ? String.fromCodePoint(codice) : '';
    })
    .replace(/[^\S\n]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Gli scaffali

const NOTI: Record<string, Destinazione> = {
  read: 'letto',
  'currently-reading': 'in-lettura',
  'to-read': 'desiderato',
};
/** Goodreads non ha uno scaffale per i libri lasciati a metà: ognuno lo chiama a modo suo. */
const LASCIATI =
  /^(?:dnf|did-?n(?:o|-)?t-finish(?:ed)?|(?:not|never|un)-?finished|abandoned|gave-up|given-up|(?:non|mai)-finit[oi]|abbandonat[oi]|interrott[oi]|lasciat[oi](?:-a-meta)?|mollat[oi])$/;

/** Dove va un libro di questo scaffale; `null` se bisogna chiederlo. */
export function scaffaleNoto(nome: string): Destinazione | null {
  const chiave = slug(nome);
  return NOTI[chiave] ?? (LASCIATI.test(chiave) ? 'abbandonato' : null);
}
