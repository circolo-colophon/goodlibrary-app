import { istante } from './date';
import { assicuraModificabile, leggi } from './formato';
import { normalizzaLogin, nuovoIdLettura, nuovoIdLibro } from './id';
import {
  type Amicizie,
  type Citazione,
  type Destinazione,
  type Lettura,
  type Libro,
  type Utente,
  VERSIONE_SCHEMA,
} from './schemi';
import { origineDi } from './stesso';

type Automatici = 'schema' | 'id' | 'creatoDa' | 'creatoIl' | 'modificatoDa' | 'modificatoIl';
export type CampiLibro = Omit<Libro, Automatici>;
export type CampiLettura = Omit<Lettura, Automatici | 'libroId' | 'utente' | 'recensitoIl'>;

/** `login` è `null` finché l'utente non ha collegato GitHub. */
export function creaLibro(
  campi: Partial<CampiLibro> & Pick<Libro, 'titolo'>,
  login: string | null,
  quando = new Date(),
): Libro {
  const [chi, ora] = [login && normalizzaLogin(login), istante(quando)];
  return leggi('libri', {
    ...campi,
    schema: VERSIONE_SCHEMA,
    id: nuovoIdLibro(campi),
    copertinaDa: campi.copertina ? chi : null,
    copertinaDritta: campi.copertina ? (campi.copertinaDritta ?? false) : null,
    creatoDa: chi,
    creatoIl: ora,
    modificatoDa: chi,
    modificatoIl: ora,
  });
}

export function modificaLibro(
  libro: Libro,
  campi: Partial<CampiLibro>,
  login: string | null,
  quando = new Date(),
): Libro {
  assicuraModificabile(libro);
  const { schema, id, copiaDi, creatoDa, creatoIl } = libro;
  return leggi('libri', {
    ...libro,
    ...campi,
    schema,
    id,
    copiaDi,
    creatoDa,
    creatoIl,
    modificatoDa: login && normalizzaLogin(login),
    modificatoIl: istante(quando),
  });
}

/** Il libro dopo che `login` ha messo, sostituito o tolto l'immagine, scegliendone i bordi. */
export const conCopertina = (
  libro: Libro,
  presente: boolean,
  login: string | null,
  quando = new Date(),
): Libro =>
  modificaLibro(
    libro,
    {
      copertina: presente,
      copertinaDa: presente && login ? normalizzaLogin(login) : null,
      copertinaDritta: presente || null,
    },
    login,
    quando,
  );

/** Nei libri salvati senza dirlo vale così: chi scriveva l'autore della copertina la ritagliava. */
export const giaDritta = ({ copertinaDritta, copertinaDa }: Libro): boolean =>
  copertinaDritta ?? copertinaDa !== null;

/** Ciò che vale per ogni edizione di un'opera. */
export const datiOpera = ({ titolo, autori, titoloOriginale, generi }: Libro) => ({
  titolo,
  autori,
  titoloOriginale,
  generi,
});

/**
 * La copia di un libro di un altro, per la libreria di `login`: stessi dati, ma da qui in poi
 * indipendente. Ristampa e anno di stampa restano vuoti: sono della copia di carta dell'altro.
 * `copertina` dice se c'è un'immagine da portare con sé, `dritta` se è già ritagliata sui bordi.
 */
export function copiaLibro(
  libro: Libro,
  copertina: boolean,
  login: string,
  quando = new Date(),
  dritta = giaDritta(libro),
): Libro {
  // Una versione più recente può avere dati che questa non saprebbe copiare bene.
  assicuraModificabile(libro);
  const copiaDi = origineDi(libro);
  return creaLibro(
    {
      ...libro,
      ristampa: null,
      annoStampa: null,
      copiaDi,
      // Con quali altri suoi libri non va confuso riguarda solo lui.
      distintoDa: [],
      copertina,
      copertinaDritta: dritta,
      daCompletare: false,
    },
    login,
    quando,
  );
}

