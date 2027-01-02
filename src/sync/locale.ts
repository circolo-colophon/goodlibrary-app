import { nelRamo, ripristinaCopertina, shaCopertina } from '../archivio/copertine';
import {
  type Deposito,
  type Tabella,
  type Tabelle,
  tabellaDi,
  type Voce,
  type VoceCopertina,
} from '../archivio/deposito';
import { STATO_SYNC } from '../archivio/identita';
import { leggiSvuotamento, scriviSvuotamento, sospesi } from '../archivio/svuotamento';
import { dimenticaCopertine, vedeCopertina } from '../archivio/visibili';
import { amicoDi } from '../dominio/amicizie';
import { creaUtente, spostaCitazione, spostaLettura } from '../dominio/crea';
import { istante } from '../dominio/date';
import {
  campiDiversi,
  ErroreDati,
  leggi,
  scriviJson,
  solaLettura,
  stessoValore,
} from '../dominio/formato';
import { copertinaRicevuta } from '../dominio/jpeg';
import { analizzaPercorso, idDi, percorsoCopertina, percorsoDi } from '../dominio/percorsi';
import {
  type Citazione,
  type Dati,
  type Lettura,
  type Libro,
  TIPI,
  type Tipo,
} from '../dominio/schemi';
import { shaDiGit } from '../dominio/sha';
import { eMio } from '../dominio/stesso';
import { z } from '../dominio/zod';
import {
  type Allarme,
  chiudiAllarme,
  leggiAllarme,
  type Risposta,
  SOGLIA,
  SOGLIA_CITAZIONI,
  scriviAllarme,
} from './allarme';
import { circolo } from './circolo';
import {
  allinea,
  allineaCopertina,
  applicaScelte,
  type Conflitto,
  fondi,
  lapide,
  pulita,
} from './fondi';
import type { VoceAlbero } from './github';
import type { Azione, Modificato } from './messaggio';

export type TipoFile = Tipo | 'copertine';

export interface FileRemoto {
  tipo: TipoFile;
  id: string;
  percorso: string;
  sha: string;
  peso: number;
}

/** Un file già controllato, da fondere con ciò che c'è qui. */
export type DaRicevere = {
  [T in Tipo]: { tipo: T; percorso: string; sha: string; dati: Dati[T] };
}[Tipo];

const scarto = z.object({ percorso: z.string(), motivo: z.string() });
export type Scarto = z.infer<typeof scarto>;

const statoSync = z.object({
  ramo: z.string(),
  commit: z.string(),
  albero: z.string(),
  /** Versione dei dati che l'app sapeva leggere: se cresce, i file scartati vanno riprovati. */
  schema: z.number(),
  /** Se schema.json esiste già. */
  conSchema: z.boolean(),
  scarti: z.array(scarto),
  /** `null` se il file manca; assente se lo ha scritto una versione che non lo conosceva. */
  circolo: z.object({ sha: z.string(), dati: circolo }).nullable().optional(),
});
export type StatoSync = z.infer<typeof statoSync>;

const vociInviate = z.array(
  z.object({
    tipo: z.enum([...TIPI, 'copertine']),
    id: z.string(),
    /** `null` se il file è stato cancellato. */
    sha: z.string().nullable(),
    dati: z.unknown(),
  }),
);
const invio = z.object({ commit: z.string(), voci: vociInviate });
export type Invio = z.infer<typeof invio>;

/** Un file da inviare. `sha` è quello che avrà su GitHub, `null` se va cancellato. */
export interface Modifica {
  tipo: TipoFile;
  id: string;
  percorso: string;
  sha: string | null;
  /** `null`: cancellato, oppure copertina che GitHub conosce già. */
  contenuto: string | Uint8Array | null;
  dati: unknown;
  descrizione: Modificato;
}

export type ConflittoAperto = { id: string; titolo: string; shaRemoto: string | null } & (
  | { [T in Tipo]: { tipo: T } & Lati<Dati[T]> }[Tipo]
  | { tipo: 'copertine'; locale: Blob }
);
/** `null` se da quella parte è stato cancellato: in quel caso `campi` è vuoto. */
interface Lati<D> {
  locale: D | null;
  remoto: D | null;
  campi: Conflitto[];
}

export type Scelta = 'locale' | 'remoto' | Record<string, 'locale' | 'remoto'>;

/** Un libro che aspetta una decisione dopo aver cancellato tutta la libreria. */
export interface Sospeso {
  id: string;
  titolo: string;
  letture: number;
  citazioni: number;
  /** Le modifiche vengono da un altro dispositivo; altrimenti sono di questo, mai inviate. */
  altrove: boolean;
}

export interface Conteggi {
  daInviare: number;
  conflitti: number;
  /** Modifiche a oggetti di altre persone, di solito importate da una copia: non si inviano. */
  soloQui: number;
}

/** Stanno su un libro della stessa persona, e lo seguono. */
const diUnLibro = (tipo: Tipo) => tipo === 'letture' || tipo === 'citazioni';

const chiave = (tipo: TipoFile, id: string) => `${tipo}/${id}`;

/** I file della repository che l'app conosce. Gli altri si ignorano, i doppioni si segnalano. */
export function riconosci(albero: VoceAlbero[]): {
  file: Map<string, FileRemoto>;
  scarti: Scarto[];
} {
  const file = new Map<string, FileRemoto>();
  const scarti: Scarto[] = [];
  for (const { path: percorso, sha, size: peso = 0 } of albero) {
    const riferimento = analizzaPercorso(percorso);
    if (!riferimento) {
      if (/^(libri|letture|citazioni|utenti|copertine)\//.test(percorso)) {
        scarti.push({ percorso, motivo: 'Nome del file non previsto.' });
      }
      continue;
    }
    const { tipo, id } = riferimento;
    const gia = file.get(chiave(tipo, id));
    if (gia) scarti.push({ percorso, motivo: `Stesso codice di ${gia.percorso}.` });
    else file.set(chiave(tipo, id), { tipo, id, percorso, sha, peso });
  }
  return { file, scarti };
}

/** L'archivio visto dalla sincronizzazione. Ogni metodo è una transazione sola, senza rete. */
export class Locale {
  readonly #deposito: Deposito;
  readonly #login: string;

  constructor(deposito: Deposito, login: string) {
    this.#deposito = deposito;
    this.#login = login;
  }

