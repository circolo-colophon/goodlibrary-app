import { cercaUguali } from './confronta';
import { oggi } from './date';
import { desiderati } from './libreria';
import { cinqueDi } from './personale';
import type { Lettura, Libro, Utente } from './schemi';
import { eMio } from './stesso';

/** Un'altra persona, con la sua libreria. */
export interface Amico {
  login: string;
  nome: string;
  /** Com'è scritto nel profilo: si legge con `emblemaDi`. */
  emblema?: unknown;
  /** I libri che la rappresentano, già pronti. */
  cinque: Libro[];
  /** C'è solo se ha deciso di mostrarlo: si legge con `exlibrisDi`. */
  exlibris?: unknown;
  libri: Libro[];
  /** Quelli che ha davvero, senza la lista dei desideri. */
  posseduti: Libro[];
  /** Quanti di questi li ho anch'io, nella mia libreria, in qualunque edizione. */
  inComune: number;
  /** Quanti dei libri in comune li ho in un'altra edizione. */
  altreEdizioni: number;
}

/** Tutti tranne `io`, in ordine di nome. Chi non ha un profilo si chiama col login. */
export function amiciDi(
  libri: Libro[],
  letture: Lettura[],
  utenti: Utente[],
  io: string | null,
): Amico[] {
  const profili = new Map(utenti.map((utente) => [utente.login, utente]));
  const perPersona = new Map<string, Libro[]>();
  for (const login of [...profili.keys(), ...letture.map(({ utente }) => utente)]) {
    perPersona.set(login, []);
  }
  for (const libro of libri) {
    if (!libro.creatoDa) continue;
    const suoi = perPersona.get(libro.creatoDa);
    if (suoi) suoi.push(libro);
    else perPersona.set(libro.creatoDa, [libro]);
  }
  const voluti = desiderati(libri, letture);
  const ha = ({ id }: Libro) => !voluti.has(id);
  const miei = cercaUguali(libri.filter((libro) => eMio(libro, io) && ha(libro)));
  return [...perPersona]
    .filter(([login]) => login !== io)
    .map(([login, suoi]) => {
      // Il primo è il più vicino: basta avere anche la stessa edizione.
      const posseduti = suoi.filter(ha);
      const comuni = posseduti.flatMap((libro) => miei(libro)[0] ?? []);
      return {
        login,
        nome: profili.get(login)?.nome ?? login,
        emblema: profili.get(login)?.emblema,
        cinque: cinqueDi({ login, cinque: profili.get(login)?.cinque }, posseduti, voluti),
        exlibris: profili.get(login)?.exlibris,
        libri: suoi,
        posseduti,
        inComune: comuni.length,
        altreEdizioni: comuni.filter(({ classe }) => classe === 'altra-edizione').length,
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
 * giorno in cui la lettura è comparsa, tranne per quelle importate: sono vecchie, e arrivano tutte insieme.
 */
export function attivita(libri: Libro[], letture: Lettura[], io: string | null): Attivita[] {
  const perId = new Map(libri.map((libro) => [libro.id, libro]));
  const tutte: (Attivita & { quando: string })[] = [];
  for (const lettura of letture) {
    const libro = perId.get(lettura.libroId);
    if (!libro || libro.creatoDa !== lettura.utente) continue;
    if (lettura.utente === io || lettura.stato === 'da-leggere') continue;
    const { stato, inizio, fine, importata } = lettura;
    let sue: { fatto: Fatto; data: string | null }[] = [];
    if (inizio || stato === 'in-lettura') sue.push({ fatto: 'iniziato', data: inizio });
    if (stato === 'letto') sue.push({ fatto: 'finito', data: fine });
    if (stato === 'abbandonato') sue.push({ fatto: 'abbandonato', data: fine });
    if (importata) sue = sue.filter(({ data }) => data !== null);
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