/** Come si scrive in una lettura il posto scelto da chi usa l'app. */
export const conDestinazione = (dove: Destinazione): Pick<Lettura, 'stato' | 'desiderato'> =>
  dove === 'desiderato' ? { stato: 'da-leggere', desiderato: true } : { stato: dove };

const scritta = (recensione = '') => recensione.trim() !== '';

/** Una rilettura è una nuova lettura, con un id proprio. */
export function creaLettura(
  campi: Partial<CampiLettura> & Pick<Lettura, 'libroId' | 'utente' | 'stato'>,
  quando = new Date(),
): Lettura {
  const ora = istante(quando);
  return leggi('letture', {
    ...campi,
    utente: normalizzaLogin(campi.utente),
    schema: VERSIONE_SCHEMA,
    id: nuovoIdLettura(quando),
    recensitoIl: scritta(campi.recensione) ? ora : null,
    creatoIl: ora,
    modificatoIl: ora,
  });
}

/** Dire un altro stato toglie anche il libro dalla lista dei desideri, se non si dice di tenercelo. */
export function modificaLettura(
  lettura: Lettura,
  campi: Partial<CampiLettura>,
  quando = new Date(),
): Lettura {
  assicuraModificabile(lettura);
  const { schema, id, libroId, utente, creatoIl } = lettura;
  const { desiderato: prima, ...resto } = { ...lettura, ...campi };
  const desiderato = campi.stato ? campi.desiderato : prima;
  const ora = istante(quando);
  const cera = scritta(lettura.recensione);
  const ce = scritta(campi.recensione ?? lettura.recensione);
  return leggi('letture', {
    ...resto,
    ...(desiderato && resto.stato === 'da-leggere' && { desiderato }),
    schema,
    id,
    libroId,
    utente,
    recensitoIl: !ce ? null : cera ? lettura.recensitoIl : ora,
    creatoIl,
    modificatoIl: ora,
  });
}

export type CampiCitazione = Pick<Citazione, 'testo' | 'pagina'>;

export function creaCitazione(
  campi: CampiCitazione & Pick<Citazione, 'libroId' | 'utente'>,
  quando = new Date(),
): Citazione {
  const ora = istante(quando);
  return leggi('citazioni', {
    ...campi,
    utente: normalizzaLogin(campi.utente),
    schema: VERSIONE_SCHEMA,
    // Come quelli delle letture: in ordine di creazione, e nuovi per ogni citazione.
    id: nuovoIdLettura(quando),
    creatoIl: ora,
    modificatoIl: ora,
  });
}

export function modificaCitazione(
  citazione: Citazione,
  { testo, pagina }: CampiCitazione,
  quando = new Date(),
): Citazione {
  assicuraModificabile(citazione);
  return leggi('citazioni', { ...citazione, testo, pagina, modificatoIl: istante(quando) });
}

/** Senza `amicizie` il profilo è come quelli di prima che esistessero. */
export function creaUtente(
  login: string,
  nome = login,
  copie: string[] = [],
  amicizie?: Amicizie,
): Utente {
  const dati = { schema: VERSIONE_SCHEMA, login: normalizzaLogin(login), nome, copie };
  return leggi('utenti', amicizie ? { ...dati, amicizie } : dati);
}

/** La stessa lettura su un altro libro della stessa persona: serve quando due doppioni si uniscono. */
export function spostaLettura(lettura: Lettura, libroId: string, quando = new Date()): Lettura {
  assicuraModificabile(lettura);
  return leggi('letture', { ...lettura, libroId, modificatoIl: istante(quando) });
}

export function spostaCitazione(
  citazione: Citazione,
  libroId: string,
  quando = new Date(),
): Citazione {
  assicuraModificabile(citazione);
  return leggi('citazioni', { ...citazione, libroId, modificatoIl: istante(quando) });
}
