import { amicoDi, decidi, maiEntrato } from '../dominio/amicizie';
import { confronta } from '../dominio/confronta';
import {
  type CampiCitazione,
  type CampiLibro,
  conDestinazione,
  copiaLibro,
  creaLettura,
  modificaCitazione,
  modificaLettura,
  modificaLibro,
  spostaCitazione,
  spostaLettura,
} from '../dominio/crea';
import { istante } from '../dominio/date';
import { conEmblema, type Emblema } from '../dominio/emblemi';
import {
  assicuraModificabile,
  campiDiversi,
  leggi,
  scriviJson,
  stessoValore,
} from '../dominio/formato';
import { conGeneri } from '../dominio/generi';
import { senzaMetadati } from '../dominio/jpeg';
import { destinazioneDi } from '../dominio/libreria';
import { type Impedimento, impedimento } from '../dominio/numeriPagina';
import { conObiettivo } from '../dominio/obiettivo';
import { idDi, percorsoCopertina, percorsoDi } from '../dominio/percorsi';
import { conCinque, conExLibris, type ExLibris } from '../dominio/personale';
import type {
  Citazione,
  Dati,
  Destinazione,
  Lettura,
  Libro,
  Tipo,
  Utente,
} from '../dominio/schemi';
import { shaDiGit } from '../dominio/sha';
import { eMio, stessaOrigine } from '../dominio/stesso';
import { latoCopertina, type ScelteUnione, separa, unisciLibri } from '../dominio/unisci';
import type { z } from '../dominio/zod';
import { copiaCopertina, ripristinaCopertina } from './copertine';
import {
  type Bozza,
  type Deposito,
  type Tabella,
  type Tabelle,
  tabellaDi,
  type Voce,
  type VoceCopertina,
} from './deposito';
import { chiUsa } from './identita';
import { leggiSvuotamento, scriviSvuotamento } from './svuotamento';
import { attivi, dimenticaCopertine, vede } from './visibili';

const DI_ALTRI = 'Questo è di un’altra persona: puoi solo guardarlo.';
const CANCELLATO = 'Nel frattempo questo libro è stato cancellato.';
const TOLTA = 'Nel frattempo questa citazione è stata eliminata.';
const GIA_MIO = 'Questo libro è già tra i tuoi.';
const NON_DESIDERATO = 'Questo libro non è più nella tua lista dei desideri.';
const CAMBIATI = 'Intanto uno dei due libri è cambiato: ricontrolla i dati.';
const CAMBIATA_INTANTO = 'Intanto qualcosa è cambiato: ripeti il ripristino.';
const ARRIVATI_INTANTO = 'Intanto la tua libreria è cambiata: riguarda l’elenco e riprova.';
const DA_COLLEGARE = 'Per importare i tuoi libri, prima collegati.';
const DA_DECIDERE = 'Prima decidi le scelte rimaste in sospeso.';
const SENZA_IMMAGINE =
  'Le copertine non sono ancora su questo dispositivo. Riprova quando c’è rete.';

/** Ognuno modifica solo la propria libreria. */
export class ErroreNonTuo extends Error {
  override name = 'ErroreNonTuo';
  constructor() {
    super(DI_ALTRI);
  }
}

export interface Elenco<D> {
  dati: D[];
  /** Id delle righe che questa versione dell'app non sa leggere: vanno segnalate, non ignorate. */
  illeggibili: string[];
}

/** Ciò che serve per annullare la cancellazione di un libro. */
export interface Cancellazione {
  libro: Dati['libri'];
  letture: Dati['letture'][];
  citazioni: Citazione[];
  /** Era segnato tra quelli che si hanno di carta. */
  copia: boolean;
}

/** Ciò che serve per annullare la cancellazione di tutta la propria libreria. */
export interface Svuotata {
  io: string | null;
  /** Il segno lasciato nel profilo; `null` se un profilo non c'era ancora. */
  segno: string | null;
  libri: Libro[];
  letture: Lettura[];
  citazioni: Citazione[];
  /** Le immagini mai arrivate su GitHub: dopo una sincronizzazione qui non ne resta traccia. */
  copertine: Map<string, Uint8Array<ArrayBuffer>>;
  /** Com'erano nel profilo. */
  copie: string[];
  svuotata: string[];
}

/** Ciò che serve per annullare l'unione di due doppioni. */
export interface Unione {
  /** Il libro rimasto, prima e dopo. */
  prima: Libro;
  dopo: Libro;
  tolto: Libro;
  /** Le letture passate dall'uno all'altro. */
  letture: string[];
  /** Le citazioni, allo stesso modo. */
  citazioni: string[];
  /** Quale dei due era segnato tra quelli che si hanno di carta. */
  copie: string[];
  /** La copertina di prima e quella nuova, se è cambiata; `prima` è `null` se non c'era. */
  copertina: { prima: Uint8Array<ArrayBuffer> | null; dopo: Uint8Array<ArrayBuffer> } | null;
}

/** Un libro appena confermato, con ciò che lo accompagna. */
export interface Nuovo {
  libro: Dati['libri'];
  copertina?: Blob | null | undefined;
  /** Da aggiungere al registro degli errori di lettura, che resta su questo dispositivo. */
  registro?: unknown;
}

/** Un'immagine da sostituire solo se è ancora quella che si è vista. */
export interface CambioCopertina {
  id: string;
  da: Blob;
  a: Blob;
}

/** Un numero di pagine da scrivere, se il libro è ancora quello di `modificatoIl`. */
export interface NumeroPagine {
  id: string;
  modificatoIl: string | null;
  pagine: number;
}

/** Ciò che serve per annullare, e i libri che non si sono toccati. */
export interface PagineRiempite {
  io: string | null;
  fatti: { prima: Libro; dopo: Libro }[];
  saltati: { id: string; perche: Impedimento }[];
}

/** Ciò che si aggiunge con «Importa da Goodreads». */
export interface DaImportare {
  nuovi: { libro: Libro; lettura: Lettura }[];
  /** La lettura com'era nell'anteprima, e il giorno da scriverci. */
  date: { lettura: Lettura; fine: string }[];
  /** Gli id dei miei libri guardati per decidere: se intanto ne è arrivato un altro ci si ferma. */
  visti: ReadonlySet<string>;
}

/** Ciò che serve per annullare un'importazione. */
export interface Importazione {
  io: string;
  nuovi: { libro: Libro; lettura: Lettura }[];
  date: { prima: Lettura; dopo: Lettura }[];
}

/** Che cosa è tornato com'era, e che cosa resta perché intanto è cambiato. */
export interface ImportazioneAnnullata {
  libri: number;
  date: number;
  libriRimasti: number;
  dateRimaste: number;
}

/** Dove sta, tra le impostazioni, il registro degli errori di lettura. */
export const REGISTRO = 'errori-lettura';

/** Dove stanno i tempi di lettura delle pagine da cui si è copiata una citazione. */
export const TEMPI_CITAZIONI = 'tempi-citazioni';
/** Quanti se ne tengono: bastano a farsi un'idea. */
const TEMPI_MASSIMI = 200;

export type Oggetto = { [T in Tipo]: { tipo: T; dati: Dati[T] } }[Tipo];

/** Qualcosa che c'è già, ma diverso da com'è nella copia. Il libro va insieme alla sua copertina. */
export type Diverso = {
  /** I campi che non coincidono; `copertina` anche quando è cambiata solo l'immagine. */
  campi: string[];
} & (
  | {
      tipo: 'libri';
      mio: Libro;
      copia: Libro;
      /** L'immagine della copia, se non è quella che c'è già. */
      copertina: Uint8Array<ArrayBuffer> | null;
    }
  | { tipo: 'letture'; mio: Lettura; copia: Lettura; titolo: string }
  | { tipo: 'citazioni'; mio: Citazione; copia: Citazione; titolo: string }
);

