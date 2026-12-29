import { slug } from './normalizza';

/** Alfabeto di Crockford: 32 simboli, senza quelli che si confondono (i, l, o, u). */
const ALFABETO = '0123456789abcdefghjkmnpqrstvwxyz';

// Gli id finiscono in un percorso: niente punti, barre o altro che possa uscire dalla cartella.
export const ID_LIBRO = /^(?=.{8,100}$)[a-z0-9]+(?:-[a-z0-9]+)*-[a-z0-9]{6}$/;
export const ID_LETTURA = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;
export const LOGIN = /^[a-z0-9][a-z0-9-]{0,38}$/;

function casuali(quanti: number): string {
  // 256 è multiplo di 32: il resto non favorisce nessun simbolo.
  return Array.from(crypto.getRandomValues(new Uint8Array(quanti)), (n) => ALFABETO[n % 32]).join(
    '',
  );
}

/** Accorcia senza troncare una parola a metà, se possibile. */
function accorcia(testo: string, massimo: number): string {
  if (testo.length <= massimo) return testo;
  const taglio = testo.lastIndexOf('-', massimo);
  return testo.slice(0, taglio > 0 ? taglio : massimo);
}

/** `Anna Verdi` e `Verdi, Anna` danno entrambi `Verdi`. */
export function cognome(autore: string): string {
  const [prima = '', dopo] = autore.split(',');
  return dopo === undefined ? (autore.trim().split(/\s+/).at(-1) ?? '') : prima;
}

/** Si genera una volta sola: l'id non cambia mai, nemmeno se poi si corregge il titolo. */
export function nuovoIdLibro(libro: {
  titolo: string;
  autori?: string[] | undefined;
  annoEdizione?: number | null | undefined;
}): string {
  const parti = [
    accorcia(slug(cognome(libro.autori?.[0] ?? '')), 25),
    accorcia(slug(libro.titolo), 50),
    libro.annoEdizione?.toString() ?? '',
  ].filter(Boolean);
  return [...(parti.length ? parti : ['libro']), casuali(6)].join('-');
}

/** ULID: 48 bit di tempo e 80 casuali. In ordine alfabetico è anche in ordine di creazione. */
export function nuovoIdLettura(quando: Date = new Date()): string {
  let tempo = quando.getTime();
  let testa = '';
  for (let i = 0; i < 10; i++) {
    testa = ALFABETO[tempo % 32] + testa;
    tempo = Math.floor(tempo / 32);
  }
  return (testa + casuali(16)).toUpperCase();
}

/** GitHub non distingue le maiuscole nei login; noi li teniamo sempre minuscoli. */
export function normalizzaLogin(login: string): string {
  return login.toLowerCase();
}
