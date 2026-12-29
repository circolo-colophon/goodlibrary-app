import { Archivio } from '../archivio/archivio';
import type { DepositoOsservato } from '../archivio/depositoOsservato';
import { ACCESSO, ULTIMO_LOGIN } from '../archivio/identita';
import { istante } from '../dominio/date';
import { normalizzaLogin } from '../dominio/id';
import { z } from '../dominio/zod';
import { ErroreSync, GitHub, type MotivoSync, type Opzioni } from './github';
import {
  type ConflittoAperto,
  type Conteggi,
  Locale,
  type Scarto,
  type Scelta,
  type TipoFile,
} from './locale';
import { type Avanzamento, sincronizza } from './sincronizza';

const accesso = z.object({ token: z.string(), login: z.string(), nome: z.string() });
type Accesso = z.infer<typeof accesso>;

const DOPO_UNA_MODIFICA = 3_000;
/** Mentre si scrive una recensione ogni pausa farebbe un commit: si aspetta una pausa lunga. */
const MENTRE_SI_SCRIVE = 30_000;
/** Se dopo un invio riuscito resta qualcosa, di solito sono copertine: GitHub vuole una pausa. */
const DOPO_UN_INVIO = 15_000;
const DOPO_UN_ERRORE = 60_000;
/** Errori che passano da soli. Per gli altri serve l'utente, e insistere non aiuta. */
const PASSEGGERI: (MotivoSync | 'interno')[] = ['rete', 'temporaneo', 'occupato', 'limite'];

export interface StatoServizio {
  fase: 'avvio' | 'scollegato' | 'fermo' | 'in-corso';
  /** Chi è collegato; `null` se non c'è un token. */
  login: string | null;
  /** Di chi è la libreria di questo dispositivo: resta anche scollegandosi. */
  io: string | null;
  conteggi: Conteggi;
  errore: { motivo: MotivoSync | 'interno'; testo: string } | null;
  avanzamento: Avanzamento | null;
  /** Ultima sincronizzazione riuscita. */
  ultima: string | null;
  scarti: Scarto[];
}

const INIZIALE: StatoServizio = {
  fase: 'avvio',
  login: null,
  io: null,
  conteggi: { daInviare: 0, conflitti: 0, soloQui: 0 },
  errore: null,
  avanzamento: null,
  ultima: null,
  scarti: [],
};

/** Decide quando sincronizzare e racconta all'interfaccia come sta andando. */
export class Servizio {
  readonly #deposito: DepositoOsservato;
  readonly #archivio: Archivio;
  readonly #opzioni: Opzioni;
  readonly #ascoltatori = new Set<() => void>();
  #stato = INIZIALE;
  #accesso: Accesso | null = null;
  #inCorso: Promise<void> | null = null;
  /** Istante prima del quale GitHub ha chiesto di non riprovare. */
  #attesa: number | null = null;
  #sveglia: ReturnType<typeof setTimeout> | undefined;
  /** Quanti testi si stanno scrivendo ora. */
  #scritture = 0;

  constructor(deposito: DepositoOsservato, opzioni: Opzioni = {}) {
    this.#deposito = deposito;
    this.#archivio = new Archivio(deposito);
    this.#opzioni = opzioni;
  }

  // Stato, nella forma che serve a useSyncExternalStore

  readonly leggiStato = (): StatoServizio => this.#stato;

  readonly osserva = (ascoltatore: () => void): (() => void) => {
    this.#ascoltatori.add(ascoltatore);
    return () => this.#ascoltatori.delete(ascoltatore);
  };

  #cambia(parte: Partial<StatoServizio>): void {
    this.#stato = { ...this.#stato, ...parte };
    for (const ascoltatore of this.#ascoltatori) ascoltatore();
  }