export interface EsitoAggiunta {
  aggiunti: number;
  /** Quanti libri, quante letture e quante citazioni, tra gli aggiunti. */
  libri: number;
  letture: number;
  citazioni: number;
  uguali: number;
  /** Restano come sono nell'archivio, finché non si decide con `prendiDallaCopia`. */
  diversi: Diverso[];
  /** Ciò che non è di chi usa l'app: arriva dagli altri con la sincronizzazione, non da qui. */
  rifiutati: { percorso: string; motivo: string }[];
}

/**
 * Le regole sui dati locali, indipendenti da dove sono conservati. Si scrive solo ciò che è di chi
 * usa l'app: i dati degli altri entrano soltanto dalla sincronizzazione.
 */
export class Archivio {
  readonly #deposito: Deposito;

  constructor(deposito: Deposito) {
    this.#deposito = deposito;
  }

  /** Chi usa questo dispositivo, anche se ora è scollegato. */
  chiUsa(): Promise<string | null> {
    return this.#deposito.transazione('lettura', chiUsa);
  }

  // Libri, letture e utenti

  async elenca<T extends Tipo>(tipo: T): Promise<Elenco<Dati[T]>> {
    return leggibili(tipo, await this.voci(tipo));
  }

  async leggi<T extends Tipo>(tipo: T, id: string): Promise<Dati[T] | null> {
    const voce = await this.#deposito.transazione('lettura', (t) => tabellaDi(t, tipo).leggi(id));
    return voce && !voce.cancellato ? leggi(tipo, voce.dati) : null;
  }

