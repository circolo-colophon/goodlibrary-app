import {
  cercaUguali,
  cuoreIsbn,
  type Persona,
  paroleImportanti,
  personaDi,
  personeDi,
  stessaPersona,
} from './confronta';
import { conDestinazione, creaLettura, creaLibro } from './crea';
import { confrontaDate } from './date';
import type { FileGoodreads, Riga } from './goodreads';
import { scaffaleNoto } from './goodreads';
import { dallaPiuRecente } from './libreria';
import { perConfronto } from './normalizza';
import { Parole, traSalvate } from './parole';
import type { Destinazione, Lettura, Libro } from './schemi';

// Un file di Goodreads davanti ai miei libri: quali mancano, quali ci sono, su quali serve una
// risposta. `confronta.ts` resta l'unico giudizio su due libri. Qui si aggiunge ciò che vale solo per
// un'importazione: un libro di troppo si nota tra mille, e una domanda in più costa un tocco.

export interface Simile {
  libro: Libro;
  /** È un altro libro dello stesso file, e non uno mio. */
  nelFile: boolean;
}

export interface Voce {
  riga: Riga;
  /** Il libro come si aggiungerebbe, con gli autori scritti come nei miei. */
  libro: Libro;
}
export interface DaGuardare extends Voce {
  simili: Simile[];
}
export interface Presente extends Voce {
  mio: Libro;
  altraEdizione: boolean;
}
export interface Divisi {
  nuovi: Voce[];
  guardare: DaGuardare[];
  presenti: Presente[];
}

/** Quanti libri simili si mostrano per una domanda. */
const SIMILI_MASSIMI = 3;
/** Un nome con una lettera diversa può essere un'altra persona: non si riscrive. */
const STESSO_NOME = 0.95;

/** Persone raggruppate per le parole del nome: due grafie ne hanno quasi sempre una uguale. */
class PerNome<V> {
  readonly #voci = new Map<string, Set<V>>();

  aggiungi(persona: Persona, valore: V): void {
    for (const parola of persona.parole) {
      const altri = this.#voci.get(parola);
      if (altri) altri.add(valore);
      else this.#voci.set(parola, new Set([valore]));
    }
  }