  /** Ognuno scrive solo la propria libreria: libri, copertine, letture, citazioni e profilo. */
  #mio<T extends Tipo>(tipo: T, dati: Dati[T]): boolean {
    if (tipo === 'libri') return eMio(dati as Libro, this.#login);
    if (tipo === 'utenti') return idDi(tipo, dati) === this.#login;
    return (dati as Lettura | Citazione).utente === this.#login;
  }

  /** Conta anche di chi era su GitHub: cambiare il nome qui non basta a prendersi un libro. */
  #miaVoce<T extends Tipo>(tipo: T, { dati, base }: Voce<Dati[T]>): boolean {
    return this.#mio(tipo, dati) && (!base || this.#mio(tipo, base.dati));
  }

  /** Una copertina è di chi ha il libro, anche se il libro è cancellato. */
  async #mieCopertine(t: Tabelle): Promise<Set<string>> {
    const libri = await t.libri.tutte();
    return new Set(libri.filter((voce) => this.#miaVoce('libri', voce)).map(({ id }) => id));
  }

  // Stato

  stato(): Promise<StatoSync | null> {
    return this.#meta(STATO_SYNC, statoSync);
  }

  /** I dati restano quelli: cambia solo il nome del ramo. Se intanto lo stato è cambiato, non tocca nulla. */
  async cambiaRamo({ ramo, commit }: StatoSync, nuovo: string): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const ora = statoSync.safeParse((await t.meta.leggi(STATO_SYNC))?.valore).data;
      if (ora?.ramo !== ramo || ora.commit !== commit) return;
      await t.meta.scrivi({ id: STATO_SYNC, valore: { ...ora, ramo: nuovo } });
    });
  }

  /** Commit creato ma di cui non si sa ancora se il ramo l'ha raggiunto. */
  invioInSospeso(): Promise<Invio | null> {
    return this.#meta('invio', invio);
  }

  async #meta<V>(id: string, schema: z.ZodType<V>): Promise<V | null> {
    const riga = await this.#deposito.transazione('lettura', (t) => t.meta.leggi(id));
    return schema.safeParse(riga?.valore).data ?? null;
  }

  async annotaInvio(valore: Invio): Promise<void> {
    await this.#deposito.transazione('scrittura', (t) => t.meta.scrivi({ id: 'invio', valore }));
  }

  async dimenticaInvio(): Promise<void> {
    await this.#deposito.transazione('scrittura', (t) => t.meta.elimina('invio'));
  }

  // Ricezione

  /** I file, copertine escluse, che su GitHub sono diversi da come li conosce questo dispositivo. */
  daScaricare(file: Map<string, FileRemoto>): Promise<FileRemoto[]> {
    return this.#deposito.transazione('lettura', async (t) => {
      const noti = new Map<string, string | undefined>();
      for (const tipo of TIPI) {
        for (const voce of await tabellaDi(t, tipo).tutte()) {
          const nota = voce.conflitto ? voce.conflitto.remoto : voce.base;
          noti.set(chiave(tipo, voce.id), nota?.sha);
        }
      }
      return [...file].flatMap(([nome, remoto]) =>
        remoto.tipo !== 'copertine' && noti.get(nome) !== remoto.sha ? [remoto] : [],
      );
    });
  }

  // Cancellazioni sospette

  /**
   * Da chiamare prima di scrivere qualunque cosa ricevuta. `ferma`: i libri di chi usa l'app stanno
   * per sparire e va chiesto; la domanda è già annotata. `rimetti`: ha risposto di tenerli e di
   * rimandarli nel circolo.
   */
  sorveglia(
    file: Map<string, FileRemoto>,
    commit: string,
    riscritta: boolean,
  ): Promise<'via' | 'ferma' | 'rimetti'> {
    return this.#deposito.transazione('scrittura', async (t) => {
      const nota = await leggiAllarme(t, this.#login);
      const { libri, toccati, citazioni } = await this.#colpiti(t, file, riscritta);
      const detto = nota?.scelta === 'toglili' ? nota : null;
      const accettati = new Set(detto && [...detto.libri, ...detto.toccati]);
      const nuovi = [...libri, ...toccati].filter((id) => !accettati.has(id));
      // Una volta in allarme si riparte da soli solo se è tornato tutto: rimetterne quasi tutti non
      // deve bastare a far sparire gli altri.
      const soglia = nota && !detto ? 1 : SOGLIA;
      const passi = citazioni.filter((libroId) => !accettati.has(libroId)).length;
      if (!riscritta && nuovi.length < soglia && passi < SOGLIA_CITAZIONI) return 'via';
      if (nota?.scelta === 'rimetti') return 'rimetti';
      const scelta = nota?.scelta === 'tieni' ? 'tieni' : 'chiedi';
      const nuova = { io: this.#login, commit, riscritta, libri, toccati, scelta } as const;
      if (!stessoValore(nota, nuova)) await scriviAllarme(t, nuova);
      return 'ferma';
    });
  }

  /**
   * I miei libri che, ricevendo `file`, sparirebbero o perderebbero qualcosa. `citazioni` ha il libro
   * di ogni citazione che sparirebbe senza di lui: un libro solo può perderne molte.
   */
  async #colpiti(
    t: Tabelle,
    file: Map<string, FileRemoto>,
    riscritta: boolean,
  ): Promise<{ libri: string[]; toccati: string[]; citazioni: string[] }> {
    const colpita = (tipo: TipoFile, id: string, noto: string | undefined) => {
      const sha = file.get(chiave(tipo, id))?.sha;
      return noto !== undefined && (sha === undefined || (riscritta && sha !== noto));
    };
    // Se il conflitto dice già che altrove è cancellato, la domanda è stata fatta.
    const noto = <D>({ base, conflitto }: Voce<D>) =>
      conflitto ? conflitto.remoto?.sha : base?.sha;
    const libri: string[] = [];
    const toccati = new Set<string>();
    const vivi = new Set<string>();
    for (const voce of await t.libri.tutte()) {
      if (voce.cancellato || !this.#miaVoce('libri', voce)) continue;
      vivi.add(voce.id);
      if (!colpita('libri', voce.id, noto(voce))) continue;
      if (file.has(chiave('libri', voce.id))) toccati.add(voce.id);
      else libri.push(voce.id);
    }
    for (const voce of await t.letture.tutte()) {
      if (voce.cancellato || !this.#miaVoce('letture', voce)) continue;
      if (colpita('letture', voce.id, noto(voce))) toccati.add(voce.dati.libroId);
    }
    const citazioni: string[] = [];
    for (const voce of await t.citazioni.tutte()) {
      if (voce.cancellato || !this.#miaVoce('citazioni', voce)) continue;
      if (!colpita('citazioni', voce.id, noto(voce))) continue;
      toccati.add(voce.dati.libroId);
      citazioni.push(voce.dati.libroId);
    }
    for (const voce of await t.copertine.tutte()) {
      if (voce.cancellato || !nelRamo(voce)) continue;
      if (colpita('copertine', voce.id, voce.base?.sha)) toccati.add(voce.id);
    }
    const spariti = new Set(libri);
    const resta = (id: string) => vivi.has(id) && !spariti.has(id);
    return {
      libri,
      toccati: [...toccati].filter(resta).sort(),
      citazioni: citazioni.filter(resta),
    };
  }

  allarme(): Promise<Allarme | null> {
    return this.#deposito.transazione('lettura', async (t) => {
      const nota = await leggiAllarme(t, this.#login);
      return nota && { ...nota, copertineMancanti: (await this.#soloLi(t)).length };
    });
  }

  async rispondi(scelta: Risposta): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const nota = await leggiAllarme(t, this.#login);
      if (nota) await scriviAllarme(t, { ...nota, scelta });
    });
  }

  async chiudiAllarme(): Promise<void> {
    await this.#deposito.transazione('scrittura', chiudiAllarme);
  }

  /** Le copertine dei miei libri che non sono mai state scaricate su questo dispositivo. */
  copertineSoloLi(): Promise<{ id: string; sha: string }[]> {
    return this.#deposito.transazione('lettura', (t) => this.#soloLi(t));
  }

  async #soloLi(t: Tabelle): Promise<{ id: string; sha: string }[]> {
    const mie = await this.#mieCopertine(t);
    return (await t.copertine.tutte()).flatMap(({ id, dati, base, cancellato }) =>
      !cancellato && !dati && base && mie.has(id) ? [{ id, sha: base.sha }] : [],
    );
  }

  /**
   * Ciò che è mio e non è più su GitHub ci torna come se fosse nuovo, con i byte delle copertine: di
   * una cronologia riscritta GitHub può aver già buttato tutto. Le copertine che non sono nemmeno qui
   * chi chiama ha già provato a scaricarle: sono perse.
   */
  async #rimetti(t: Tabelle, file: Map<string, FileRemoto>): Promise<void> {
    for (const tipo of TIPI) {
      const tabella = tabellaDi(t, tipo);
      for (const voce of await tabella.tutte()) {
        if (voce.cancellato || !this.#miaVoce(tipo, voce)) continue;
        if (!file.has(chiave(tipo, voce.id))) await tabella.scrivi(comeNuova(voce));
      }
    }
    const riscritta = (await leggiAllarme(t, this.#login))?.riscritta;
    const mie = await this.#mieCopertine(t);
    for (const voce of await t.copertine.tutte()) {
      if (voce.cancellato || !mie.has(voce.id)) continue;
      const sha = file.get(chiave('copertine', voce.id))?.sha;
      if (voce.dati && (sha ? riscritta && sha !== shaCopertina(voce) : true)) {
        const { conflitto: _, ...senza } = voce;
        await t.copertine.scrivi({ ...senza, base: sha ? { sha } : null, modificato: true });
      } else if (!voce.dati && !sha) {
        await t.copertine.elimina(voce.id);
        const libro = await t.libri.leggi(voce.id);
        if (!libro || libro.cancellato) continue;
        const dati = { ...libro.dati, copertina: false, copertinaDa: null, copertinaDritta: null };
        await t.libri.scrivi({ ...libro, dati, modificato: true });
      }
    }
    // Se nel profilo c'è il segno di una libreria cancellata, la risposta vale anche per quello.
    const profilo = await t.utenti.leggi(this.#login);
    const segni = profilo?.base?.dati.svuotata ?? [];
    const stato = await leggiSvuotamento(t, this.#login);
    await scriviSvuotamento(t, { ...stato, viste: [...new Set([...stato.viste, ...segni])] });
  }

  /**
   * Fonde i file appena scaricati con ciò che c'è qui, in una transazione sola: ogni scrittura fa
   * rileggere la libreria a chi la sta guardando. Con `rimetti`, di ciò che è mio vale la versione di
   * questo dispositivo, a meno che l'altra sia più recente. Restituisce i file rifiutati.
   */
  riceviInsieme(ricevuti: readonly DaRicevere[], rimetti = false): Promise<Scarto[]> {
    return this.#deposito.transazione('scrittura', async (t) => {
      const scarti: Scarto[] = [];
      for (const { tipo, percorso, sha, dati } of ricevuti) {
        try {
          await this.#accogli(t, tipo, sha, dati, rimetti);
        } catch (errore) {
          // Lo si decide prima di scrivere: di un file rifiutato non resta nulla a metà.
          if (!(errore instanceof ErroreDati)) throw errore;
          scarti.push({ percorso, motivo: errore.message });
        }
      }
      return scarti;
    });
  }

  async #accogli<T extends Tipo>(
    t: Tabelle,
    tipo: T,
    sha: string,
    dati: Dati[T],
    rimetti: boolean,
  ): Promise<void> {
    const id = idDi(tipo, dati);
    const voce = await tabellaDi(t, tipo).leggi(id);
    // Un libro è per sempre di chi lo ha aggiunto: cambiargli nome lo toglierebbe da qui.
    if (voce?.base && this.#miaVoce(tipo, voce) && !this.#mio(tipo, dati)) {
      throw new ErroreDati('non-valido', 'Il file dice di essere di un’altra persona.');
    }
    if (rimetti && voce && !voce.cancellato && this.#miaVoce(tipo, voce)) {
      if (!solaLettura(dati) && quando(voce.dati) >= quando(dati)) {
        const { conflitto: _, ...senza } = voce;
        const modificato = !stessoValore(voce.dati, dati);
        await tabellaDi(t, tipo).scrivi({ ...senza, base: { sha, dati }, modificato });
        return;
      }
    }
    const mio = this.#mio(tipo, dati) && (!voce || this.#miaVoce(tipo, voce));
    await metti(tabellaDi(t, tipo), id, allinea(tipo, id, voce, { sha, dati }, mio));
  }

  /** Ultimo passo della ricezione, tutto insieme: cancellazioni, copertine e nuovo stato. */
  async concludiRicezione(
    file: Map<string, FileRemoto>,
    stato: StatoSync,
    rimetti = false,
  ): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      if (rimetti) await this.#rimetti(t, file);
      else await this.#guardaSvuotamento(t, file);
      for (const tipo of TIPI) await this.#cancellaMancanti(t, tipo, file);

      // Una copertina che non si accetta non cambia quella che c'è, e non conta come cancellata.
      const saltate = new Set(stato.scarti.map(({ percorso }) => percorso));
      const tornate = new Set<string>();
      const presenti = new Map((await t.copertine.tutte()).map((voce) => [voce.id, voce]));
      for (const { tipo, id, sha, percorso } of file.values()) {
        if (tipo !== 'copertine' || presenti.has(id) || saltate.has(percorso)) continue;
        await metti(t.copertine, id, allineaCopertina(id, undefined, sha));
      }
      const mie = await this.#mieCopertine(t);
      for (const [id, voce] of presenti) {
        if (saltate.has(percorsoCopertina(id))) continue;
        const sha = file.get(chiave('copertine', id))?.sha ?? null;
        const nuova = allineaCopertina(id, voce, sha, mie.has(id));
        if (voce.cancellato && voce.modificato && nuova && !nuova.cancellato) tornate.add(id);
        if (!stessaCopertina(voce, nuova)) await metti(t.copertine, id, nuova);
      }
      await this.#ripristinaLibri(t, tornate);
      await this.#riordinaSvuotamento(t, file);
      await t.meta.scrivi({ id: STATO_SYNC, valore: stato });
      await chiudiAllarme(t);
      // Ora si sa anche chi ha tolto l'amicizia.
      await dimenticaCopertine(t);
    });
  }

  /**
   * Da un altro mio dispositivo ho cancellato tutta la libreria. Ciò che qui non ha modifiche da
   * inviare sparisce come sempre; un libro che ne ha resta intero, con tutte le sue letture e
   * citazioni, ma sospeso: decide l'utente.
   */
  async #guardaSvuotamento(t: Tabelle, file: Map<string, FileRemoto>): Promise<void> {
    const riga = await t.utenti.leggi(this.#login);
    const remoto = riga?.conflitto ? riga.conflitto.remoto : riga?.base;
    const segni = remoto?.dati.svuotata ?? [];
    const stato = await leggiSvuotamento(t, this.#login);
    const nuovi = segni.filter((segno) => !stato.viste.includes(segno));
    if (!nuovi.length) return;
    const viste = [...stato.viste, ...nuovi];
    // Al primo collegamento non c'è nulla che possa tornare: i libri aggiunti prima sono nuovi.
    if (!(await t.meta.leggi(STATO_SYNC))) {
      await scriviSvuotamento(t, { ...stato, viste });
      return;
    }
    const tolti = (await t.libri.tutte()).filter(
      (voce) =>
        !voce.cancellato && this.#miaVoce('libri', voce) && !file.has(chiave('libri', voce.id)),
    );
    const letture = (await t.letture.tutte()).filter(
      (voce) => !voce.cancellato && this.#miaVoce('letture', voce),
    );
    const citazioni = (await t.citazioni.tutte()).filter(
      (voce) => !voce.cancellato && this.#miaVoce('citazioni', voce),
    );
    const cambiati = new Set(
      [...letture, ...citazioni].flatMap((voce) => (voce.modificato ? [voce.dati.libroId] : [])),
    );
    const trattenuti: string[] = [];
    for (const voce of tolti) {
      const immagine = await t.copertine.leggi(voce.id);
      const cambiata = immagine?.modificato && !immagine.cancellato;
      if (!voce.modificato && !cambiata && !cambiati.has(voce.id)) continue;
      trattenuti.push(voce.id);
      await t.libri.scrivi(comeNuova(voce));
      for (const lettura of letture) {
        if (lettura.dati.libroId !== voce.id || file.has(chiave('letture', lettura.id))) continue;
        await t.letture.scrivi(comeNuova(lettura));
      }
      for (const citazione of citazioni) {
        if (citazione.dati.libroId !== voce.id) continue;
        if (!file.has(chiave('citazioni', citazione.id))) {
          await t.citazioni.scrivi(comeNuova(citazione));
        }
      }
      if (immagine && !immagine.cancellato && !file.has(chiave('copertine', voce.id))) {
        const { conflitto: _, ...senza } = immagine;
        const base = immagine.base && { ...immagine.base, tolta: true };
        await t.copertine.scrivi({ ...senza, base, modificato: true });
      }
    }
    await scriviSvuotamento(t, {
      ...stato,
      viste,
      tolti: [...stato.tolti, ...tolti.map(({ id }) => id)],
      sospesi: [
        ...stato.sospesi.filter(({ id }) => !trattenuti.includes(id)),
        ...trattenuti.map((id) => ({ id, altrove: false })),
      ],
    });
  }

  /** Dimentica ciò che non serve più: libri tornati per decisione dell'utente, o già cancellati. */
  async #riordinaSvuotamento(t: Tabelle, file: Map<string, FileRemoto>): Promise<void> {
    const stato = await leggiSvuotamento(t, this.#login);
    if (!stato.tolti.length && !stato.sospesi.length) return;
    const vivi = new Set(
      (await t.libri.tutte()).flatMap((voce) => (voce.cancellato ? [] : [voce.id])),
    );
    const tolti = stato.tolti.filter((id) => !vivi.has(id));
    const restano = stato.sospesi.filter(
      // Se il libro è di nuovo su GitHub, la cancellazione è stata annullata da dove era partita.
      ({ id, altrove }) => vivi.has(id) && (altrove || !file.has(chiave('libri', id))),
    );
    await scriviSvuotamento(t, { ...stato, tolti, sospesi: restano });
  }

  /**
   * Un libro cancellato con tutta la libreria, prima che la cancellazione arrivasse agli altri miei
   * dispositivi: da uno di loro è arrivato qualcosa. Torna intero, ma sospeso.
   */
  async #sospendi(t: Tabelle, voce: Voce<Libro>): Promise<void> {
    await ripristinaLibro(t, voce);
    for (const lettura of await t.letture.tutte()) {
      if (!lettura.cancellato || lettura.dati.libroId !== voce.id) continue;
      if (!this.#mio('letture', lettura.dati)) continue;
      const { conflitto, ...senza } = lettura;
      const modificato = !lettura.base || !stessoValore(lettura.dati, lettura.base.dati);
      const viva = { ...senza, cancellato: false, modificato };
      const nuova = conflitto?.remoto
        ? allinea('letture', lettura.id, viva, conflitto.remoto, true)
        : viva;
      await metti(t.letture, lettura.id, nuova);
    }
    for (const citazione of await t.citazioni.tutte()) {
      const { id, dati, base, cancellato } = citazione;
      if (!cancellato || dati.libroId !== voce.id || !this.#mio('citazioni', dati)) continue;
      const modificato = !base || !stessoValore(dati, base.dati);
      await t.citazioni.scrivi({ id, dati, base, modificato, cancellato: false });
    }
  }

  async #cancellaMancanti<T extends Tipo>(
    t: Tabelle,
    tipo: T,
    file: Map<string, FileRemoto>,
  ): Promise<void> {
    const tabella = tabellaDi(t, tipo);
    for (const voce of await tabella.tutte()) {
      if (file.has(chiave(tipo, voce.id)) || (!voce.base && !voce.conflitto)) continue;
      const mio = this.#miaVoce(tipo, voce);
      await metti(tabella, voce.id, allinea(tipo, voce.id, voce, null, mio));
    }
  }

  /**
   * Da fare prima di ogni invio: i libri nati senza un nome prendono il mio, i conflitti che una modifica fatta qui ha sciolto si chiudono, i
   * libri cancellati ma ancora usati tornano, e ciò che è nato e morto qui sparisce.
   */
  async riconcilia(): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      await this.#intesta(t);
      for (const tipo of TIPI) await this.#riesamina(t, tipo);
      const mie = await this.#mieCopertine(t);
      for (const voce of await t.copertine.tutte()) {
        const remoto = voce.conflitto?.remoto;
        if (remoto) {
          const nuova = allineaCopertina(voce.id, voce, remoto.sha, mie.has(voce.id));
          if (!nuova?.conflitto) await metti(t.copertine, voce.id, nuova);
        } else if (voce.cancellato && voce.modificato && !nelRamo(voce)) {
          // Nata e morta qui, oppure ripristinata qui e cancellata di nuovo prima dell'invio.
          const resta = voce.base ? { ...voce, modificato: false } : undefined;
          await metti(t.copertine, voce.id, resta);
        }
      }
      await this.#ripristinaLibri(t, new Set());
    });
  }

  /** Chi aggiunge libri prima di collegarsi non ha ancora un nome da scriverci. */
  async #intesta(t: Tabelle): Promise<void> {
    for (const voce of await t.libri.tutte()) {
      if (voce.dati.creatoDa || voce.base) continue;
      const { modificatoDa } = voce.dati;
      const dati = { ...voce.dati, creatoDa: this.#login };
      await t.libri.scrivi({
        ...voce,
        dati: { ...dati, modificatoDa: modificatoDa ?? this.#login },
      });
    }
  }

  async #riesamina<T extends Tipo>(t: Tabelle, tipo: T): Promise<void> {
    const tabella = tabellaDi(t, tipo);
    for (const voce of await tabella.tutte()) {
      if (voce.conflitto) {
        const mio = this.#miaVoce(tipo, voce);
        const nuova = allinea(tipo, voce.id, voce, voce.conflitto.remoto, mio);
        if (!nuova?.conflitto) await metti(tabella, voce.id, nuova);
      } else if (voce.cancellato && voce.modificato && !voce.base) {
        await metti(tabella, voce.id, lapide(tipo, voce));
      }
    }
  }

  /**
   * Un doppione unito a un altro libro non torna perché altrove lo si è letto, o se ne è copiata una
   * citazione: passano al libro rimasto, come le altre. Se invece i due ci sono ancora, non si tocca nulla.
   */
  async #segueUnioni(t: Tabelle): Promise<void> {
    const libri = await t.libri.tutte();
    const vivi = new Set(libri.flatMap((voce) => (voce.cancellato ? [] : [voce.id])));
    const rimasti = new Map<string, string>();
    for (const voce of libri) {
      if (voce.cancellato || voce.conflitto?.remoto === null || !this.#miaVoce('libri', voce)) {
        continue;
      }
      // Le righe scritte da una versione precedente non hanno il campo.
      for (const id of voce.dati.uniti ?? []) {
        if (!vivi.has(id) && !rimasti.has(id)) rimasti.set(id, voce.id);
      }
    }
    if (!rimasti.size) return;
    for (const voce of await t.letture.tutte()) {
      const nuovo = rimasti.get(voce.dati.libroId);
      if (!nuovo || voce.cancellato || !this.#mio('letture', voce.dati)) continue;
      if (solaLettura(voce.dati)) continue;
      const dati = spostaLettura(voce.dati, nuovo);
      await t.letture.scrivi({ ...voce, dati, modificato: true });
    }
    for (const voce of await t.citazioni.tutte()) {
      const nuovo = rimasti.get(voce.dati.libroId);
      if (!nuovo || voce.cancellato || !this.#mio('citazioni', voce.dati)) continue;
      if (solaLettura(voce.dati)) continue;
      const dati = spostaCitazione(voce.dati, nuovo);
      await t.citazioni.scrivi({ ...voce, dati, modificato: true });
    }
    const profilo = await t.utenti.leggi(this.#login);
    const copie = profilo?.dati.copie ?? [];
    if (!profilo || profilo.cancellato || solaLettura(profilo.dati)) return;
    if (!copie.some((id) => rimasti.has(id))) return;
    const dati = leggi('utenti', {
      ...profilo.dati,
      copie: copie.map((id) => rimasti.get(id) ?? id),
    });
    await t.utenti.scrivi({ ...profilo, dati, modificato: true });
  }

  /**
   * Un mio libro cancellato torna se da un altro mio dispositivo l'ho letto, ne ho copiato una
   * citazione, l'ho segnato tra quelli di carta o ne ho cambiato la copertina. Ciò che fanno gli altri non lo tocca.
   */
  async #ripristinaLibri(t: Tabelle, usati: Set<string>): Promise<void> {
    await this.#segueUnioni(t);
    // Una lettura cancellata altrove e modificata qui conterà solo se l'utente decide di tenerla.
    const vale = <T extends Tipo>(tipo: T, voce: Voce<Dati[T]>) =>
      !voce.cancellato && this.#mio(tipo, voce.dati) && voce.conflitto?.remoto !== null;
    for (const voce of await t.letture.tutte()) {
      if (vale('letture', voce)) usati.add(voce.dati.libroId);
    }
    for (const voce of await t.citazioni.tutte()) {
      if (!vale('citazioni', voce)) continue;
      // Quelle già note a GitHub contano solo se là c'è ancora anche il libro: vedi `#togliRimaste`.
      const { libroId } = voce.dati;
      if (voce.modificato || (await t.libri.leggi(libroId))?.base) usati.add(libroId);
    }
    for (const voce of await t.utenti.tutte()) {
      if (!vale('utenti', voce)) continue;
      for (const id of voce.dati.copie ?? []) usati.add(id);
    }
    for (const voce of await t.copertine.tutte()) {
      if (!voce.cancellato && voce.modificato) usati.add(voce.id);
    }
    const stato = await leggiSvuotamento(t, this.#login);
    const tolti = new Set(stato.tolti);
    if (tolti.size) {
      // Cancellati qui con tutto il resto, ma intanto cambiati altrove.
      for (const { id, cancellato, conflitto } of await t.libri.tutte()) {
        if (tolti.has(id) && cancellato && conflitto?.remoto) usati.add(id);
      }
      for (const { dati, cancellato, conflitto } of await t.letture.tutte()) {
        if (tolti.has(dati.libroId) && cancellato && conflitto?.remoto) usati.add(dati.libroId);
      }
    }
    const daChiedere: string[] = [];
    for (const voce of await t.libri.tutte()) {
      if (!usati.has(voce.id) || !this.#miaVoce('libri', voce)) continue;
      if (voce.cancellato && tolti.has(voce.id)) {
        await this.#sospendi(t, voce);
        daChiedere.push(voce.id);
      } else if (voce.cancellato) await ripristinaLibro(t, voce);
      else if (voce.conflitto?.remoto === null) await tieniLibro(t, voce);
    }
    await this.#togliRimaste(t);
    if (!daChiedere.length) return;
    await scriviSvuotamento(t, {
      ...stato,
      tolti: stato.tolti.filter((id) => !daChiedere.includes(id)),
      sospesi: [
        ...stato.sospesi.filter(({ id }) => !daChiedere.includes(id)),
        ...daChiedere.map((id) => ({ id, altrove: true })),
      ],
    });
  }

  /**
   * Chi cancella un libro cancella anche le sue citazioni, ma una versione di prima dell'app non le
   * conosce e le lascia su GitHub. Una già là, di un libro che là non c'è più, viene da lì: si
   * elimina. Chi ne ha una nuova, infatti, la manda insieme al libro.
   */
  async #togliRimaste(t: Tabelle): Promise<void> {
    for (const voce of await t.citazioni.tutte()) {
      if (voce.cancellato || voce.modificato || solaLettura(voce.dati)) continue;
      if (!this.#miaVoce('citazioni', voce)) continue;
      const libro = await t.libri.leggi(voce.dati.libroId);
      if (!libro?.cancellato || libro.base) continue;
      await t.citazioni.scrivi({ ...voce, modificato: true, cancellato: true });
    }
  }

  /**
   * Il file `utenti/<login>.json` nasce al primo collegamento, se non esiste già. Chi arriva ora
   * non è amico di nessuno, a parte chi amministra.
   */
  async assicuraProfilo(nome: string, scarti: Scarto[]): Promise<void> {
    const dati = creaUtente(this.#login, nome, [], amicoDi([]));
    if (scarti.some(({ percorso }) => percorso === percorsoDi('utenti', dati))) return;
    await this.#deposito.transazione('scrittura', async (t) => {
      if (await t.utenti.leggi(this.#login)) return;
      const voce = { id: this.#login, dati, base: null, modificato: true, cancellato: false };
      await t.utenti.scrivi(voce);
    });
  }

  // Invio

  async daInviare(): Promise<Modifica[]> {
    return (await this.#esamina()).modifiche;
  }

  async conteggi(): Promise<Conteggi> {
    const { modifiche, conflitti, soloQui } = await this.#esamina();
    // Un libro e la sua copertina, per chi guarda, sono una modifica sola.
    const libri = new Set(modifiche.filter((m) => m.tipo === 'libri').map((m) => m.id));
    const contate = modifiche.filter((m) => m.tipo !== 'copertine' || !libri.has(m.id));
    return { daInviare: contate.length, conflitti, soloQui };
  }

  #esamina(): Promise<{ modifiche: Modifica[]; conflitti: number; soloQui: number }> {
    return this.#deposito.transazione('lettura', async (t) => {
      const stato = statoSync.safeParse((await t.meta.leggi(STATO_SYNC))?.valore).data;
      // Di un file scartato non si conosce la versione su GitHub: inviare la nostra la perderebbe.
      const fermi = new Set(stato?.scarti.map(({ percorso }) => percorso));
      const modifiche: Modifica[] = [];
      let conflitti = 0;
      let soloQui = 0;

      // Dopo aver cancellato tutta la libreria: di questi libri non parte nulla finché non si decide.
      const fermati = await sospesi(t, this.#login);
      conflitti += fermati.size;

      const libri = new Map((await t.libri.tutte()).map((voce) => [voce.id, voce]));
      const titolo = (id: string) => libri.get(id)?.dati.titolo ?? null;
      // Finché non si decide su una lettura, il libro che usa non si può cancellare.
      const trattenuti = new Set<string>();
      for (const { conflitto, dati } of await t.letture.tutte()) {
        if (conflitto) trattenuti.add(dati.libroId);
      }
      for (const { conflitto } of await t.utenti.tutte()) {
        for (const id of conflitto?.remoto?.dati.copie ?? []) trattenuti.add(id);
      }

      for (const tipo of TIPI) {
        for (const voce of await tabellaDi(t, tipo).tutte()) {
          if (voce.conflitto) conflitti++;
          if (voce.conflitto || !voce.modificato || (voce.cancellato && !voce.base)) continue;
          if (!this.#miaVoce(tipo, voce)) {
            soloQui++;
            continue;
          }
          if (tipo === 'libri' && voce.cancellato && trattenuti.has(voce.id)) continue;
          if (tipo === 'libri' && fermati.has(voce.id)) continue;
          if (diUnLibro(tipo) && fermati.has((voce.dati as Lettura | Citazione).libroId)) continue;
          const modifica = prepara(tipo, voce, titolo);
          if (modifica && !fermi.has(modifica.percorso)) modifiche.push(modifica);
        }
      }
      const mie = await this.#mieCopertine(t);
      for (const voce of await t.copertine.tutte()) {
        if (voce.conflitto) conflitti++;
        if (voce.conflitto || !voce.modificato || (voce.cancellato && !nelRamo(voce))) continue;
        if (!mie.has(voce.id)) {
          // Insieme al suo libro, per chi guarda, è una modifica sola.
          if (!libri.get(voce.id)?.modificato) soloQui++;
          continue;
        }
        if (fermati.has(voce.id)) continue;
        if (voce.cancellato && (trattenuti.has(voce.id) || libri.get(voce.id)?.conflitto)) continue;
        modifiche.push(preparaCopertina(voce, titolo(voce.id)));
      }
      return { modifiche, conflitti, soloQui };
    });
  }

  /**
   * Segna come arrivate le modifiche di un commit. Ciò che nel frattempo è cambiato di nuovo resta
   * da inviare. Senza `stato` aggiorna solo gli oggetti: serve quando il ramo è già andato oltre.
   */
  async segnaInviate(voci: Invio['voci'], stato: StatoSync | null): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      for (const { tipo, id, sha, dati } of voci) {
        if (tipo === 'copertine') await segnaCopertina(t.copertine, id, sha);
        else await segnaOggetto(t, tipo, id, sha, dati);
      }
      if (stato) await t.meta.scrivi({ id: STATO_SYNC, valore: stato });
      await t.meta.elimina('invio');
    });
  }

  // Conflitti

  sospesi(): Promise<Sospeso[]> {
    return this.#deposito.transazione('lettura', async (t) => {
      const letture = (await t.letture.tutte()).filter(({ cancellato }) => !cancellato);
      const citazioni = (await t.citazioni.tutte()).filter(({ cancellato }) => !cancellato);
      const trovati: Sospeso[] = [];
      for (const [id, { altrove }] of await sospesi(t, this.#login)) {
        const titolo = (await t.libri.leggi(id))?.dati.titolo ?? 'Libro senza titolo';
        const quante = (voci: { dati: { libroId: string } }[]) =>
          voci.filter(({ dati }) => dati.libroId === id).length;
        trovati.push({
          id,
          titolo,
          letture: quante(letture),
          citazioni: quante(citazioni),
          altrove,
        });
      }
      return trovati;
    });
  }

  conflitti(): Promise<ConflittoAperto[]> {
    return this.#deposito.transazione('lettura', async (t) => {
      const aperti: ConflittoAperto[] = [];
      const titoloLibro = async (id: string) =>
        (await t.libri.leggi(id))?.dati.titolo ?? 'Libro senza titolo';
      for (const tipo of TIPI) {
        for (const voce of await tabellaDi(t, tipo).tutte()) {
          if (!voce.conflitto) continue;
          const { remoto } = voce.conflitto;
          const locale = voce.cancellato ? null : voce.dati;
          const campi =
            locale && remoto
              ? fondi(tipo, voce.base?.dati ?? null, locale, remoto.dati).conflitti
              : [];
          // Già sciolto da una modifica fatta qui: si chiuderà alla prossima sincronizzazione.
          if (locale && remoto && !campi.length) continue;
          const titolo =
            tipo === 'libri'
              ? (voce.dati as Libro).titolo
              : diUnLibro(tipo)
                ? await titoloLibro((voce.dati as Lettura | Citazione).libroId)
                : voce.id;
          aperti.push({
            tipo,
            id: voce.id,
            titolo,
            shaRemoto: remoto?.sha ?? null,
            locale,
            remoto: remoto?.dati ?? null,
            campi,
          } as ConflittoAperto);
        }
      }
      for (const { id, dati, conflitto } of await t.copertine.tutte()) {
        if (!conflitto?.remoto || !dati) continue;
        const locale = new Blob([dati], { type: 'image/jpeg' });
        const shaRemoto = conflitto.remoto.sha;
        aperti.push({ tipo: 'copertine', id, titolo: await titoloLibro(id), shaRemoto, locale });
      }
      return aperti;
    });
  }

  /**
   * Applica la decisione dell'utente. `shaRemoto` è la versione che aveva davanti: se nel
   * frattempo ne è arrivata un'altra non si decide nulla.
   */
  async risolvi(
    { tipo, id, shaRemoto }: { tipo: TipoFile; id: string; shaRemoto: string | null },
    scelta: Scelta,
    quando = new Date(),
  ): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      if (tipo === 'copertine') {
        const voce = await t.copertine.leggi(id);
        const remoto = controllaAttuale(voce, shaRemoto);
        if (!voce || !remoto) return;
        const { conflitto: _, ...senza } = voce;
        const nuova = scelta === 'remoto' ? pulita(id, null, remoto) : { ...senza, base: remoto };
        await t.copertine.scrivi(nuova);
      } else await this.#risolviOggetto(t, tipo, id, shaRemoto, scelta, istante(quando));
    });
  }

  async #risolviOggetto<T extends Tipo>(
    t: Tabelle,
    tipo: T,
    id: string,
    shaRemoto: string | null,
    scelta: Scelta,
    ora: string,
  ): Promise<void> {
    const tabella = tabellaDi(t, tipo);
    const voce = await tabella.leggi(id);
    const remoto = controllaAttuale(voce, shaRemoto);
    if (!voce) return;
    const { conflitto: _, ...senza } = voce;

    if (!remoto) {
      if (scelta === 'remoto') await metti(tabella, id, lapide(tipo, voce));
      else if (tipo === 'libri') await tieniLibro(t, voce as Voce<Libro>);
      else await tabella.scrivi({ ...senza, base: null });
      return;
    }
    if (voce.cancellato) {
      if (scelta === 'locale') await tabella.scrivi({ ...senza, base: remoto });
      else if (tipo === 'libri') await ripristinaLibro(t, voce as Voce<Libro>);
      else await tabella.scrivi(pulita(id, remoto.dati, remoto));
      return;
    }
    const base = voce.base?.dati ?? null;
    const { conflitti } = fondi(tipo, base, voce.dati, remoto.dati);
    const scelte =
      typeof scelta === 'string'
        ? Object.fromEntries(conflitti.map(({ campo }) => [campo, scelta]))
        : scelta;
    const decisi = applicaScelte(tipo, base, voce.dati, remoto.dati, scelte);
    if (!campiDiversi(decisi, remoto.dati).length) {
      await tabella.scrivi(pulita(id, remoto.dati, remoto));
      return;
    }
    const firma =
      tipo === 'libri'
        ? { modificatoDa: this.#login, modificatoIl: ora }
        : diUnLibro(tipo)
          ? { modificatoIl: ora }
          : {};
    const dati = leggi(tipo, { ...decisi, ...firma });
    await tabella.scrivi({ id, dati, base: remoto, modificato: true, cancellato: false });
  }

  // Copertine

  /** SHA della copertina che c'è solo su GitHub, `null` se è già qui, non esiste o non si può vedere. */
  copertinaMancante(id: string): Promise<string | null> {
    return this.#deposito.transazione('lettura', async (t) => {
      if (!(await vedeCopertina(t, id))) return null;
      const voce = await t.copertine.leggi(id);
      return voce && !voce.cancellato && !voce.dati ? (voce.base?.sha ?? null) : null;
    });
  }

  async conservaCopertina(id: string, sha: string, byte: Uint8Array): Promise<void> {
    const dati = copertinaRicevuta(byte);
    await this.#deposito.transazione('scrittura', async (t) => {
      // Mentre si scaricava l'amicizia può essere finita.
      if (!(await vedeCopertina(t, id))) return;
      const voce = await t.copertine.leggi(id);
      if (voce && !voce.dati && voce.base?.sha === sha) await t.copertine.scrivi({ ...voce, dati });
    });
  }
}