  /** Rilegge tutto dall'archivio: un'altra scheda può aver collegato, scollegato o inviato. */
  async #aggiorna(): Promise<void> {
    this.#accesso = await this.#archivio.leggiMeta(ACCESSO, accesso);
    const locale = this.#locale();
    const [io, conteggi, sync, ultima] = await Promise.all([
      this.#archivio.chiUsa(),
      locale?.conteggi() ?? INIZIALE.conteggi,
      locale?.stato() ?? null,
      this.#archivio.leggiMeta('ultima-sync', z.string()),
    ]);
    const fase = this.#inCorso ? 'in-corso' : this.#accesso ? 'fermo' : 'scollegato';
    const login = this.#accesso?.login ?? null;
    const errore = login ? this.#stato.errore : null;
    this.#cambia({ fase, login, io, conteggi, scarti: sync?.scarti ?? [], ultima, errore });
  }

  #locale(): Locale | null {
    return this.#accesso && new Locale(this.#deposito, this.#accesso.login);
  }

  // Quando

  /** Da chiamare una volta all'apertura. Restituisce la funzione per spegnere tutto. */
  avvia(): () => void {
    const smetti = this.#deposito.osserva(() => void this.#datiCambiati());
    const visibile = () => {
      if (document.visibilityState === 'visible') void this.sincronizza();
    };
    const inRete = () => void this.sincronizza();
    document.addEventListener('visibilitychange', visibile);
    window.addEventListener('online', inRete);
    this.#aggiorna().then(
      () => this.sincronizza(),
      () => this.#cambia({ fase: 'scollegato', errore: ERRORE_INTERNO }),
    );
    return () => {
      smetti();
      clearTimeout(this.#sveglia);
      document.removeEventListener('visibilitychange', visibile);
      window.removeEventListener('online', inRete);
    };
  }

  async #datiCambiati(): Promise<void> {
    try {
      await this.#aggiorna();
    } catch {
      return;
    }
    // Durante una sincronizzazione è lei stessa a scrivere: alla fine si ricontrolla comunque.
    if (!this.#inCorso && this.#stato.conteggi.daInviare) this.#programma(this.#pausa);
  }

  get #pausa(): number {
    return this.#scritture ? MENTRE_SI_SCRIVE : DOPO_UNA_MODIFICA;
  }

  /**
   * Da chiamare quando si apre un testo che si salva da solo. Restituisce la funzione da chiamare
   * quando si è finito: da lì le modifiche partono come sempre.
   */
  staScrivendo(): () => void {
    this.#scritture++;
    let finito = false;
    return () => {
      if (finito) return;
      finito = true;
      this.#scritture--;
      if (!this.#inCorso && this.#stato.conteggi.daInviare) this.#programma(this.#pausa);
    };
  }

  #programma(ms: number): void {
    clearTimeout(this.#sveglia);
    this.#sveglia = setTimeout(() => void this.sincronizza(), ms);
  }

  /** Non lancia errori: finiscono nello stato. Se ce n'è già una in corso, aspetta quella. */
  sincronizza(): Promise<void> {
    this.#inCorso ??= this.#esegui().finally(async () => {
      this.#inCorso = null;
      await this.#aggiorna().catch(() => {});
      this.#riprogramma();
    });
    return this.#inCorso;
  }

  async #esegui(): Promise<void> {
    clearTimeout(this.#sveglia);
    if (!this.#accesso) return;
    this.#cambia({ fase: 'in-corso' });
    try {
      if (navigator.onLine === false) throw new ErroreSync('rete');
      await conBlocco(async () => {
        // L'attesa può essere stata lunga: un'altra scheda può aver scollegato l'app.
        const attuale = await this.#archivio.leggiMeta(ACCESSO, accesso);
        if (!attuale) return;
        await sincronizza({
          github: new GitHub(attuale.token, this.#opzioni),
          locale: new Locale(this.#deposito, attuale.login),
          nome: attuale.nome,
          avanzamento: (avanzamento) => this.#cambia({ avanzamento }),
          ...(this.#opzioni.attendi && { attendi: this.#opzioni.attendi }),
        });
        await this.#archivio.scriviMeta('ultima-sync', istante());
      });
      this.#cambia({ errore: null, avanzamento: null });
    } catch (errore) {
      this.#attesa = errore instanceof ErroreSync ? errore.riprovaDopo : null;
      this.#cambia({
        errore:
          errore instanceof ErroreSync
            ? { motivo: errore.motivo, testo: errore.message }
            : ERRORE_INTERNO,
        avanzamento: null,
      });
    }
  }

  #riprogramma(): void {
    const { errore, conteggi, login } = this.#stato;
    if (!login) return;
    if (!errore && conteggi.daInviare) {
      this.#programma(this.#scritture ? MENTRE_SI_SCRIVE : DOPO_UN_INVIO);
    }
    if (errore && PASSEGGERI.includes(errore.motivo)) {
      this.#programma(Math.max(DOPO_UN_ERRORE, (this.#attesa ?? 0) - Date.now()));
    }
  }

  // Collegamento

  /** Controlla il token e solo se va bene lo conserva. Lancia `ErroreSync`. */
  async collega(token: string): Promise<void> {
    const github = new GitHub(token, this.#opzioni);
    const { login, name } = await github.utente();
    await github.controllaRepository();
    await github.testa();
    await github.controllaScrittura();
    const valore = { token, login: normalizzaLogin(login), nome: name?.trim() || login };
    await this.#archivio.scriviMeta(ACCESSO, valore);
    this.#cambia({ errore: null });
    await this.#aggiorna();
    void this.sincronizza();
  }

  /** Cancella il token. Libri, letture e modifiche da inviare restano su questo dispositivo. */
  async scollega(): Promise<void> {
    clearTimeout(this.#sveglia);
    const io = await this.#archivio.chiUsa();
    if (io) await this.#archivio.scriviMeta(ULTIMO_LOGIN, io);
    await this.#archivio.eliminaMeta(ACCESSO);
    await this.#aggiorna();
  }

  // Conflitti e copertine

  async conflitti(): Promise<ConflittoAperto[]> {
    return (await this.#locale()?.conflitti()) ?? [];
  }

  async risolvi(
    conflitto: { tipo: TipoFile; id: string; shaRemoto: string | null },
    scelta: Scelta,
  ): Promise<void> {
    await this.#locale()?.risolvi(conflitto, scelta);
  }

  /** Dall'archivio, oppure da GitHub la prima volta che serve. `null` se non c'è o manca la rete. */
  async copertina(libroId: string): Promise<Blob | null> {
    const presente = await this.#archivio.leggiCopertina(libroId);
    const locale = this.#locale();
    if (presente || !locale || !this.#accesso) return presente;
    const sha = await locale.copertinaMancante(libroId);
    if (!sha) return null;
    try {
      const byte = await new GitHub(this.#accesso.token, this.#opzioni).blob(sha);
      await locale.conservaCopertina(libroId, sha, byte);
    } catch {
      return null;
    }
    return this.#archivio.leggiCopertina(libroId);
  }

  /** L'altra immagine di un conflitto: si guarda soltanto, non si conserva. */
  async immagine(sha: string): Promise<Blob | null> {
    if (!this.#accesso) return null;
    try {
      const byte = await new GitHub(this.#accesso.token, this.#opzioni).blob(sha);
      return new Blob([byte], { type: 'image/jpeg' });
    } catch {
      return null;
    }
  }
}

const ERRORE_INTERNO = {
  motivo: 'interno',
  testo: 'Qualcosa è andato storto nell’app. Le modifiche restano su questo dispositivo.',
} as const;

/** Una sincronizzazione per volta anche con più schede aperte: le altre aspettano il turno. */
function conBlocco(lavoro: () => Promise<void>): Promise<void> {
  // Chi non ha i Web Locks (Safari prima del 15.4) sincronizza comunque: al peggio si riprova.
  if (typeof navigator.locks === 'undefined') return lavoro();
  return navigator.locks.request('goodlibrary-sync', lavoro);
}