  /** Aggiunge o sostituisce. Salvare di nuovo un oggetto cancellato lo ripristina. */
  async salva<T extends Tipo>(tipo: T, dati: Dati[T]): Promise<void> {
    const validi = daScrivere(tipo, dati);
    await this.#deposito.transazione('scrittura', async (t) => {
      await assicuraMio(t, tipo, validi);
      await scriviVoce(t, tipo, validi);
    });
  }

  async cancellaLettura(id: string): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const voce = await t.letture.leggi(id);
      if (!voce) return;
      if (voce.dati.utente !== (await chiUsa(t))) throw new ErroreNonTuo();
      await segnaCancellata(t.letture, id);
    });
  }

  // Citazioni

  /**
   * Salva una citazione nuova ed elimina la bozza da cui viene, foto compresa, tutto insieme o
   * niente. `tempi` è quanto ci ha messo la lettura della pagina: mai che cosa c'era scritto.
   */
  async confermaCitazione(citazione: Citazione, tempi: unknown, bozze: string[]): Promise<void> {
    const valida = daScrivere('citazioni', citazione);
    await this.#deposito.transazione('scrittura', async (t) => {
      await assicuraMio(t, 'citazioni', valida);
      await scriviVoce(t, 'citazioni', valida);
      if (tempi) {
        const prima = (await t.meta.leggi(TEMPI_CITAZIONI))?.valore;
        const valore = [...(Array.isArray(prima) ? prima : []), tempi].slice(-TEMPI_MASSIMI);
        await t.meta.scrivi({ id: TEMPI_CITAZIONI, valore });
      }
      for (const id of bozze) await t.bozze.elimina(id);
    });
  }

  /** Corregge una mia citazione. Se intanto è stata eliminata altrove non la fa tornare. */
  async correggiCitazione(id: string, campi: CampiCitazione, quando = new Date()): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const attuale = await miaCitazione(t, id);
      if (attuale.testo === campi.testo.trim() && attuale.pagina === campi.pagina) return;
      const nuova = modificaCitazione(attuale, campi, quando);
      await scriviVoce(t, 'citazioni', daScrivere('citazioni', nuova));
    });
  }

  /** Restituisce la citazione com'era: per annullare si salva di nuovo. */
  async cancellaCitazione(id: string): Promise<Citazione> {
    return this.#deposito.transazione('scrittura', async (t) => {
      const tolta = await miaCitazione(t, id);
      await segnaCancellata(t.citazioni, id);
      return tolta;
    });
  }

  /**
   * Cancella un proprio libro con la copertina, le proprie letture e le citazioni. Le copie che ne hanno fatto
   * gli altri sono libri loro, e restano come sono.
   */
  async cancellaLibro(id: string): Promise<Cancellazione> {
    return this.#deposito.transazione('scrittura', (t) => cancellaLibro(t, id));
  }

  /**
   * Cancella tutti i miei libri, con copertine, letture, recensioni e citazioni. Restano il profilo, le
   * amicizie e l'accesso. Il segno nel profilo dice ai miei altri dispositivi che è stato voluto.
   */
  async cancellaLibreria(): Promise<Svuotata> {
    return this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      const miei = (await t.libri.tutte()).filter((voce) => eMio(voce.dati, io));
      const id = new Set(miei.map((voce) => voce.id));
      const mie = (await t.letture.tutte()).filter((voce) => voce.dati.utente === io);
      const passi = (await t.citazioni.tutte()).filter((voce) => voce.dati.utente === io);
      const immagini = (await t.copertine.tutte()).filter((voce) => id.has(voce.id));
      if ([...miei, ...mie, ...immagini].some((voce) => voce.conflitto)) {
        throw new Error(DA_DECIDERE);
      }
      const vivi = <V extends { cancellato: boolean }>(voci: V[]) =>
        voci.filter((voce) => !voce.cancellato);
      const [libri, letture, copertine] = [vivi(miei), vivi(mie), vivi(immagini)];
      const citazioni = vivi(passi);
      for (const voce of citazioni) await segnaCancellata(t.citazioni, voce.id);
      for (const voce of letture) await segnaCancellata(t.letture, voce.id);
      for (const voce of copertine) await segnaCancellata(t.copertine, voce.id);
      for (const voce of libri) await segnaCancellata(t.libri, voce.id);

      const riga = io ? await t.utenti.leggi(io) : null;
      const profilo = riga && !riga.cancellato ? leggi('utenti', riga.dati) : null;
      const segno = profilo && crypto.randomUUID().slice(0, 8);
      if (profilo && segno) {
        // I segni di prima non servono più: chi non li ha visti vedrà questo.
        const nuovo = { ...profilo, copie: [], svuotata: [segno] };
        await scriviVoce(t, 'utenti', daScrivere('utenti', nuovo));
      }
      if (io) {
        const { viste, tolti } = await leggiSvuotamento(t, io);
        await scriviSvuotamento(t, {
          io,
          viste: segno ? [...viste, segno] : viste,
          // Anche quelli di una volta prima, che può non essere ancora partita.
          tolti: [...new Set([...tolti, ...libri.map((voce) => voce.id)])],
          sospesi: [],
        });
      }
      return {
        io,
        segno,
        libri: libri.map((voce) => voce.dati),
        letture: letture.map((voce) => voce.dati),
        citazioni: citazioni.map((voce) => voce.dati),
        copertine: new Map(
          copertine.flatMap((voce) => (voce.dati && !voce.base ? [[voce.id, voce.dati]] : [])),
        ),
        copie: profilo?.copie ?? [],
        svuotata: profilo?.svuotata ?? [],
      };
    });
  }

  /** Rimette tutto com'era, anche se la cancellazione è già su GitHub. Ciò che si è aggiunto dopo resta. */
  async annullaCancellaLibreria(prima: Svuotata): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      if (io !== prima.io) throw new ErroreNonTuo();
      for (const dati of prima.libri) {
        const attuale = await t.libri.leggi(dati.id);
        if (!attuale || attuale.cancellato) await scriviVoce(t, 'libri', dati);
        const immagine = prima.copertine.get(dati.id);
        if (immagine && !(await t.copertine.leggi(dati.id))) {
          await scriviCopertina(t, dati.id, immagine);
        } else await ripristinaCopertina(t, dati.id);
      }
      for (const dati of prima.letture) {
        const attuale = await t.letture.leggi(dati.id);
        if (!attuale || attuale.cancellato) await scriviVoce(t, 'letture', dati);
      }
      for (const dati of prima.citazioni) {
        const attuale = await t.citazioni.leggi(dati.id);
        if (!attuale || attuale.cancellato) await scriviVoce(t, 'citazioni', dati);
      }
      const riga = io ? await t.utenti.leggi(io) : null;
      if (riga && !riga.cancellato) {
        const profilo = leggi('utenti', riga.dati);
        const svuotata = [
          ...prima.svuotata,
          ...profilo.svuotata.filter((segno) => segno !== prima.segno),
        ];
        const nuovo = { ...profilo, copie: [...profilo.copie, ...prima.copie], svuotata };
        await scriviVoce(t, 'utenti', daScrivere('utenti', nuovo));
      }
      if (io) {
        const stato = await leggiSvuotamento(t, io);
        const tornati = new Set(prima.libri.map(({ id }) => id));
        await scriviSvuotamento(t, {
          ...stato,
          tolti: stato.tolti.filter((id) => !tornati.has(id)),
          sospesi: stato.sospesi.filter(({ id }) => !tornati.has(id)),
        });
      }
    });
  }

  /**
   * Libri rimasti in sospeso dopo aver cancellato tutto da un altro dispositivo: si tengono, con le
   * loro letture, oppure si cancellano anche qui.
   */
  async decidiSospesi(id: string[], tieni: boolean): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      if (!io) return;
      const stato = await leggiSvuotamento(t, io);
      const decisi = stato.sospesi.flatMap((voce) => (id.includes(voce.id) ? [voce.id] : []));
      if (!tieni) {
        for (const uno of decisi) {
          const riga = await t.libri.leggi(uno);
          if (riga && !riga.cancellato) await cancellaLibro(t, uno);
        }
      }
      await scriviSvuotamento(t, {
        ...stato,
        // Finché la cancellazione non è partita può ancora arrivare qualcosa da un altro dispositivo.
        tolti: tieni ? stato.tolti : [...stato.tolti, ...decisi],
        sospesi: stato.sospesi.filter((voce) => !decisi.includes(voce.id)),
      });
    });
  }

  /**
   * «Anch'io»: copia nella mia libreria un libro di un altro, con la copertina, e segna a che punto
   * sono. Da qui in poi i due libri sono indipendenti.
   */
  async copiaLibro(
    id: string,
    { stato, inizio = null }: { stato: Destinazione; inizio?: string | null },
    quando = new Date(),
  ): Promise<{ libro: Libro; lettura: Lettura }> {
    return this.#deposito.transazione('scrittura', async (t) => {
      const { originale, io, miei } = await daCopiare(t, id);
      // Un'altra edizione è un altro libro sullo scaffale: si può avere anche quella.
      if (miei.some((mio) => confronta(mio, originale).classe === 'stessa-edizione')) {
        throw new Error(GIA_MIO);
      }
      const libro = await scriviCopia(t, originale, io, quando, null);
      const lettura = creaLettura(
        { libroId: libro.id, utente: io, ...conDestinazione(stato), inizio },
        quando,
      );
      await scriviVoce(t, 'letture', lettura);
      return { libro, lettura };
    });
  }

  /** Il nome con cui mi vedono gli altri. */
  async cambiaNome(nome: string): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const utente = await mioProfilo(t, await chiUsa(t));
      if (utente.nome === nome) return;
      await scriviVoce(t, 'utenti', daScrivere('utenti', { ...utente, nome }));
    });
  }

  /** Il medaglione accanto al mio nome. Cambia solo ciò che c'è in `parte`. */
  async cambiaEmblema(parte: Partial<Emblema>): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const utente = await mioProfilo(t, await chiUsa(t));
      const nuovo = daScrivere('utenti', conEmblema(utente, parte));
      if (!uguali('utenti', utente, nuovo)) await scriviVoce(t, 'utenti', nuovo);
    });
  }

  /** Quanti libri vorrei finire in un anno; `null` toglie l'obiettivo. */
  async cambiaObiettivo(anno: number, quanti: number | null): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const utente = await mioProfilo(t, await chiUsa(t));
      const nuovo = daScrivere('utenti', conObiettivo(utente, anno, quanti));
      if (!uguali('utenti', utente, nuovo)) await scriviVoce(t, 'utenti', nuovo);
    });
  }

  /** I libri che mi rappresentano, nell'ordine in cui si vedono. Con un elenco vuoto non ce ne sono. */
  async scegliCinque(ids: readonly string[]): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      for (const id of ids) {
        const riga = await t.libri.leggi(id);
        if (!riga || riga.cancellato || !eMio(riga.dati, io)) throw new ErroreNonTuo();
      }
      const utente = await mioProfilo(t, io);
      const nuovo = daScrivere('utenti', conCinque(utente, ids));
      if (!uguali('utenti', utente, nuovo)) await scriviVoce(t, 'utenti', nuovo);
    });
  }

  /** Il disegno del mio ex libris, e se gli amici lo vedono. */
  async cambiaExLibris(parte: Partial<ExLibris>): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const utente = await mioProfilo(t, await chiUsa(t));
      const nuovo = daScrivere('utenti', conExLibris(utente, parte));
      if (!uguali('utenti', utente, nuovo)) await scriviVoce(t, 'utenti', nuovo);
    });
  }

  /**
   * «Sì» chiede o accetta un'amicizia; «no» rifiuta, annulla o toglie. Vale subito: le copertine di
   * chi non è più un amico si eliminano qui, senza aspettare la rete.
   */
  async decidiAmicizia(login: string, si: boolean): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const mio = await mioProfilo(t, await chiUsa(t));
      if (login === mio.login) throw new Error('Non serve chiedere l’amicizia a se stessi.');
      const riga = await t.utenti.leggi(login);
      // Chi è appena stato invitato non è ancora arrivato qui, ed è una persona nuova.
      const suo =
        riga && !riga.cancellato ? leggi('utenti', riga.dati) : { login, amicizie: amicoDi([]) };
      const nuovo = decidi(mio, suo, si, await attivi(t));
      if (nuovo === mio) return;
      await scriviVoce(t, 'utenti', daScrivere('utenti', nuovo));
      if (!si) await dimenticaCopertine(t);
    });
  }

  /**
   * Completa il mio profilo dopo una sincronizzazione. Annota quale chiave usa questo dispositivo,
   * se si è entrati con un invito, e se si era qui da prima delle amicizie: chi apre solo ora un
   * invito di allora è invece una persona nuova, amica di chi amministra. Dice se è cambiato
   * qualcosa; senza un profilo, che nasce con la prima sincronizzazione, non fa nulla.
   */
  async segnaPresenza(
    dispositivo: { nome: string; impronta: string } | null,
    gestisce: string | null,
  ): Promise<boolean> {
    return this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      const riga = io ? await t.utenti.leggi(io) : null;
      if (!riga || riga.cancellato) return false;
      const utente = leggi('utenti', riga.dati);
      let { dispositivi, amicizie } = utente;
      if (!amicizie) {
        const nuovo = dispositivo !== null && maiEntrato(utente, await attivi(t));
        const conosce = gestisce && gestisce !== io ? [gestisce] : [];
        amicizie = nuovo ? amicoDi(conosce) : { diPrima: true, verso: {} };
      }
      if (dispositivo) {
        const { nome, impronta } = dispositivo;
        const altri = dispositivi.filter((voce) => !voce.startsWith(`${nome}-`));
        dispositivi = [...altri, `${nome}-${impronta}`];
      }
      const nuovo = daScrivere('utenti', { ...utente, dispositivi, amicizie });
      if (uguali('utenti', utente, nuovo)) return false;
      await scriviVoce(t, 'utenti', nuovo);
      return true;
    });
  }

  /** Rimette ciò che `cancellaLibro` ha tolto, anche se la cancellazione è già su GitHub. */
  async annullaCancellazione({ libro, letture, citazioni, copia }: Cancellazione): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      if (!eMio(libro, io)) throw new ErroreNonTuo();
      // Può essere già tornato da solo, da un altro mio dispositivo.
      const attuale = await t.libri.leggi(libro.id);
      if (!attuale || attuale.cancellato) await scriviVoce(t, 'libri', daScrivere('libri', libro));
      await ripristinaCopertina(t, libro.id);
      for (const lettura of letture) {
        const sua = await t.letture.leggi(lettura.id);
        if (!sua || sua.cancellato) {
          await scriviVoce(t, 'letture', daScrivere('letture', lettura));
        }
      }
      for (const citazione of citazioni) {
        const sua = await t.citazioni.leggi(citazione.id);
        if (!sua || sua.cancellato) {
          await scriviVoce(t, 'citazioni', daScrivere('citazioni', citazione));
        }
      }
      if (copia) await cambiaCopie(t, io, (copie) => [...copie, libro.id]);
    });
  }

  /**
   * Unisce due doppioni miei: `togli` sparisce, e le sue letture e citazioni passano a `tieni`. `tieni` e `togli`
   * sono i libri che si avevano davanti scegliendo: se intanto sono cambiati non si fa nulla.
   */
  async unisci(
    { tieni, togli }: { tieni: Libro; togli: Libro },
    scelte: ScelteUnione,
    quando = new Date(),
  ): Promise<Unione> {
    return this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      if (tieni.id === togli.id) throw new Error('È lo stesso libro.');
      for (const visto of [tieni, togli]) {
        await mioLibro(t, visto.id, io);
        const riga = await t.libri.leggi(visto.id);
        if (!riga || !stessoValore(leggi('libri', riga.dati), visto)) throw new Error(CAMBIATI);
      }
      const dopo = daScrivere('libri', unisciLibri(tieni, togli, scelte, io, quando));
      let copertina: Unione['copertina'] = null;
      if (latoCopertina(tieni, togli, scelte) === 'togli') {
        const nuova = (await t.copertine.leggi(togli.id))?.dati;
        const prima = tieni.copertina ? (await t.copertine.leggi(tieni.id))?.dati : null;
        // Senza quella di prima non si potrebbe annullare.
        if (!nuova || prima === undefined || (tieni.copertina && !prima)) {
          throw new Error(SENZA_IMMAGINE);
        }
        copertina = { prima, dopo: nuova };
        await scriviCopertina(t, tieni.id, nuova);
      }
      await scriviVoce(t, 'libri', dopo);
      const letture: string[] = [];
      for (const { cancellato, dati } of await t.letture.tutte()) {
        if (cancellato || dati.libroId !== togli.id || dati.utente !== io) continue;
        const sua = spostaLettura(leggi('letture', dati), tieni.id, quando);
        await scriviVoce(t, 'letture', sua);
        letture.push(sua.id);
      }
      const citazioni: string[] = [];
      for (const { cancellato, dati } of await t.citazioni.tutte()) {
        if (cancellato || dati.libroId !== togli.id || dati.utente !== io) continue;
        const sua = spostaCitazione(leggi('citazioni', dati), tieni.id, quando);
        await scriviVoce(t, 'citazioni', sua);
        citazioni.push(sua.id);
      }
      const copie: string[] = [];
      await cambiaCopie(t, io, (attuali) => {
        copie.push(...attuali.filter((id) => id === tieni.id || id === togli.id));
        if (!copie.includes(togli.id)) return attuali;
        return [...attuali.filter((id) => id !== togli.id), tieni.id];
      });
      await segnaCancellata(t.copertine, togli.id);
      await segnaCancellata(t.libri, togli.id);
      return { prima: tieni, dopo, tolto: togli, letture, citazioni, copie, copertina };
    });
  }

  /** Rimette i due libri com'erano, anche se l'unione è già su GitHub. Ciò che si è cambiato dopo resta. */
  async annullaUnione(
    { prima, dopo, tolto, letture, citazioni, copie, copertina }: Unione,
    quando = new Date(),
  ): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      if (!eMio(prima, io)) throw new ErroreNonTuo();
      const riga = await t.libri.leggi(prima.id);
      if (!riga || riga.cancellato) {
        throw new Error('Il libro rimasto intanto è stato cancellato o unito a un altro.');
      }
      const altra = await t.libri.leggi(tolto.id);
      if (!altra || altra.cancellato) await scriviVoce(t, 'libri', daScrivere('libri', tolto));
      await ripristinaCopertina(t, tolto.id);

      const immagine = copertina && (await t.copertine.leggi(prima.id));
      const ancoraQuella = Boolean(
        copertina &&
          immagine?.dati &&
          !immagine.cancellato &&
          stessiByte(immagine.dati, copertina.dopo),
      );
      const attuale = leggi('libri', riga.dati);
      const separato = separa(attuale, prima, dopo, ancoraQuella, io, quando);
      await scriviVoce(t, 'libri', daScrivere('libri', separato));
      if (copertina && ancoraQuella) {
        if (copertina.prima) await scriviCopertina(t, prima.id, copertina.prima);
        else await segnaCancellata(t.copertine, prima.id);
      }
      for (const id of letture) {
        const sua = await t.letture.leggi(id);
        if (!sua || sua.cancellato || sua.dati.libroId !== prima.id) continue;
        const tornata = spostaLettura(leggi('letture', sua.dati), tolto.id, quando);
        await scriviVoce(t, 'letture', tornata);
      }
      for (const id of citazioni) {
        const sua = await t.citazioni.leggi(id);
        if (!sua || sua.cancellato || sua.dati.libroId !== prima.id) continue;
        const tornata = spostaCitazione(leggi('citazioni', sua.dati), tolto.id, quando);
        await scriviVoce(t, 'citazioni', tornata);
      }
      if (copie.includes(tolto.id)) {
        await cambiaCopie(t, io, (ora) => [
          ...ora.filter((id) => id !== prima.id || copie.includes(id)),
          tolto.id,
        ]);
      }
    });
  }

  /** Righe complete, comprese le cancellazioni ancora da inviare. */
  voci<T extends Tipo>(tipo: T): Promise<Voce<Dati[T]>[]> {
    return this.#deposito.transazione('lettura', (t) => tabellaDi(t, tipo).tutte());
  }

  // Copertine

  /** `null` se il libro non ha copertina, o se è ancora da scaricare da GitHub. */
  async leggiCopertina(libroId: string): Promise<Blob | null> {
    const voce = await this.#deposito.transazione('lettura', (t) => t.copertine.leggi(libroId));
    return voce?.dati && !voce.cancellato ? new Blob([voce.dati], { type: 'image/jpeg' }) : null;
  }

  /** Accetta solo JPEG e ne toglie comunque i metadati: è l'ultima barriera prima di GitHub. */
  async salvaCopertina(libroId: string, immagine: Blob): Promise<void> {
    percorsoCopertina(libroId); // rifiuta gli id non validi
    const dati = senzaMetadati(new Uint8Array(await immagine.arrayBuffer()));
    await this.#deposito.transazione('scrittura', async (t) => {
      await mioLibro(t, libroId, await chiUsa(t));
      await scriviCopertina(t, libroId, dati);
    });
  }

  /**
   * Salva il libro insieme alla sua nuova immagine; `null` la toglie, `'precedente'` annulla la
   * rimozione anche se l'immagine si trova solo su GitHub.
   */
  async cambiaCopertina(libro: Dati['libri'], immagine: Blob | null | 'precedente'): Promise<void> {
    const valido = daScrivere('libri', libro);
    const jpeg =
      immagine instanceof Blob
        ? senzaMetadati(new Uint8Array(await immagine.arrayBuffer()))
        : immagine;
    await this.#deposito.transazione('scrittura', async (t) => {
      await mioLibro(t, valido.id, await chiUsa(t));
      await assicuraMio(t, 'libri', valido);
      await scriviVoce(t, 'libri', valido);
      if (jpeg === null) await segnaCancellata(t.copertine, valido.id);
      else if (jpeg === 'precedente') await ripristinaCopertina(t, valido.id);
      else await scriviCopertina(t, valido.id, jpeg);
    });
  }

  /**
   * Cambia più copertine tutte insieme, così partono con una sincronizzazione sola. Salta i libri
   * cancellati e le copertine che nel frattempo sono cambiate. Restituisce i libri com'erano.
   */
  async cambiaCopertine(
    cambi: CambioCopertina[],
    aggiorna: (libro: Dati['libri']) => Dati['libri'],
  ): Promise<Dati['libri'][]> {
    const byte = async (immagine: Blob) =>
      senzaMetadati(new Uint8Array(await immagine.arrayBuffer()));
    const pronti: { id: string; da: Uint8Array; a: Uint8Array<ArrayBuffer> }[] = [];
    for (const { id, da, a } of cambi) pronti.push({ id, da: await byte(da), a: await byte(a) });
    return this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      const prima: Dati['libri'][] = [];
      for (const { id, da, a } of pronti) {
        const riga = await t.libri.leggi(id);
        const immagine = await t.copertine.leggi(id);
        if (!riga || riga.cancellato || !immagine?.dati || immagine.cancellato) continue;
        if (!stessiByte(senzaMetadati(immagine.dati), da)) continue;
        if (!eMio(riga.dati, io)) throw new ErroreNonTuo();
        const libro = leggi('libri', riga.dati);
        await scriviVoce(t, 'libri', daScrivere('libri', aggiorna(libro)));
        await scriviCopertina(t, id, a);
        prima.push(libro);
      }
      return prima;
    });
  }

  // Un dato solo di un libro già salvato

  /** Cambia un mio libro partendo da com'è adesso. Se `campi` dà `null` non c'è nulla da scrivere. */
  async #ritocca(
    id: string,
    campi: (libro: Libro) => Partial<CampiLibro> | null,
    quando: Date,
  ): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      await mioLibro(t, id, io);
      const riga = await t.libri.leggi(id);
      if (!riga) throw new Error(CANCELLATO);
      const libro = leggi('libri', riga.dati);
      const nuovi = campi(libro);
      if (!nuovi) return;
      const nuovo = modificaLibro(libro, nuovi, io, quando);
      await scriviVoce(t, 'libri', daScrivere('libri', nuovo));
    });
  }

  /**
   * Il numero di pagine di un mio libro, com'è scritto a mano; `null` lo toglie. Il resto del libro
   * resta quello che è adesso, anche se intanto è cambiato.
   */
  scriviPagine(id: string, pagine: number | null, quando = new Date()): Promise<void> {
    return this.#ritocca(id, (libro) => (libro.pagine === pagine ? null : { pagine }), quando);
  }

  /** Mette (`true`) e toglie (`false`) questi generi a un mio libro. Gli altri che ha restano. */
  cambiaGeneri(id: string, scelte: [string, boolean][], quando = new Date()): Promise<void> {
    return this.#ritocca(
      id,
      (libro) => {
        const generi = conGeneri(libro.generi, scelte);
        return generi === libro.generi ? null : { generi };
      },
      quando,
    );
  }

  // Numeri di pagina

  /**
   * Scrive molti numeri di pagina insieme, solo dove mancano. Un libro che non è mio, che non c'è
   * più o che intanto è cambiato resta com'è, e si dice.
   */
  async riempiPagine(numeri: NumeroPagine[], quando = new Date()): Promise<PagineRiempite> {
    return this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      const esito: PagineRiempite = { io, fatti: [], saltati: [] };
      for (const { id, modificatoIl, pagine } of numeri) {
        const riga = await t.libri.leggi(id);
        const prima = riga && !riga.cancellato ? leggi('libri', riga.dati) : null;
        // Con due versioni da scegliere, quale sia il libro lo si deve ancora decidere.
        const perche =
          impedimento(prima, { modificatoIl }, io) ?? (riga?.conflitto ? 'cambiato' : null);
        if (!prima || perche) {
          esito.saltati.push({ id, perche: perche ?? 'assente' });
          continue;
        }
        const dopo = modificaLibro(prima, { pagine }, io, quando);
        await scriviVoce(t, 'libri', daScrivere('libri', dopo));
        esito.fatti.push({ prima, dopo });
      }
      return esito;
    });
  }

  /**
   * Toglie i numeri appena scritti, anche se sono già su GitHub. Ciò che si è cambiato dopo resta.
   * Restituisce quanti libri sono tornati senza numero.
   */
  async annullaPagine({ io, fatti }: PagineRiempite, quando = new Date()): Promise<number> {
    return this.#deposito.transazione('scrittura', async (t) => {
      if ((await chiUsa(t)) !== io) throw new ErroreNonTuo();
      let tolti = 0;
      for (const { prima, dopo } of fatti) {
        const riga = await t.libri.leggi(prima.id);
        if (!riga || riga.cancellato) continue;
        const attuale = leggi('libri', riga.dati);
        if (!eMio(attuale, io) || attuale.pagine !== dopo.pagine) continue;
        // Se nessuno l'ha toccato torna identico, data compresa: lo stesso file si può ricaricare.
        const tornato = uguali('libri', attuale, dopo)
          ? prima
          : modificaLibro(attuale, { pagine: null }, io, quando);
        await scriviVoce(t, 'libri', daScrivere('libri', tornato));
        tolti++;
      }
      return tolti;
    });
  }

  // Importazione da un altro sito

  /**
   * Aggiunge molti libri con la loro lettura, e completa alcune date, tutto insieme o niente: così
   * parte una sincronizzazione sola. Dei libri che ci sono già non cambia altro.
   */
  async importa({ nuovi, date, visti }: DaImportare, quando = new Date()): Promise<Importazione> {
    const validi = nuovi.map(({ libro, lettura }) => ({
      libro: daScrivere('libri', libro),
      lettura: daScrivere('letture', lettura),
    }));
    return this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      if (!io) throw new Error(DA_COLLEGARE);
      const voce = { base: null, modificato: true, cancellato: false };
      for (const { id, cancellato, dati } of await t.libri.tutte()) {
        if (!cancellato && eMio(dati, io) && !visti.has(id)) throw new Error(ARRIVATI_INTANTO);
      }
      for (const { libro, lettura } of validi) {
        if (libro.creatoDa !== io || lettura.utente !== io || lettura.libroId !== libro.id) {
          throw new ErroreNonTuo();
        }
        // Gli id sono appena nati: non c'è nulla da rileggere.
        await t.libri.scrivi({ ...voce, id: libro.id, dati: libro });
        await t.letture.scrivi({ ...voce, id: lettura.id, dati: lettura });
      }
      const fatte: Importazione['date'] = [];
      for (const { lettura, fine } of date) {
        const riga = await t.letture.leggi(lettura.id);
        if (!riga || riga.cancellato || !uguali('letture', riga.dati, lettura)) {
          throw new Error(ARRIVATI_INTANTO);
        }
        if (riga.dati.utente !== io) throw new ErroreNonTuo();
        const prima = leggi('letture', riga.dati);
        const dopo = daScrivere('letture', modificaLettura(prima, { fine }, quando));
        await scriviVoce(t, 'letture', dopo);
        fatte.push({ prima, dopo });
      }
      return { io, nuovi: validi, date: fatte };
    });
  }

  /**
   * Toglie ciò che si è appena importato, anche se è già su GitHub. Un libro che intanto è stato
   * toccato resta intero: corretto, fotografato, riletto, citato o messo nella propria pagina.
   */
  async annullaImportazione({ io, nuovi, date }: Importazione): Promise<ImportazioneAnnullata> {
    return this.#deposito.transazione('scrittura', async (t) => {
      if ((await chiUsa(t)) !== io) throw new ErroreNonTuo();
      const esito = { libri: 0, date: 0, libriRimasti: 0, dateRimaste: 0 };
      const quante = new Map<string, number>();
      for (const tabella of [t.letture, t.citazioni]) {
        for (const { cancellato, dati } of await tabella.tutte()) {
          if (!cancellato) quante.set(dati.libroId, (quante.get(dati.libroId) ?? 0) + 1);
        }
      }
      const inPagina = JSON.stringify((await t.utenti.leggi(io))?.dati.cinque ?? null);
      const intatta = <T extends Tipo>(tipo: T, riga: Voce<Dati[T]> | undefined, dati: Dati[T]) =>
        riga !== undefined && !riga.cancellato && !riga.conflitto && uguali(tipo, riga.dati, dati);
      for (const { libro, lettura } of nuovi) {
        const riga = await t.libri.leggi(libro.id);
        if (!riga || riga.cancellato) continue;
        const comera =
          intatta('libri', riga, libro) &&
          intatta('letture', await t.letture.leggi(lettura.id), lettura) &&
          quante.get(libro.id) === 1 &&
          !inPagina.includes(`"${libro.id}"`);
        if (!comera) {
          esito.libriRimasti++;
          continue;
        }
        await segnaCancellata(t.letture, lettura.id);
        await segnaCancellata(t.libri, libro.id);
        esito.libri++;
      }
      for (const { prima, dopo } of date) {
        const riga = await t.letture.leggi(dopo.id);
        if (intatta('letture', riga, dopo)) {
          await scriviVoce(t, 'letture', prima);
          esito.date++;
        } else if (riga && !riga.cancellato) esito.dateRimaste++;
      }
      return esito;
    });
  }

  vociCopertine(): Promise<VoceCopertina[]> {
    return this.#deposito.transazione('lettura', (t) => t.copertine.tutte());
  }

  // Copie di sicurezza

  /**
   * Aggiunge ciò che manca, tutto insieme o niente. Non sovrascrive mai un dato già presente, e
   * salta ciò che è di altri.
   */
  async aggiungiMancanti(
    oggetti: Oggetto[],
    copertine: Map<string, Uint8Array> = new Map(),
  ): Promise<EsitoAggiunta> {
    const validi = oggetti.map(({ tipo, dati }) => ({ tipo, dati: daScrivere(tipo, dati) }));
    const immagini = new Map<string, Uint8Array<ArrayBuffer>>();
    for (const [id, jpeg] of copertine) {
      percorsoCopertina(id); // rifiuta gli id non validi
      immagini.set(id, senzaMetadati(jpeg));
    }
    return this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      const esito: EsitoAggiunta = {
        aggiunti: 0,
        libri: 0,
        letture: 0,
        citazioni: 0,
        uguali: 0,
        diversi: [],
        rifiutati: [],
      };
      const rifiutato = (percorso: string, motivo: string | null) => {
        if (motivo) esito.rifiutati.push({ percorso, motivo });
        return motivo !== null;
      };
      /** `false` se c'è già qualcosa con lo stesso id. */
      const aggiunto = async <T extends Tipo>(tipo: T, dati: Dati[T]) => {
        const presente = await tabellaDi(t, tipo).leggi(idDi(tipo, dati));
        if (presente && !presente.cancellato) return false;
        await scriviVoce(t, tipo, dati);
        esito.aggiunti++;
        return true;
      };

      // Prima i libri: una lettura si accetta solo se c'è il suo.
      const libri = new Map<string, Libro>();
      const nuovi = new Set<string>();
      for (const { tipo, dati } of validi) {
        if (tipo !== 'libri') continue;
        const libro = dati as Libro;
        if (rifiutato(percorsoDi(tipo, libro), await perche(t, tipo, libro, io))) continue;
        if (await aggiunto(tipo, libro)) {
          esito.libri++;
          nuovi.add(libro.id);
        } else libri.set(libro.id, libro);
      }
      for (const id of new Set([...libri.keys(), ...immagini.keys()])) {
        const jpeg = immagini.get(id);
        if (rifiutato(percorsoCopertina(id), await percheLibro(t, id, io))) continue;
        const riga = await t.libri.leggi(id);
        if (!riga) continue;
        const mio = leggi('libri', riga.dati);
        const copia = libri.get(id) ?? mio;
        const immagine = await t.copertine.leggi(id);
        const cera = immagine && !immagine.cancellato ? immagine : null;
        let copertina: Uint8Array<ArrayBuffer> | null = null;
        if (jpeg && cera && stessaImmagine(cera, jpeg)) esito.uguali++;
        // Un libro appena aggiunto, o uno a cui l'immagine manca.
        else if (jpeg && !cera && (mio.copertina || nuovi.has(id))) {
          await scriviCopertina(t, id, jpeg);
          esito.aggiunti++;
        } else if (jpeg) copertina = jpeg;
        const campi = campiDiversi(mio, copia).filter((campo) => !MAI_CHIESTI.includes(campo));
        if (copertina && !campi.includes('copertina')) campi.push('copertina');
        if (campi.length) esito.diversi.push({ tipo: 'libri', mio, copia, copertina, campi });
        else if (libri.has(id)) esito.uguali++;
      }
      for (const { tipo, dati } of validi) {
        if (tipo !== 'utenti') continue;
        const profilo = dati as Utente;
        if (rifiutato(percorsoDi(tipo, profilo), await perche(t, tipo, profilo, io))) continue;
        if (await aggiunto(tipo, profilo)) continue;
        // Del profilo non si chiede nulla: tornare a quello di prima cambierebbe le amicizie. Si
        // riprende solo la propria pagina, e solo ciò che adesso manca.
        const mio = await mioProfilo(t, io);
        const { cinque = profilo.cinque, exlibris = profilo.exlibris } = mio;
        const completo = daScrivere('utenti', {
          ...mio,
          ...(cinque !== undefined && { cinque }),
          ...(exlibris !== undefined && { exlibris }),
        });
        if (uguali('utenti', mio, completo)) esito.uguali++;
        else {
          await scriviVoce(t, 'utenti', completo);
          esito.aggiunti++;
        }
      }
      const delLibro = async <T extends 'letture' | 'citazioni'>(tipo: T, copia: Dati[T]) => {
        if (rifiutato(percorsoDi(tipo, copia), await perche(t, tipo, copia, io))) return;
        if (await aggiunto(tipo, copia)) {
          esito[tipo]++;
          return;
        }
        const riga = await tabellaDi(t, tipo).leggi(copia.id);
        if (!riga) return;
        const mio = leggi(tipo, riga.dati);
        const campi = campiDiversi(mio, copia).filter((campo) => !MAI_CHIESTI.includes(campo));
        const titolo = (await t.libri.leggi(mio.libroId))?.dati.titolo ?? '';
        if (campi.length) esito.diversi.push({ tipo, mio, copia, titolo, campi } as Diverso);
        else esito.uguali++;
      };
      for (const { tipo, dati } of validi) {
        if (tipo === 'letture') await delLibro(tipo, dati as Lettura);
        else if (tipo === 'citazioni') await delLibro(tipo, dati as Citazione);
      }
      return esito;
    });
  }

  /** Sostituisce ciò che c'è con la versione della copia, per ciò che l'utente ha scelto. */
  async prendiDallaCopia(scelti: Diverso[], quando = new Date()): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      for (const scelto of scelti) {
        const { tipo, mio, copia } = scelto;
        const riga = await tabellaDi(t, tipo).leggi(mio.id);
        if (!riga || riga.cancellato || !stessoValore(leggi(tipo, riga.dati), mio)) {
          throw new Error(CAMBIATA_INTANTO);
        }
        rifiuta(await perche(t, tipo, copia, io));
        if (tipo === 'letture') {
          const nuova = modificaLettura(mio, copia, quando);
          await scriviVoce(t, 'letture', daScrivere('letture', nuova));
          continue;
        }
        if (tipo === 'citazioni') {
          const nuova = modificaCitazione(mio, copia, quando);
          await scriviVoce(t, 'citazioni', daScrivere('citazioni', nuova));
          continue;
        }
        const { copertina } = scelto;
        const togli = mio.copertina && !copia.copertina && !copertina;
        const { copertinaDa, copertinaDritta } = copertina ? copia : mio;
        const campi = {
          ...copia,
          // Servono a riconoscere le copie e i doppioni: si aggiungono, non si perdono.
          uniti: [...mio.uniti, ...copia.uniti],
          distintoDa: [...mio.distintoDa, ...copia.distintoDa],
          copertina: copertina !== null || (mio.copertina && !togli),
          copertinaDa: togli ? null : copertinaDa,
          copertinaDritta: togli ? null : copertinaDritta,
        };
        const nuovo = modificaLibro(mio, campi, io, quando);
        await scriviVoce(t, 'libri', daScrivere('libri', nuovo));
        if (copertina) await scriviCopertina(t, mio.id, copertina);
        else if (togli) await segnaCancellata(t.copertine, mio.id);
      }
    });
  }

  // Bozze e impostazioni: restano su questo dispositivo, mai sincronizzate né esportate

  elencaBozze(): Promise<Bozza[]> {
    return this.#deposito.transazione('lettura', (t) => t.bozze.tutte());
  }

  /** Scrive ed elimina più bozze insieme: una foto e i suoi dati non restano mai scompagnati. */
  async aggiornaBozze(scritte: Record<string, unknown>, eliminate: string[] = []): Promise<void> {
    const modificatoIl = istante();
    await this.#deposito.transazione('scrittura', async (t) => {
      for (const [id, contenuto] of Object.entries(scritte)) {
        await t.bozze.scrivi({ id, contenuto, modificatoIl });
      }
      for (const id of eliminate) await t.bozze.elimina(id);
    });
  }

  /**
   * Salva un libro nuovo ed elimina le bozze da cui viene, tutto insieme o niente: se l'app si
   * chiude a metà non restano né un libro doppio né le foto delle pagine interne.
   */
  async conferma({ libro, copertina, registro }: Nuovo, bozze: string[]): Promise<void> {
    const valido = daScrivere('libri', libro);
    const jpeg = copertina && senzaMetadati(new Uint8Array(await copertina.arrayBuffer()));
    await this.#deposito.transazione('scrittura', async (t) => {
      await assicuraMio(t, 'libri', valido);
      await scriviVoce(t, 'libri', valido);
      if (jpeg) await scriviCopertina(t, valido.id, jpeg);
      await chiudiBozze(t, registro, bozze);
    });
  }

  /**
   * Come «Anch'io», ma partendo dalla foto della propria copia: `copertina` è quella foto, oppure
   * `'sua'` per tenere quella dell'amico. Di un'altra edizione che ho già non dice nulla: chi
   * arriva qui ha guardato le due copertine.
   */
  async confermaCopia(
    id: string,
    {
      copertina,
      registro,
    }: {
      copertina: { jpeg: Blob; dritta: boolean } | 'sua';
      registro: (libro: Libro) => unknown;
    },
    bozze: string[],
    quando = new Date(),
  ): Promise<Libro> {
    const mia = copertina !== 'sua' && {
      dati: senzaMetadati(new Uint8Array(await copertina.jpeg.arrayBuffer())),
      dritta: copertina.dritta,
    };
    return this.#deposito.transazione('scrittura', async (t) => {
      const { originale, io, miei } = await daCopiare(t, id);
      if (miei.some((mio) => stessaOrigine(mio, originale))) {
        throw new Error(GIA_MIO);
      }
      const libro = await scriviCopia(t, originale, io, quando, mia || null);
      await chiudiBozze(t, registro(libro), bozze);
      return libro;
    });
  }

  /**
   * Un libro della mia lista dei desideri che ora ho: passa tra quelli da leggere, dove resta se non
   * si dice altro. `copertina` è la foto appena fatta, e serve solo se il libro non ne ha una. Se
   * dell'edizione non si sapeva nulla, com'è normale per un libro che non si aveva, resta da
   * completare.
   */
  async prendiDesiderato(
    id: string,
    copertina: { jpeg: Blob; dritta: boolean } | null,
    bozze: string[],
    quando = new Date(),
  ): Promise<{ libro: Libro; lettura: Lettura }> {
    const jpeg = copertina && senzaMetadati(new Uint8Array(await copertina.jpeg.arrayBuffer()));
    return this.#deposito.transazione('scrittura', async (t) => {
      const io = await chiUsa(t);
      await mioLibro(t, id, io);
      const riga = await t.libri.leggi(id);
      if (!riga) throw new Error(CANCELLATO);
      let lettura: Lettura | null = null;
      for (const { cancellato, dati } of await t.letture.tutte()) {
        if (cancellato || dati.libroId !== id || dati.utente !== io) continue;
        if (destinazioneDi(dati) !== 'desiderato') continue;
        lettura = modificaLettura(leggi('letture', dati), conDestinazione('da-leggere'), quando);
        await scriviVoce(t, 'letture', lettura);
      }
      if (!lettura) throw new Error(NON_DESIDERATO);
      let libro = leggi('libri', riga.dati);
      const campi: Partial<CampiLibro> = {};
      if (!libro.editore && !libro.annoEdizione) campi.daCompletare = true;
      if (jpeg && copertina && !libro.copertina) {
        const { dritta } = copertina;
        Object.assign(campi, { copertina: true, copertinaDa: io, copertinaDritta: dritta });
        await scriviCopertina(t, id, jpeg);
      }
      if (Object.keys(campi).length) {
        libro = daScrivere('libri', modificaLibro(libro, campi, io, quando));
        await scriviVoce(t, 'libri', libro);
      }
      await chiudiBozze(t, undefined, bozze);
      return { libro, lettura };
    });
  }

  /** Aggiorna un proprio libro con ciò che si è letto dalle foto, ed elimina la bozza. */
  async completa(
    id: string,
    cambia: (attuale: Libro) => Libro,
    registro: unknown,
    bozze: string[],
  ): Promise<Libro> {
    return this.#deposito.transazione('scrittura', async (t) => {
      await mioLibro(t, id, await chiUsa(t));
      const riga = await t.libri.leggi(id);
      if (!riga) throw new Error(CANCELLATO);
      const libro = daScrivere('libri', cambia(leggi('libri', riga.dati)));
      await scriviVoce(t, 'libri', libro);
      await chiudiBozze(t, registro, bozze);
      return libro;
    });
  }

  /** `null` se manca o se non corrisponde allo schema. */
  async leggiMeta<V>(chiave: string, schema: z.ZodType<V>): Promise<V | null> {
    const riga = await this.#deposito.transazione('lettura', (t) => t.meta.leggi(chiave));
    const esito = schema.safeParse(riga?.valore);
    return esito.success ? esito.data : null;
  }

  async scriviMeta(chiave: string, valore: unknown): Promise<void> {
    await this.#deposito.transazione('scrittura', (t) => t.meta.scrivi({ id: chiave, valore }));
  }

  async eliminaMeta(chiave: string): Promise<void> {
    await this.#deposito.transazione('scrittura', (t) => t.meta.elimina(chiave));
  }
}

