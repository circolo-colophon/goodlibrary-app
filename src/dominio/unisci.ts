import { type CampiLibro, giaDritta, modificaLibro } from './crea';
import { assicuraModificabile, stessoValore } from './formato';
import { perConfronto, tuttoMaiuscolo } from './normalizza';
import type { Libro } from './schemi';
import { originiDi } from './stesso';

// Due doppioni diventano un libro solo: `tieni` resta, `togli` sparisce. Codice puro.

/** I dati che descrivono il libro, nell'ordine in cui si mostrano. */
const DATI = [
  'titolo',
  'sottotitolo',
  'autori',
  'curatori',
  'traduttori',
  'editore',
  'collana',
  'numeroCollana',
  'annoEdizione',
  'annoPrimaEdizione',
  'edizione',
  'ristampa',
  'annoStampa',
  'titoloOriginale',
  'pagine',
  'isbn',
  'altro',
] as const satisfies (keyof Libro)[];
export type CampoUnito = (typeof DATI)[number];
export type Lato = 'tieni' | 'togli';
export type ScelteUnione = { [C in CampoUnito | 'copertina']?: Lato };

const vuoto = (valore: unknown) =>
  valore === null || valore === '' || (Array.isArray(valore) && !valore.length);
const inParole = (valore: unknown) =>
  perConfronto(Array.isArray(valore) ? valore.join(', ') : String(valore));
const maiuscolo = (valore: unknown) => tuttoMaiuscolo([valore].flat().join(' '));

/** Quale dei due valori resta; `null` se sono davvero diversi e deve dirlo chi li ha scritti. */
function resta(tieni: unknown, togli: unknown): Lato | null {
  if (vuoto(togli) || stessoValore(tieni, togli)) return 'tieni';
  if (vuoto(tieni)) return 'togli';
  if (inParole(tieni) !== inParole(togli)) return null;
  // Cambiano solo maiuscole, accenti o punteggiatura: non è una domanda da fare.
  return maiuscolo(tieni) && !maiuscolo(togli) ? 'togli' : 'tieni';
}

export interface DaDecidere {
  /** Campi con due valori diversi: si sceglie. */
  diversi: CampoUnito[];
  /** Campi che ha solo il libro che sparisce: passano da soli a quello che resta. */
  aggiunti: CampoUnito[];
  /** Hanno tutti e due la copertina. */
  copertina: boolean;
}

export function daDecidere(tieni: Libro, togli: Libro): DaDecidere {
  const esiti = DATI.map((campo) => ({ campo, lato: resta(tieni[campo], togli[campo]) }));
  return {
    diversi: esiti.flatMap(({ campo, lato }) => (lato === null ? [campo] : [])),
    aggiunti: esiti.flatMap(({ campo, lato }) =>
      lato === 'togli' && vuoto(tieni[campo]) ? [campo] : [],
    ),
    copertina: tieni.copertina && togli.copertina,
  };
}

/** Da quale dei due viene la copertina del libro unito; `null` se nessuno ce l'ha. */
export function latoCopertina(tieni: Libro, togli: Libro, scelte: ScelteUnione): Lato | null {
  if (!tieni.copertina || !togli.copertina) {
    return tieni.copertina ? 'tieni' : togli.copertina ? 'togli' : null;
  }
  if (!scelte.copertina) throw new Error('Scegli quale copertina tenere.');
  return scelte.copertina;
}

/** Il libro che resta, con i dati scelti. I generi si sommano. */
export function unisciLibri(
  tieni: Libro,
  togli: Libro,
  scelte: ScelteUnione,
  login: string | null,
  quando = new Date(),
): Libro {
  assicuraModificabile(togli);
  const campi: Partial<CampiLibro> = {};
  const prendi = <C extends CampoUnito>(campo: C, da: Libro) => {
    (campi as Pick<Libro, C>)[campo] = da[campo];
  };
  for (const campo of DATI) {
    const lato = resta(tieni[campo], togli[campo]) ?? scelte[campo];
    if (!lato) throw new Error('Manca la scelta per un campo.');
    if (lato === 'togli') prendi(campo, togli);
  }
  if (latoCopertina(tieni, togli, scelte) === 'togli') {
    campi.copertina = true;
    campi.copertinaDa = togli.copertinaDa;
    campi.copertinaDritta = giaDritta(togli);
  }
  const suoi = [tieni.id, togli.id];
  return modificaLibro(
    tieni,
    {
      ...campi,
      generi: [...tieni.generi, ...togli.generi],
      operaId: tieni.operaId ?? togli.operaId,
      uniti: [...tieni.uniti, togli.id, ...originiDi(togli)].filter((id) => id !== tieni.id),
      distintoDa: [...tieni.distintoDa, ...togli.distintoDa].filter((id) => !suoi.includes(id)),
      daCompletare: tieni.daCompletare && togli.daCompletare,
    },
    login,
    quando,
  );
}

/** Questi li scrive l'app, o seguono l'immagine: non si rimettono a posto campo per campo. */
const A_PARTE: string[] = [
  'schema',
  'id',
  'creatoDa',
  'creatoIl',
  'modificatoDa',
  'modificatoIl',
  'uniti',
  'distintoDa',
  'copertina',
  'copertinaDa',
  'copertinaDritta',
] satisfies (keyof Libro)[];

/**
 * Il libro rimasto com'era prima dell'unione. Ciò che si è cambiato dopo non si tocca; l'immagine
 * torna solo se `conCopertina`.
 */
export function separa(
  attuale: Libro,
  prima: Libro,
  dopo: Libro,
  conCopertina: boolean,
  login: string | null,
  quando = new Date(),
): Libro {
  const [ora, era, unito] = [attuale, prima, dopo].map((l) => l as unknown as Dati) as [
    Dati,
    Dati,
    Dati,
  ];
  const campi: Dati = {};
  for (const campo of Object.keys(unito)) {
    if (A_PARTE.includes(campo) || stessoValore(era[campo], unito[campo])) continue;
    if (stessoValore(ora[campo], unito[campo])) campi[campo] = era[campo];
  }
  const senza = (campo: 'uniti' | 'distintoDa') => [
    ...attuale[campo].filter((id) => !dopo[campo].includes(id) || prima[campo].includes(id)),
    ...prima[campo].filter((id) => !dopo[campo].includes(id)),
  ];
  const { copertina, copertinaDa, copertinaDritta } = prima;
  return modificaLibro(
    attuale,
    {
      ...(campi as Partial<CampiLibro>),
      uniti: senza('uniti'),
      distintoDa: senza('distintoDa'),
      ...(conCopertina && { copertina, copertinaDa, copertinaDritta }),
    },
    login,
    quando,
  );
}
type Dati = Record<string, unknown>;
