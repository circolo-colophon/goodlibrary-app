import { istante } from '../dominio/date';
import { assicuraModificabile, leggi, scriviJson } from '../dominio/formato';
import { normalizzaLogin } from '../dominio/id';
import { senzaMetadati } from '../dominio/jpeg';
import { idDi, percorsoCopertina, percorsoDi } from '../dominio/percorsi';
import type { Dati, Tipo } from '../dominio/schemi';
import { shaDiGit } from '../dominio/sha';
import type { z } from '../dominio/zod';
import { ripristinaCopertina } from './copertine';
import {
  type Bozza,
  type Deposito,
  type Tabella,
  type Tabelle,
  tabellaDi,
  type Voce,
  type VoceCopertina,
} from './deposito';

export class ErroreLibroInUso extends Error {
  override name = 'ErroreLibroInUso';
  constructor(readonly utenti: string[]) {
    super(`Il libro è ancora usato da: ${utenti.join(', ')}.`);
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
  /** Chi l'ha cancellato aveva una copia del libro. */
  copia: boolean;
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

/** Dove sta, tra le impostazioni, il registro degli errori di lettura. */
export const REGISTRO = 'errori-lettura';

export type Oggetto = { [T in Tipo]: { tipo: T; dati: Dati[T] } }[Tipo];

export interface EsitoAggiunta {
  aggiunti: number;
  uguali: number;
  /** Percorsi già presenti con un contenuto diverso: restano come sono nell'archivio. */
  diversi: string[];
}

/** Le regole sui dati locali, indipendenti da dove sono conservati. */
export class Archivio {
  readonly #deposito: Deposito;

  constructor(deposito: Deposito) {
    this.#deposito = deposito;
  }

  // Libri, letture e utenti

  async elenca<T extends Tipo>(tipo: T): Promise<Elenco<Dati[T]>> {
    const voci = await this.voci(tipo);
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

  async leggi<T extends Tipo>(tipo: T, id: string): Promise<Dati[T] | null> {
    const voce = await this.#deposito.transazione('lettura', (t) => tabellaDi(t, tipo).leggi(id));
    return voce && !voce.cancellato ? leggi(tipo, voce.dati) : null;
  }

  /** Aggiunge o sostituisce. Salvare di nuovo un oggetto cancellato lo ripristina. */
  async salva<T extends Tipo>(tipo: T, dati: Dati[T]): Promise<void> {
    const validi = daScrivere(tipo, dati);
    await this.#deposito.transazione('scrittura', (t) => scriviVoce(t, tipo, validi));
  }

  async cancellaLettura(id: string): Promise<void> {
    await this.#deposito.transazione('scrittura', (t) => segnaCancellata(t.letture, id));
  }

  /**
   * Cancella il libro con la sua copertina, le letture di `login` e la copia che possiede.
   * Se un'altra persona l'ha letto o lo possiede lancia `ErroreLibroInUso` e non tocca nulla.
   */
  async cancellaLibro(id: string, login: string | null): Promise<Cancellazione> {
    const mio = login && normalizzaLogin(login);
    return this.#deposito.transazione('scrittura', async (t) => {
      const riga = await t.libri.leggi(id);
      if (!riga || riga.cancellato) throw new Error('Questo libro è già stato cancellato.');
      const letture = (await t.letture.tutte()).filter(
        (voce) => !voce.cancellato && voce.dati.libroId === id,
      );
      const proprietari = (await t.utenti.tutte()).filter(
        (voce) => !voce.cancellato && leggi('utenti', voce.dati).copie.includes(id),
      );
      const altri = [
        ...letture.map((voce) => voce.dati.utente),
        ...proprietari.map((voce) => voce.id),
      ].filter((utente) => utente !== mio);
      if (altri.length) throw new ErroreLibroInUso([...new Set(altri)].sort());

      for (const voce of letture) await segnaCancellata(t.letture, voce.id);
      for (const voce of proprietari) {
        const utente = leggi('utenti', voce.dati);
        const copie = utente.copie.filter((copia) => copia !== id);
        await scriviVoce(t, 'utenti', daScrivere('utenti', { ...utente, copie }));
      }
      await segnaCancellata(t.copertine, id);
      await segnaCancellata(t.libri, id);
      return {
        libro: leggi('libri', riga.dati),
        letture: letture.map((voce) => leggi('letture', voce.dati)),
        copia: proprietari.length > 0,
      };
    });
  }

  /** Segna se `login` ha in casa una copia del libro. Tocca solo il suo file. */
  async segnaCopia(login: string, libroId: string, possiede: boolean): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const riga = await t.utenti.leggi(normalizzaLogin(login));
      if (!riga || riga.cancellato) throw new Error('Prima serve una sincronizzazione.');
      const libro = await t.libri.leggi(libroId);
      if (possiede && (!libro || libro.cancellato)) {
        throw new Error('Nel frattempo questo libro è stato cancellato.');
      }
      const utente = leggi('utenti', riga.dati);
      const altre = utente.copie.filter((copia) => copia !== libroId);
      const copie = possiede ? [...altre, libroId] : altre;
      await scriviVoce(t, 'utenti', daScrivere('utenti', { ...utente, copie }));
    });
  }

  /** Il nome con cui gli altri vedono `login`. Tocca solo il suo file. */
  async cambiaNome(login: string, nome: string): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      const riga = await t.utenti.leggi(normalizzaLogin(login));
      if (!riga || riga.cancellato) throw new Error('Prima serve una sincronizzazione.');
      const utente = leggi('utenti', riga.dati);
      if (utente.nome === nome) return;
      await scriviVoce(t, 'utenti', daScrivere('utenti', { ...utente, nome }));
    });
  }

  /** Rimette ciò che `cancellaLibro` ha tolto, anche se la cancellazione è già su GitHub. */
  async annullaCancellazione(
    { libro, letture, copia }: Cancellazione,
    login: string | null,
  ): Promise<void> {
    await this.#deposito.transazione('scrittura', async (t) => {
      // Può essere già tornato da solo, perché un amico nel frattempo l'ha letto.
      const attuale = await t.libri.leggi(libro.id);
      if (!attuale || attuale.cancellato) await scriviVoce(t, 'libri', daScrivere('libri', libro));
      await ripristinaCopertina(t, libro.id);
      for (const lettura of letture) {
        const sua = await t.letture.leggi(lettura.id);
        if (!sua || sua.cancellato) {
          await scriviVoce(t, 'letture', daScrivere('letture', lettura));
        }
      }
      const mio = copia && login ? await t.utenti.leggi(normalizzaLogin(login)) : null;
      if (mio && !mio.cancellato) {
        const utente = leggi('utenti', mio.dati);
        const copie = [...utente.copie, libro.id];
        await scriviVoce(t, 'utenti', daScrivere('utenti', { ...utente, copie }));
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
    await this.#deposito.transazione('scrittura', (t) => scriviCopertina(t, libroId, dati));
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
      const attuale = await t.libri.leggi(valido.id);
      if (!attuale || attuale.cancellato) {
        throw new Error('Nel frattempo questo libro è stato cancellato.');
      }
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
      const prima: Dati['libri'][] = [];
      for (const { id, da, a } of pronti) {
        const riga = await t.libri.leggi(id);
        const immagine = await t.copertine.leggi(id);
        if (!riga || riga.cancellato || !immagine?.dati || immagine.cancellato) continue;
        if (!stessiByte(senzaMetadati(immagine.dati), da)) continue;
        const libro = leggi('libri', riga.dati);
        await scriviVoce(t, 'libri', daScrivere('libri', aggiorna(libro)));
        await scriviCopertina(t, id, a);
        prima.push(libro);
      }
      return prima;
    });
  }

  vociCopertine(): Promise<VoceCopertina[]> {
    return this.#deposito.transazione('lettura', (t) => t.copertine.tutte());
  }

  // Copie di sicurezza

  /** Aggiunge ciò che manca, tutto insieme o niente. Non sovrascrive mai un dato già presente. */
  async aggiungiMancanti(
    oggetti: Oggetto[],
    copertine: Map<string, Uint8Array> = new Map(),
  ): Promise<EsitoAggiunta> {
    const validi = oggetti.map(({ tipo, dati }) => ({ tipo, dati: daScrivere(tipo, dati) }));
    const pulite = [...copertine].map(([id, jpeg]) => {
      const percorso = percorsoCopertina(id);
      return { id, percorso, dati: senzaMetadati(jpeg) };
    });
    return this.#deposito.transazione('scrittura', async (t) => {
      const esito: EsitoAggiunta = { aggiunti: 0, uguali: 0, diversi: [] };
      for (const { tipo, dati } of validi) {
        const presente = await tabellaDi(t, tipo).leggi(idDi(tipo, dati));
        if (!presente || presente.cancellato) {
          await scriviVoce(t, tipo, dati);
          esito.aggiunti++;
        } else if (uguali(tipo, presente.dati, dati)) esito.uguali++;
        else esito.diversi.push(percorsoDi(tipo, dati));
      }
      for (const { id, percorso, dati } of pulite) {
        const presente = await t.copertine.leggi(id);
        if (!presente || presente.cancellato) {
          await scriviCopertina(t, id, dati);
          esito.aggiunti++;
        } else if (
          presente.dati ? stessiByte(presente.dati, dati) : presente.base?.sha === shaDiGit(dati)
        ) {
          esito.uguali++;
        } else esito.diversi.push(percorso);
      }
      return esito;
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
      await scriviVoce(t, 'libri', valido);
      if (jpeg) await scriviCopertina(t, valido.id, jpeg);
      if (registro !== undefined) {
        const prima = (await t.meta.leggi(REGISTRO))?.valore;
        const valore = [...(Array.isArray(prima) ? prima : []), registro];
        await t.meta.scrivi({ id: REGISTRO, valore });
      }
      for (const id of bozze) await t.bozze.elimina(id);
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