function leggibili<T extends Tipo>(tipo: T, voci: Voce<Dati[T]>[]): Elenco<Dati[T]> {
  const elenco: Elenco<Dati[T]> = { dati: [], illeggibili: [] };
  for (const voce of voci) {
    if (voce.cancellato) continue;
    try {
      elenco.dati.push(leggi(tipo, voce.dati));
    } catch {
      elenco.illeggibili.push(voce.id);
    }
  }
  return elenco;
}

/** Diversi tra una copia e ciò che c'è, ma che a chi legge non dicono nulla. */
const MAI_CHIESTI = [
  'uniti',
  'distintoDa',
  'copiaDi',
  'operaId',
  'copertinaDa',
  'copertinaDritta',
  'libroId',
];

/** `jpeg` è già senza metadati. */
const stessaImmagine = (voce: VoceCopertina, jpeg: Uint8Array): boolean =>
  voce.dati ? stessiByte(senzaMetadati(voce.dati), jpeg) : voce.base?.sha === shaDiGit(jpeg);

async function cancellaLibro(t: Tabelle, id: string): Promise<Cancellazione> {
  const io = await chiUsa(t);
  const riga = await t.libri.leggi(id);
  if (!riga || riga.cancellato) throw new Error('Questo libro è già stato cancellato.');
  if (!eMio(riga.dati, io)) throw new ErroreNonTuo();
  const letture = (await t.letture.tutte()).filter(
    (voce) => !voce.cancellato && voce.dati.libroId === id && voce.dati.utente === io,
  );
  for (const voce of letture) await segnaCancellata(t.letture, voce.id);
  const citazioni = (await t.citazioni.tutte()).filter(
    (voce) => !voce.cancellato && voce.dati.libroId === id && voce.dati.utente === io,
  );
  for (const voce of citazioni) await segnaCancellata(t.citazioni, voce.id);
  const copia = await cambiaCopie(t, io, (copie) => copie.filter((altra) => altra !== id));
  await segnaCancellata(t.copertine, id);
  await segnaCancellata(t.libri, id);
  return {
    libro: leggi('libri', riga.dati),
    letture: letture.map((voce) => leggi('letture', voce.dati)),
    citazioni: citazioni.map((voce) => leggi('citazioni', voce.dati)),
    copia,
  };
}