async function metti<R extends { id: string }>(
  tabella: Tabella<R>,
  id: string,
  voce: R | undefined,
): Promise<void> {
  if (voce) await tabella.scrivi(voce);
  else await tabella.elimina(id);
}

function stessaCopertina(a: VoceCopertina, b: VoceCopertina | undefined): boolean {
  return (
    b !== undefined &&
    a.dati === b.dati &&
    a.base?.sha === b.base?.sha &&
    a.base?.tolta === b.base?.tolta &&
    a.modificato === b.modificato &&
    a.cancellato === b.cancellato &&
    a.conflitto?.remoto?.sha === b.conflitto?.remoto?.sha
  );
}

/** Annulla la cancellazione di un libro e della sua copertina. */
async function ripristinaLibro(t: Tabelle, voce: Voce<Libro>): Promise<void> {
  const { conflitto, ...senza } = voce;
  const modificato = !voce.base || !stessoValore(voce.dati, voce.base.dati);
  const viva = { ...senza, cancellato: false, modificato };
  const nuova = conflitto?.remoto ? allinea('libri', voce.id, viva, conflitto.remoto, true) : viva;
  await metti(t.libri, voce.id, nuova);
  await ripristinaCopertina(t, voce.id);
}

/** Il profilo non ha una data: tra due uguali vince quella di qui. */
const quando = (dati: object): string =>
  'modificatoIl' in dati && typeof dati.modificatoIl === 'string' ? dati.modificatoIl : '';

