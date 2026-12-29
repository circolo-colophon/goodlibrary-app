import { oggi } from './date';
import type { Lettura, Libro, Utente } from './schemi';

/** Un'altra persona che usa la stessa libreria. */
export interface Amico {
  login: string;
  nome: string;
  /** I suoi: quelli che ha inserito, segnato o che ha in casa. */
  libri: Libro[];
  /** Quanti di questi sono anche miei, con la stessa regola. */
  inComune: number;
}

/** Tutti tranne `io`, in ordine di nome. Chi ha solo letture, senza profilo, si chiama col login. */
export function amiciDi(
  libri: Libro[],
  letture: Lettura[],
  utenti: Utente[],
  io: string | null,
): Amico[] {
  const suoi = new Map<string, Set<string>>();
  const segna = (login: string | null, id: string) => {
    if (login) suoi.set(login, (suoi.get(login) ?? new Set()).add(id));
  };
  for (const { creatoDa, id } of libri) segna(creatoDa, id);
  for (const { utente, libroId } of letture) segna(utente, libroId);
  for (const { login, copie } of utenti) for (const id of copie) segna(login, id);

  const nomi = new Map(utenti.map(({ login, nome }) => [login, nome]));
  // Chi ha solo inserito un libro e poi se n'è andato non è un amico da mostrare.
  const persone = new Set([...nomi.keys(), ...letture.map(({ utente }) => utente)]);
  const miei = (io && suoi.get(io)) || new Set<string>();
  return [...persone]
    .filter((login) => login !== io)
    .map((login) => {
      const sue = libri.filter(({ id }) => suoi.get(login)?.has(id));
      return {
        login,
        nome: nomi.get(login) ?? login,
        libri: sue,
        inComune: sue.filter(({ id }) => miei.has(id)).length,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it') || (a.login < b.login ? -1 : 1));
}

export const FATTI = ['iniziato', 'finito', 'abbandonato', 'recensito'] as const;
export type Fatto = (typeof FATTI)[number];

export interface Attivita {
  id: string;
  fatto: Fatto;
  libro: Libro;
  lettura: Lettura;
  /** Come l'ha scritta la persona, anche parziale; `null` se non l'ha detto. */
  data: string | null;
  /** La recensione si mostra qui: sta in un'attività sola. */
  conRecensione: boolean;
}

const giorno = (istante: string | null) => (istante ? oggi(new Date(istante)) : null);

/**
 * Che cosa hanno fatto gli altri, dal più recente. Conta la data di lettura e non quando è stata
 * scritta: chi inserisce i libri letti dieci anni fa non riempie l'elenco. Senza data si va al
 * giorno in cui la lettura è comparsa.
 */
export function attivita(libri: Libro[], letture: Lettura[], io: string | null): Attivita[] {
  const perId = new Map(libri.map((libro) => [libro.id, libro]));
  const tutte: (Attivita & { quando: string })[] = [];
  for (const lettura of letture) {
    const libro = perId.get(lettura.libroId);
    if (!libro || lettura.utente === io || lettura.stato === 'da-leggere') continue;
    const { stato, inizio, fine } = lettura;
    const sue: { fatto: Fatto; data: string | null }[] = [];
    if (inizio || stato === 'in-lettura') sue.push({ fatto: 'iniziato', data: inizio });
    if (stato === 'letto') sue.push({ fatto: 'finito', data: fine });
    if (stato === 'abbandonato') sue.push({ fatto: 'abbandonato', data: fine });
    const scritta = lettura.recensione.trim() !== '';
    const recensito = scritta ? giorno(lettura.recensitoIl) : null;
    // Finito e recensito lo stesso giorno, o prima ancora di finire, è una notizia sola.
    const aParte =
      recensito !== null &&
      (stato === 'in-lettura' || !fine || recensito.slice(0, fine.length) > fine);
    if (aParte) sue.push({ fatto: 'recensito', data: recensito });
    sue.forEach(({ fatto, data }, i) => {
      tutte.push({
        id: `${lettura.id}-${fatto}`,
        fatto,
        libro,
        lettura,
        data,
        conRecensione: scritta && i === sue.length - 1,
        quando: data ?? giorno(lettura.creatoIl) ?? '',
      });
    });
  }
  return tutte
    .sort((a, b) => {
      if (a.quando !== b.quando) return a.quando < b.quando ? 1 : -1;
      if (a.lettura.id !== b.lettura.id) return a.lettura.id < b.lettura.id ? 1 : -1;
      return FATTI.indexOf(b.fatto) - FATTI.indexOf(a.fatto);
    })
    .map(({ quando: _, ...una }) => una);
}