/** Il libro di un altro che si vuole copiare, se si può vedere, e i miei. */
async function daCopiare(t: Tabelle, id: string) {
  const io = await chiUsa(t);
  if (!io) throw new Error('Per aggiungere questo libro ai tuoi, prima collegati.');
  const righe = (await t.libri.tutte()).filter((voce) => !voce.cancellato);
  const riga = righe.find((voce) => voce.id === id);
  if (!riga) throw new Error(CANCELLATO);
  const originale = leggi('libri', riga.dati);
  // L'amicizia può essere finita mentre si guardava la pagina.
  if (!(await vede(t, originale.creatoDa))) throw new Error(CANCELLATO);
  const miei = leggibili('libri', righe).dati.filter((libro) => eMio(libro, io));
  return { originale, io, miei };
}

/** Senza una foto mia si porta dietro la copertina dell'originale. */
async function scriviCopia(
  t: Tabelle,
  originale: Libro,
  io: string,
  quando: Date,
  mia: { dati: Uint8Array<ArrayBuffer>; dritta: boolean } | null,
): Promise<Libro> {
  const sua = mia ? undefined : await t.copertine.leggi(originale.id);
  const immagine = sua && !sua.cancellato ? sua : null;
  const presente = mia !== null || immagine !== null;
  const libro = daScrivere('libri', copiaLibro(originale, presente, io, quando, mia?.dritta));
  await scriviVoce(t, 'libri', libro);
  if (mia) await scriviCopertina(t, libro.id, mia.dati);
  else if (immagine) await copiaCopertina(t, immagine, libro.id);
  return libro;
}