/** Una riga che su GitHub non c'è più, da rimandare intera se si decide di tenerla. */
function comeNuova<D>({ conflitto: _, ...voce }: Voce<D>): Voce<D> {
  return { ...voce, base: null, modificato: true };
}

/** Il libro non è più su GitHub ma qui serve ancora: ci torna come se fosse nuovo. */
async function tieniLibro(t: Tabelle, voce: Voce<Libro>): Promise<void> {
  const { conflitto: _, ...senza } = voce;
  await t.libri.scrivi({ ...senza, base: null, modificato: true, cancellato: false });
  await ripristinaCopertina(t, voce.id);
}

function prepara<T extends Tipo>(
  tipo: T,
  voce: Voce<Dati[T]>,
  titolo: (id: string) => string | null,
): Modifica | null {
  try {
    const dati = leggi(tipo, voce.dati);
    const contenuto = voce.cancellato ? null : scriviJson(tipo, dati);
    const azione: Azione = voce.cancellato ? 'cancella' : voce.base ? 'aggiorna' : 'aggiunge';
    const suo = diUnLibro(tipo) ? titolo((dati as Lettura | Citazione).libroId) : null;
    return {
      tipo,
      id: voce.id,
      percorso: percorsoDi(tipo, dati),
      sha: contenuto === null ? null : shaDiGit(contenuto),
      contenuto,
      dati: voce.cancellato ? null : dati,
      descrizione: { azione, tipo, dati, titolo: suo } as Modificato,
    };
  } catch {
    return null; // riga illeggibile: la segnala già `Archivio.elenca`
  }
}