  cerca(persone: Persona[]): Set<V> {
    return new Set(
      persone.flatMap(({ parole }) => parole.flatMap((p) => [...(this.#voci.get(p) ?? [])])),
    );
  }
}

const stessoAutore = (a: Libro, b: Libro): boolean =>
  personeDi(a).some((una) => personeDi(b).some((altra) => stessaPersona(una, altra) > 0));

/** Con un titolo fatto solo di segni, o un nome di una lettera, `confronta` non può dire nulla. */
const identico = ({ titolo, autori }: Libro) => JSON.stringify([titolo, autori]);

/** Cerca un libro del file tra altri, preparati una volta sola. */
function cercatore(tra: Libro[]) {
  const uguali = cercaUguali(tra);
  const perIsbn = new Map<string, Libro[]>();
  const perAutore = new PerNome<Libro>();
  const identici = new Map(tra.map((libro) => [identico(libro), libro]));
  const parole = new Map<Libro, { tutte: Parole; importanti: string[] }>();
  const paroleDi = (libro: Libro) => {
    let sue = parole.get(libro);
    if (!sue) {
      const titoli = [libro.titolo, libro.sottotitolo, libro.titoloOriginale];
      const { tutte, importanti } = paroleImportanti(...titoli);
      sue = { tutte: new Parole(tutte, traSalvate), importanti };
      parole.set(libro, sue);
    }
    return sue;
  };
  for (const libro of tra) {
    const isbn = cuoreIsbn(libro.isbn);
    if (isbn) perIsbn.set(isbn, [...(perIsbn.get(isbn) ?? []), libro]);
    for (const persona of personeDi(libro)) perAutore.aggiungi(persona, libro);
  }
  const conIsbn = (libro: Libro) => perIsbn.get(cuoreIsbn(libro.isbn) ?? '') ?? [];
  return {
    /** Quelli che sono lo stesso libro, dal più vicino. */
    stessi(libro: Libro): { libro: Libro; altraEdizione: boolean }[] {
      const certi = new Set(conIsbn(libro).filter((altro) => stessoAutore(libro, altro)));
      const uguale = identici.get(identico(libro));
      const trovati = uguali(libro);
      if (uguale && !trovati.length) certi.add(uguale);
      return [
        ...[...certi].map((altro) => ({ libro: altro, altraEdizione: false })),
        ...trovati
          .filter((trovato) => !certi.has(trovato.libro))
          .map((trovato) => ({
            libro: trovato.libro,
            altraEdizione: trovato.classe === 'altra-edizione',
          })),
      ];
    },
    /** Quelli che potrebbero esserlo: stesso autore e una parola del titolo, o solo l'ISBN. */
    simili(libro: Libro): Libro[] {
      const sue = paroleDi(libro);
      const voti = new Map<Libro, number>(conIsbn(libro).map((altro) => [altro, 1000]));
      for (const altro of perAutore.cerca(personeDi(libro))) {
        const altre = paroleDi(altro);
        const comuni = Math.max(
          altre.tutte.copre(sue.importanti),
          sue.tutte.copre(altre.importanti),
        );
        if (comuni > 0 && !voti.has(altro) && stessoAutore(libro, altro)) voti.set(altro, comuni);
      }
      return [...voti].sort(([, a], [, b]) => b - a).map(([altro]) => altro);
    },
  };
}

/** Come un autore è già scritto nei miei libri: la grafia più vicina, poi la più usata. */
function nomiMiei(miei: Libro[]): (nome: string) => string {
  const volte = new Map<string, number>();
  for (const { autori, curatori } of miei) {
    for (const nome of [...autori, ...curatori]) volte.set(nome, (volte.get(nome) ?? 0) + 1);
  }
  const perNome = new PerNome<{ nome: string; persona: Persona; quante: number }>();
  for (const [nome, quante] of volte) {
    const persona = personaDi(nome);
    perNome.aggiungi(persona, { nome, persona, quante });
  }
  const noti = new Map<string, string>();
  return (nome) => {
    let mio = noti.get(nome);
    if (mio === undefined) {
      const persona = personaDi(nome);
      const [primo] = [...perNome.cerca([persona])]
        .map((altro) => ({ ...altro, punti: stessaPersona(persona, altro.persona) }))
        .filter(({ punti }) => punti >= STESSO_NOME)
        .sort((a, b) => b.punti - a.punti || b.quante - a.quante || (a.nome < b.nome ? -1 : 1));
      mio = volte.has(nome) ? nome : (primo?.nome ?? nome);
      noti.set(nome, mio);
    }
    return mio;
  };
}

/** Divide i libri del file. `miei` sono solo i libri di chi importa. */
export function dividi(file: Pick<FileGoodreads, 'righe'>, miei: Libro[]): Divisi {
  const lavoro = dividiAPassi(file, miei);
  for (;;) {
    const passo = lavoro.next();
    if (passo.done) return passo.value;
  }
}

/** Lo stesso, fermandosi dopo ogni libro: con migliaia di libri un telefono ci mette dei secondi. */
export function* dividiAPassi(
  { righe }: Pick<FileGoodreads, 'righe'>,
  miei: Libro[],
): Generator<undefined, Divisi> {
  const tra = cercatore(miei);
  const nome = nomiMiei(miei);
  const esito: Divisi = { nuovi: [], guardare: [], presenti: [] };
  const mancano: Voce[] = [];
  for (const riga of righe) {
    const { titolo, sottotitolo, autore, editore, annoEdizione, pagine, isbn, altro } = riga;
    const autori = autore ? [nome(autore)] : [];
    const campi = { titolo, sottotitolo, autori, editore, annoEdizione, pagine, isbn, altro };
    const voce = { riga, libro: creaLibro(campi, null) };
    const [stesso] = tra.stessi(voce.libro);
    if (stesso) {
      esito.presenti.push({ ...voce, mio: stesso.libro, altraEdizione: stesso.altraEdizione });
    } else mancano.push(voce);
    yield;
  }
  const nelFile = cercatore(mancano.map(({ libro }) => libro));
  const prima = new Set<Libro>();
  for (const voce of mancano) {
    const simili = [
      ...tra.simili(voce.libro).map((libro) => ({ libro, nelFile: false })),
      // Solo i quasi certi: i volumi di una serie hanno sempre una parola in comune.
      ...nelFile
        .stessi(voce.libro)
        .filter(({ libro }) => prima.has(libro))
        .map(({ libro }) => ({ libro, nelFile: true })),
    ];
    prima.add(voce.libro);
    if (simili.length) esito.guardare.push({ ...voce, simili: simili.slice(0, SIMILI_MASSIMI) });
    else esito.nuovi.push(voce);
    yield;
  }
  return esito;
}

/** Gli scaffali di cui bisogna chiedere, con quanti libri hanno. */
export function scaffaliIgnoti(voci: Voce[]): Map<string, number> {
  const ignoti = new Map<string, number>();
  for (const { riga } of voci) {
    if (scaffaleNoto(riga.scaffale)) continue;
    ignoti.set(riga.scaffale, (ignoti.get(riga.scaffale) ?? 0) + 1);
  }
  return ignoti;
}

/** Solo un libro finito, o lasciato, ha una fine: per gli altri è quella di una lettura di prima. */
export const finisce = (dove: Destinazione) => dove === 'letto' || dove === 'abbandonato';

/** Il libro e la lettura da scrivere. `etichette` sono quelle che uso già. */
export function daScrivere(
  { riga, libro }: Voce,
  dove: Destinazione,
  io: string,
  etichette: ReadonlyMap<string, string> = new Map(),
  quando = new Date(),
): { libro: Libro; lettura: Lettura } {
  // Un libro che si desidera soltanto non si può fotografare.
  const nuovo = creaLibro({ ...libro, daCompletare: dove !== 'desiderato' }, io, quando);
  const { voto, recensione, spoiler, fine } = riga;
  const lettura = creaLettura(
    {
      libroId: nuovo.id,
      utente: io,
      ...conDestinazione(dove),
      fine: finisce(dove) ? fine : null,
      voto,
      recensione,
      spoiler,
      etichette: riga.etichette.map((nome) => etichette.get(perConfronto(nome)) ?? nome),
      importata: true,
    },
    quando,
  );
  // Quando la recensione è stata scritta non si sa: di sicuro non oggi.
  return { libro: nuovo, lettura: { ...lettura, recensitoIl: null } };
}

/** Le etichette che uso già: `da-rileggere` diventa la mia `da rileggere`. */
export const etichetteUsate = (letture: Lettura[]): Map<string, string> =>
  new Map(letture.flatMap(({ etichette }) => etichette.map((e) => [perConfronto(e), e] as const)));

// Date

export interface DataPrecisa {
  libro: Libro;
  lettura: Lettura;
  fine: string;
}
export interface DataDiversa {
  libro: Libro;
  mia: string;
  sua: string;
}

/**
 * Dove Goodreads sa il giorno e l'app solo l'anno, o il mese. Se dicono due anni diversi si mostrano
 * e basta. `letture` sono le mie.
 */
export function datePrecise(
  coppie: { riga: Riga; mio: Libro }[],
  letture: Lettura[],
): { precise: DataPrecisa[]; diverse: DataDiversa[] } {
  const finite = new Map<string, Lettura[]>();
  for (const lettura of letture) {
    if (lettura.stato !== 'letto' || !lettura.fine) continue;
    finite.set(lettura.libroId, [...(finite.get(lettura.libroId) ?? []), lettura]);
  }
  const [precise, diverse] = [new Map<string, DataPrecisa>(), new Map<string, DataDiversa>()];
  for (const { riga, mio } of coppie) {
    const sua = riga.fine;
    const dove = scaffaleNoto(riga.scaffale);
    if (sua?.length !== 10 || (dove && !finisce(dove))) continue;
    const mie = dallaPiuRecente(finite.get(mio.id) ?? []);
    const concordi = mie.filter(({ fine }) => fine && confrontaDate(fine, sua) === 0);
    if (concordi.some(({ fine }) => fine === sua)) continue;
    const [lettura] = concordi;
    if (lettura) {
      const { inizio } = lettura;
      if (inizio && confrontaDate(sua, inizio) < 0) continue;
      if (!precise.has(lettura.id)) precise.set(lettura.id, { libro: mio, lettura, fine: sua });
    } else if (mie[0]?.fine && !mie.some(({ fine }) => fine?.slice(0, 4) === sua.slice(0, 4))) {
      diverse.set(mio.id, { libro: mio, mia: mie[0].fine, sua });
    }
  }
  return { precise: [...precise.values()], diverse: [...diverse.values()] };
}