/** Il libro è salvato: si annota com'è andata e si buttano le foto. */
async function chiudiBozze(t: Tabelle, registro: unknown, bozze: string[]): Promise<void> {
  if (registro !== undefined) {
    const prima = (await t.meta.leggi(REGISTRO))?.valore;
    const valore = [...(Array.isArray(prima) ? prima : []), registro];
    await t.meta.scrivi({ id: REGISTRO, valore });
  }
  for (const id of bozze) await t.bozze.elimina(id);
}

/** Perché su un libro non si può scrivere; `null` se è mio e c'è ancora. */
async function percheLibro(t: Tabelle, id: string, io: string | null): Promise<string | null> {
  const riga = await t.libri.leggi(id);
  if (riga && !eMio(riga.dati, io)) return DI_ALTRI;
  return !riga || riga.cancellato ? CANCELLATO : null;
}

/** Perché `io` non può scrivere questi dati; `null` se può. */
async function perche<T extends Tipo>(
  t: Tabelle,
  tipo: T,
  dati: Dati[T],
  io: string | null,
): Promise<string | null> {
  if (tipo === 'utenti') return (dati as Utente).login === io ? null : DI_ALTRI;
  if (tipo === 'letture' || tipo === 'citazioni') {
    const { id, utente, libroId } = dati as Lettura | Citazione;
    const attuale = await tabellaDi<'letture' | 'citazioni'>(t, tipo).leggi(id);
    if (utente !== io || (attuale && attuale.dati.utente !== io)) return DI_ALTRI;
    return percheLibro(t, libroId, io);
  }
  const libro = dati as Libro;
  const attuale = await t.libri.leggi(libro.id);
  return eMio(libro, io) && (!attuale || eMio(attuale.dati, io)) ? null : DI_ALTRI;
}

