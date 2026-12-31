import { type Cerchia, cerchia, incerto, maiEntrato, type Relazione } from '../dominio/amicizie';
import { leggi } from '../dominio/formato';
import { senzaNascosti } from '../dominio/personale';
import type { Citazione, Dati, Lettura, Libro, Tipo, Utente } from '../dominio/schemi';
import { eMio } from '../dominio/stesso';
import { z } from '../dominio/zod';
import type { Deposito, Tabelle, Voce } from './deposito';
import { chiUsa, STATO_SYNC } from './identita';

// Sul dispositivo ci sono i dati di tutto il circolo. Che cosa se ne può vedere si decide solo qui:
// l'interfaccia non ha altri modi di leggere i libri degli altri.

/** Ciò che chi usa l'app può vedere. Di chi non è un amico ci sono solo nome ed emblema. */
export interface Visibile {
  io: string | null;
  gestisce: string | null;
  /** I miei e quelli degli amici. */
  libri: Libro[];
  letture: Lettura[];
  citazioni: Citazione[];
  /** Tutte le persone del circolo, me compreso. */
  utenti: Utente[];
  /** Di tutti gli altri, anche di chi non ha un profilo. */
  relazioni: ReadonlyMap<string, Relazione>;
  /** Chi non ha mai aperto l'invito. Serve a chi amministra. */
  maiEntrati: ReadonlySet<string>;
  /** I miei libri che questa versione dell'app non sa leggere. */
  illeggibili: number;
  /** Qui c'è la libreria di qualcuno, ma non si sa più chi usa l'app. */
  daRitrovare: boolean;
}

const statoSync = z.object({
  circolo: z.object({ dati: z.object({ gestisce: z.string().nullable() }) }),
});

async function gestoreNoto(t: Tabelle): Promise<string | null> {
  const riga = await t.meta.leggi(STATO_SYNC);
  return statoSync.safeParse(riga?.valore).data?.circolo.dati.gestisce ?? null;
}

/**
 * L'obiettivo di lettura non lo vede nessun altro, nemmeno un amico o chi amministra. `copie` parla
 * di libri: di chi non è un amico non deve uscire da qui, e così la sua pagina.
 */
function personaDaMostrare(utente: Utente, io: string | null, amico: boolean): Utente {
  if (utente.login === io) return utente;
  const { obiettivi: _, ...suo } = utente;
  if (amico) return senzaNascosti(suo);
  const { cinque: _c, exlibris: _e, ...estraneo } = suo;
  return { ...estraneo, copie: [] };
}

/** Che un libro sia da completare riguarda solo chi ce l'ha. */
const daMostrare = (libro: Libro, io: string | null): Libro =>
  libro.daCompletare && !eMio(libro, io) ? { ...libro, daCompletare: false } : libro;

const vive = <D>(voci: Voce<D>[]) => voci.filter((voce) => !voce.cancellato);

function leggibile<T extends Tipo>(tipo: T, dati: Dati[T]): Dati[T] | null {
  try {
    return leggi(tipo, dati);
  } catch {
    return null;
  }
}

/** Chi ha almeno un libro o una lettura. */
export async function attivi(t: Tabelle): Promise<Set<string | null>> {
  return new Set([
    ...vive(await t.libri.tutte()).map(({ dati }) => dati.creatoDa),
    ...vive(await t.letture.tutte()).map(({ dati }) => dati.utente),
  ]);
}

async function leggiCerchia(t: Tabelle, noti?: Set<string | null>): Promise<Cerchia> {
  const utenti = vive(await t.utenti.tutte());
  const profili = new Map(utenti.map(({ id, dati }) => [id, leggibile('utenti', dati)]));
  const dubbio = [...profili.values()].some((profilo) => profilo && incerto(profilo));
  return cerchia({
    io: await chiUsa(t),
    gestisce: await gestoreNoto(t),
    profili,
    // Guardare tutti i libri costa: serve solo per i profili che non dicono se sono di prima.
    attivi: noti ?? (dubbio ? await attivi(t) : new Set()),
  });
}

/** Se chi usa l'app può vedere ciò che è di `login`. */
export async function vede(t: Tabelle, login: string | null): Promise<boolean> {
  if (!login || login === (await chiUsa(t))) return true;
  return (await leggiCerchia(t)).vede(login);
}

/** Se si può mostrare la copertina di un libro. Di uno cancellato resta la riga, e dice di chi era. */
export async function vedeCopertina(t: Tabelle, libroId: string): Promise<boolean> {
  const riga = await t.libri.leggi(libroId);
  return riga !== undefined && vede(t, riga.dati.creatoDa);
}

/**
 * Elimina le immagini scaricate dei libri di chi non è, o non è più, un amico. Si possono sempre
 * riscaricare; una copia fatta con «Anch'io» è un libro mio, con la sua immagine.
 */