function preparaCopertina(voce: VoceCopertina, titolo: string | null): Modifica {
  const { id } = voce;
  const sha = voce.cancellato ? null : shaCopertina(voce);
  const nota = sha === null || sha === voce.base?.sha;
  const azione: Azione = voce.cancellato ? 'cancella' : nelRamo(voce) ? 'aggiorna' : 'aggiunge';
  return {
    tipo: 'copertine',
    id,
    percorso: percorsoCopertina(id),
    sha,
    contenuto: nota ? null : voce.dati,
    dati: null,
    descrizione: { azione, tipo: 'copertine', dati: { id }, titolo },
  };
}

async function segnaOggetto<T extends Tipo>(
  t: Tabelle,
  tipo: T,
  id: string,
  sha: string | null,
  grezzo: unknown,
): Promise<void> {
  const tabella = tabellaDi(t, tipo);
  const voce = await tabella.leggi(id);
  if (!voce) return;
  if (sha === null) {
    // Se nel frattempo l'oggetto è stato salvato di nuovo, per GitHub è nuovo.
    const nuova = voce.cancellato ? lapide(tipo, voce) : { ...voce, base: null, modificato: true };
    await metti(tabella, id, nuova);
    return;
  }
  const dati = leggi(tipo, grezzo);
  const modificato = voce.cancellato || !stessoValore(voce.dati, dati);
  await tabella.scrivi({ ...voce, base: { sha, dati }, modificato });
}

async function segnaCopertina(
  tabella: Tabella<VoceCopertina>,
  id: string,
  sha: string | null,
): Promise<void> {
  const voce = await tabella.leggi(id);
  if (!voce) return;
  if (sha === null) {
    const base = voce.base && { ...voce.base, tolta: true };
    await tabella.scrivi({ ...voce, base, modificato: !voce.cancellato });
  } else {
    const modificato = voce.cancellato || shaCopertina(voce) !== sha;
    await tabella.scrivi({ ...voce, base: { sha }, modificato });
  }
}

function controllaAttuale<D, B extends { sha: string }>(
  voce: Voce<D, B> | undefined,
  shaRemoto: string | null,
): B | null {
  if (!voce?.conflitto || (voce.conflitto.remoto?.sha ?? null) !== shaRemoto) {
    throw new Error('Nel frattempo è cambiato qualcosa: ricontrolla le due versioni.');
  }
  return voce.conflitto.remoto;
}