function rifiuta(motivo: string | null): void {
  if (motivo) throw motivo === DI_ALTRI ? new ErroreNonTuo() : new Error(motivo);
}

async function assicuraMio<T extends Tipo>(t: Tabelle, tipo: T, dati: Dati[T]): Promise<void> {
  rifiuta(await perche(t, tipo, dati, await chiUsa(t)));
}

async function miaCitazione(t: Tabelle, id: string): Promise<Citazione> {
  const voce = await t.citazioni.leggi(id);
  if (!voce || voce.cancellato) throw new Error(TOLTA);
  if (voce.dati.utente !== (await chiUsa(t))) throw new ErroreNonTuo();
  return leggi('citazioni', voce.dati);
}

async function mioLibro(t: Tabelle, id: string, io: string | null): Promise<void> {
  rifiuta(await percheLibro(t, id, io));
}

async function mioProfilo(t: Tabelle, io: string | null): Promise<Utente> {
  const riga = io ? await t.utenti.leggi(io) : null;
  if (!riga || riga.cancellato) throw new Error('Prima serve una sincronizzazione.');
  return leggi('utenti', riga.dati);
}

/** Restituisce se è cambiato qualcosa. Senza un profilo non c'è nulla da cambiare. */
async function cambiaCopie(
  t: Tabelle,
  io: string | null,
  cambia: (copie: string[]) => string[],
): Promise<boolean> {
  const riga = io ? await t.utenti.leggi(io) : null;
  if (!riga || riga.cancellato) return false;
  const utente = leggi('utenti', riga.dati);
  const nuovo = daScrivere('utenti', { ...utente, copie: cambia(utente.copie) });
  if (uguali('utenti', utente, nuovo)) return false;
  await scriviVoce(t, 'utenti', nuovo);
  return true;
}