export async function dimenticaCopertine(t: Tabelle): Promise<void> {
  const cerchia = await leggiCerchia(t);
  const nascosti = new Set(
    (await t.libri.tutte()).filter(({ dati }) => !cerchia.vede(dati.creatoDa)).map(({ id }) => id),
  );
  if (!nascosti.size) return;
  for (const voce of await t.copertine.tutte()) {
    // Senza `base` l'immagine esiste solo qui: di solito viene da una copia importata.
    if (!nascosti.has(voce.id) || !voce.dati || voce.modificato || !voce.base) continue;
    await t.copertine.scrivi({ ...voce, dati: null });
  }
}

/** Ciò che l'interfaccia legge dall'archivio. */
export class Visibili {
  readonly #deposito: Deposito;

  constructor(deposito: Deposito) {
    this.#deposito = deposito;
  }

  tutto(): Promise<Visibile> {
    return this.#deposito.transazione('lettura', async (t) => {
      const libri = vive(await t.libri.tutte());
      const letture = vive(await t.letture.tutte());
      const presenti = new Set([
        ...libri.map(({ dati }) => dati.creatoDa),
        ...letture.map(({ dati }) => dati.utente),
      ]);
      const cerchia = await leggiCerchia(t, presenti);
      const { io, gestisce } = cerchia;
      const utenti = vive(await t.utenti.tutte()).flatMap(
        ({ dati }) => leggibile('utenti', dati) ?? [],
      );
      const persone = new Set([...presenti, ...utenti.map(({ login }) => login)]);
      const relazioni = new Map<string, Relazione>();
      for (const login of persone) {
        if (login && login !== io) relazioni.set(login, cerchia.relazione(login));
      }
      const visibili = <T extends Exclude<Tipo, 'utenti'>>(
        tipo: T,
        voci: Voce<Dati[T]>[],
        di: (dati: Dati[T]) => string | null,
      ) =>
        voci.flatMap(({ dati }) =>
          cerchia.vede(di(dati)) ? [{ di: di(dati), dati: leggibile(tipo, dati) }] : [],
        );
      const dati = {
        libri: visibili('libri', libri, ({ creatoDa }) => creatoDa),
        letture: visibili('letture', letture, ({ utente }) => utente),
        citazioni: visibili('citazioni', vive(await t.citazioni.tutte()), ({ utente }) => utente),
      };
      return {
        io,
        gestisce,
        libri: dati.libri.flatMap((voce) => (voce.dati ? daMostrare(voce.dati, io) : [])),
        letture: dati.letture.flatMap((voce) => voce.dati ?? []),
        citazioni: dati.citazioni.flatMap((voce) => voce.dati ?? []),
        utenti: utenti.map((u) => personaDaMostrare(u, io, cerchia.vede(u.login))),
        relazioni,
        maiEntrati: new Set(
          utenti.filter((u) => maiEntrato(u, presenti)).map(({ login }) => login),
        ),
        illeggibili: dati.libri.filter((voce) => !voce.dati && (!voce.di || voce.di === io)).length,
        daRitrovare: !io && libri.some((voce) => voce.dati.creatoDa),
      };
    });
  }

  /** Come stanno gli altri con me, senza leggere tutta la libreria se non serve. */
  relazioni(): Promise<ReadonlyMap<string, Relazione>> {
    return this.#deposito.transazione('lettura', async (t) => {
      const cerchia = await leggiCerchia(t);
      const altri = vive(await t.utenti.tutte()).filter(({ id }) => id !== cerchia.io);
      return new Map(altri.map(({ id }) => [id, cerchia.relazione(id)]));
    });
  }

  /** `null` anche se il libro c'è ma è di chi non è un amico: da fuori non si deve distinguere. */
  libro(id: string): Promise<Libro | null> {
    return this.#deposito.transazione('lettura', async (t) => {
      const riga = await t.libri.leggi(id);
      if (!riga || riga.cancellato || !(await vede(t, riga.dati.creatoDa))) return null;
      return daMostrare(leggi('libri', riga.dati), await chiUsa(t));
    });
  }

  /** Se si può mostrare la copertina di questo libro. */
  copertina(libroId: string): Promise<boolean> {
    return this.#deposito.transazione('lettura', (t) => vedeCopertina(t, libroId));
  }

  /** L'immagine, se è già su questo dispositivo: non la scarica. */
  immagine(libroId: string): Promise<Blob | null> {
    return this.#deposito.transazione('lettura', async (t) => {
      const voce = await t.copertine.leggi(libroId);
      if (!voce?.dati || voce.cancellato || !(await vedeCopertina(t, libroId))) return null;
      return new Blob([voce.dati], { type: 'image/jpeg' });
    });
  }

  /** Una mia lettura, com'è adesso. */
  miaLettura(id: string): Promise<Lettura | null> {
    return this.#deposito.transazione('lettura', async (t) => {
      const riga = await t.letture.leggi(id);
      if (!riga || riga.cancellato || riga.dati.utente !== (await chiUsa(t))) return null;
      return leggi('letture', riga.dati);
    });
  }

  mioProfilo(): Promise<Utente | null> {
    return this.#deposito.transazione('lettura', async (t) => {
      const io = await chiUsa(t);
      const riga = io ? await t.utenti.leggi(io) : null;
      return riga && !riga.cancellato ? leggi('utenti', riga.dati) : null;
    });
  }
}