/** Ultimo controllo prima di scrivere: dati validi e non prodotti da un'app più recente. */
function daScrivere<T extends Tipo>(tipo: T, dati: Dati[T]): Dati[T] {
  assicuraModificabile(dati);
  return leggi(tipo, dati);
}

/** Un dato conservato che non si riesce a leggere non è uguale a nulla. */
function uguali<T extends Tipo>(tipo: T, conservato: Dati[T], altro: Dati[T]): boolean {
  try {
    return scriviJson(tipo, leggi(tipo, conservato)) === scriviJson(tipo, altro);
  } catch {
    return false;
  }
}

async function scriviVoce<T extends Tipo>(t: Tabelle, tipo: T, dati: Dati[T]): Promise<void> {
  const id = idDi(tipo, dati);
  const { base = null, conflitto } = (await tabellaDi(t, tipo).leggi(id)) ?? {};
  // Tornare alla versione già su GitHub significa non avere più nulla da inviare.
  const modificato = !base || !uguali(tipo, base.dati, dati);
  await tabellaDi(t, tipo).scrivi({ id, dati, base, modificato, cancellato: false, conflitto });
}

async function scriviCopertina(
  t: Tabelle,
  id: string,
  dati: Uint8Array<ArrayBuffer>,
): Promise<void> {
  const { base = null, conflitto } = (await t.copertine.leggi(id)) ?? {};
  await t.copertine.scrivi({ id, dati, base, modificato: true, cancellato: false, conflitto });
}

async function segnaCancellata<D>(tabella: Tabella<Voce<D, unknown>>, id: string): Promise<void> {
  const voce = await tabella.leggi(id);
  if (!voce) return;
  if (voce.dati instanceof Object && 'schema' in voce.dati) {
    assicuraModificabile(voce.dati as { schema: number });
  }
  await tabella.scrivi({ ...voce, modificato: true, cancellato: true });
}

function stessiByte(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}
