import { Archivio } from '../archivio/archivio';
import type { DepositoOsservato } from '../archivio/depositoOsservato';
import { ACCESSO, ULTIMO_LOGIN } from '../archivio/identita';
import { Visibili } from '../archivio/visibili';
import { maiEntrato } from '../dominio/amicizie';
import { istante } from '../dominio/date';
import { normalizzaLogin } from '../dominio/id';
import { copertinaRicevuta } from '../dominio/jpeg';
import type { Utente } from '../dominio/schemi';
import { z } from '../dominio/zod';
import type { Allarme, Risposta } from './allarme';
import { type Chiave, chiaveDelCircolo, cifra, impronta, segui } from './chiave';
import {
  type Circolo,
  type Decisione,
  guardaCircolo,
  nuovaPersona,
  type Situazione,
  scriviCircolo,
  stessoNome,
} from './circolo';
import {
  type Autore,
  ErroreSync,
  GitHub,
  type MotivoSync,
  type Opzioni,
  type Tramite,
  testoErrore,
} from './github';
import { type Invito, NOME_MASSIMO, scriviInvito } from './invito';
import {
  type ConflittoAperto,
  type Conteggi,
  Locale,
  type Scarto,
  type Scelta,
  type Sospeso,
  type TipoFile,
} from './locale';
import { verificaRamo } from './ramo';
import { type Avanzamento, sincronizza } from './sincronizza';

const accesso = z.object({
  token: z.string(),
  login: z.string(),
  nome: z.string(),
  /** Con un invito il token è la chiave del circolo, e chi si è lo dice l'invito. */
  tramite: z.enum(['token', 'invito']).default('token'),
  /**
   * Quando scade il proprio token, detto da chi lo ha creato. `null` se non scade o non si sa; manca
   * se non lo si è ancora mai chiesto.
   */
  scadenza: z.iso.date().nullable().optional().catch(undefined),
});
type Accesso = z.infer<typeof accesso>;

/** Riga di `meta` con la chiave del circolo: solo sui dispositivi di chi amministra. */
const CHIAVE = 'chiave-circolo';
/** Riga di `meta` con il nome casuale di questo dispositivo. */
const DISPOSITIVO = 'dispositivo';

/** Riga di `meta`: a chi, e di chi, si è già detto che amministra e vede la libreria di tutti. */
export const DETTO_GESTORE = 'detto-gestore';
/** `gestisce` è `null` se lo ha detto l'invito, che conosce solo il nome. */
export const dettoGestore = z.object({ io: z.string(), gestisce: z.string().nullable() });

/** Il nome visibile può essere più lungo di quanto un invito ammette. */
const accorcia = (nome: string) => nome.trim().slice(0, NOME_MASSIMO).trim();

const conservata = chiaveDelCircolo.extend({
  /** Dopo un cambio la chiave di prima va eliminata a mano, dall'account di servizio. */
  daEliminare: z.boolean().default(false),
});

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
  tramite: Tramite | null;
  /**
   * Di chi è entrato con un token suo, mai il token stesso. `scadenza` manca se non la si è ancora
   * chiesta, ed è `null` se non scade o non si sa.
   */
  token: { scadenza?: string | null | undefined } | null;
  /** La chiave comune e chi è uscito; `null` se nessuno ha mai preparato gli inviti. */
  circolo: Circolo | null;
  /** Di chi amministra, mai con la chiave stessa; `null` se su questo dispositivo non c'è. */
  chiave: { scadenza: string; daEliminare: boolean } | null;
  conteggi: Conteggi;
  errore: { motivo: MotivoSync | 'interno'; testo: string } | null;
  /**
   * Solo per chi sta entrando e non ha ancora ricevuto tutto: le richieste di quest'ora sono finite, e
   * si riprende da soli a quest'ora. Ciò che è già arrivato resta.
   */
  pausa: string | null;
  /** Molti dei miei libri stanno per sparire: è tutto fermo finché non si risponde. */
  allarme: Allarme | null;
  avanzamento: Avanzamento | null;
  /** Ultima sincronizzazione riuscita. */
  ultima: string | null;
  scarti: Scarto[];
}

const INIZIALE: StatoServizio = {
  fase: 'avvio',
  login: null,
  io: null,
  tramite: null,
  token: null,
  circolo: null,
  chiave: null,
  conteggi: { daInviare: 0, conflitti: 0, soloQui: 0 },
  errore: null,
  pausa: null,
  allarme: null,
  avanzamento: null,
  ultima: null,
  scarti: [],
};

/** Decide quando sincronizzare e racconta all'interfaccia come sta andando. */
export class Servizio {
  readonly #deposito: DepositoOsservato;
  readonly #archivio: Archivio;
  readonly #visibili: Visibili;
  readonly #opzioni: Opzioni;
  readonly #ascoltatori = new Set<() => void>();
  #stato = INIZIALE;
  #accesso: Accesso | null = null;
  #inCorso: Promise<void> | null = null;
  /** Istante prima del quale GitHub ha chiesto di non riprovare. */
  #attesa: number | null = null;
  #sveglia: ReturnType<typeof setTimeout> | undefined;
  /** Copertine che non si possono accettare: riscaricarle ogni volta che si guardano non serve. */
  readonly #rifiutate = new Set<string>();
  /** Quanti testi si stanno scrivendo ora. */
  #scritture = 0;
  #scelte = 0;

  constructor(deposito: DepositoOsservato, opzioni: Opzioni = {}) {
    this.#deposito = deposito;
    this.#archivio = new Archivio(deposito);
    this.#visibili = new Visibili(deposito);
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
    const [io, chiave, conteggi, sync, allarme, ultima] = await Promise.all([
      this.#archivio.chiUsa(),
      this.#archivio.leggiMeta(CHIAVE, conservata),
      locale?.conteggi() ?? INIZIALE.conteggi,
      locale?.stato() ?? null,
      locale?.allarme() ?? null,
      this.#archivio.leggiMeta('ultima-sync', z.string()),
    ]);
    const fase = this.#inCorso ? 'in-corso' : this.#accesso ? 'fermo' : 'scollegato';
    const login = this.#accesso?.login ?? null;
    const errore = login ? this.#stato.errore : null;
    this.#cambia({
      fase,
      login,
      io,
      tramite: this.#accesso?.tramite ?? null,
      token: this.#accesso?.tramite === 'token' ? { scadenza: this.#accesso.scadenza } : null,
      circolo: sync?.circolo?.dati ?? null,
      chiave: chiave && { scadenza: chiave.scadenza, daEliminare: chiave.daEliminare },
      conteggi,
      // Dopo una risposta che fa ripartire non c'è più nulla da chiedere, anche se manca la rete.
      allarme: allarme?.scelta === 'chiedi' || allarme?.scelta === 'tieni' ? allarme : null,
      scarti: sync?.scarti ?? [],
      ultima,
      errore,
      pausa: errore && this.#stato.pausa,
    });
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
    // Durante una sincronizzazione è lei a scrivere, e contare le modifiche vuol dire rileggere tutto:
    // in un circolo grande rallenterebbe il primo ingresso. Alla fine si ricontrolla comunque.
    if (this.#inCorso) return;
    try {
      await this.#aggiorna();
    } catch {
      return;
    }
    if (!this.#inCorso && this.#stato.conteggi.daInviare && !this.#scelte) {
      this.#programma(this.#pausa);
    }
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
    return this.#quandoFinisce(() => this.#scritture--);
  }

  /**
   * Come `staScrivendo`, per una scelta fatta di tanti tocchi: finché non si è finito non parte nulla,
   * nemmeno dopo una pausa lunga. Se l'app si chiude prima, le modifiche partono alla riapertura.
   */
  staScegliendo(): () => void {
    this.#scelte++;
    return this.#quandoFinisce(() => this.#scelte--);
  }

  #quandoFinisce(togli: () => void): () => void {
    let finito = false;
    return () => {
      if (finito) return;
      finito = true;
      togli();
      void this.#datiCambiati();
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
        // Se la chiave nuova era già arrivata, la vecchia può non valere più.
        await this.#passaAllaNuova();
        if (!(await this.#unGiro())) return;
        const passato = await this.#passaAllaNuova();
        const presenza = await this.#segnaPresenza();
        if ((await this.#segnaGestore()) || presenza || passato) await this.#unGiro();
        await this.#archivio.scriviMeta('ultima-sync', istante());
      });
      this.#cambia({ errore: null, pausa: null, avanzamento: null });
    } catch (errore) {
      this.#attesa = errore instanceof ErroreSync ? errore.riprovaDopo : null;
      const limite = errore instanceof ErroreSync && errore.motivo === 'limite';
      const entrato =
        limite &&
        (await this.#locale()
          ?.stato()
          .catch(() => null));
      this.#cambia({
        errore:
          errore instanceof ErroreSync
            ? { motivo: errore.motivo, testo: this.#testo(errore) }
            : ERRORE_INTERNO,
        pausa: limite && !entrato ? istante(new Date(Date.now() + this.#traQuanto)) : null,
        avanzamento: null,
      });
      // Finché è tutto fermo, a ogni giro si riprova a mettere al sicuro le copertine.
      if (errore instanceof ErroreSync && errore.motivo === 'cancellazioni') {
        const nota = await this.#locale()?.allarme();
        if (nota?.scelta === 'tieni') await this.#salvaCopertine().catch(() => {});
      }
    }
  }

  #testo({ motivo }: ErroreSync): string {
    return testoErrore(motivo, this.#accesso?.tramite ?? 'token');
  }

  /** `false` se nel frattempo un'altra scheda ha scollegato l'app. */
  async #unGiro(): Promise<boolean> {
    const attuale = await this.#archivio.leggiMeta(ACCESSO, accesso);
    if (!attuale) return false;
    await sincronizza({
      github: new GitHub(attuale.token, this.#opzioni),
      locale: new Locale(this.#deposito, attuale.login),
      nome: attuale.nome,
      autore: await this.#firma(attuale),
      avanzamento: (avanzamento) => this.#cambia({ avanzamento }),
      attendi: this.#attendi,
    });
    return true;
  }

  readonly #attendi = (ms: number): Promise<void> =>
    this.#opzioni.attendi?.(ms) ?? new Promise((fatto) => setTimeout(fatto, ms));

  /** Con un invito il token è di tutti: il commit porta il nome della persona. */
  async #firma({ login, nome, tramite }: Accesso): Promise<Autore | null> {
    if (tramite !== 'invito') return null;
    const suo = await this.#archivio.leggi('utenti', login).catch(() => null);
    // Git non ammette questi segni nel nome di chi firma.
    const name = (suo?.nome ?? nome).replace(/[<>\p{Cc}]/gu, '').trim();
    return { name: name || login, email: `${login}@goodlibrary.invalid` };
  }

  #riprogramma(): void {
    const { errore, conteggi, login } = this.#stato;
    if (!login) return;
    if (!errore && conteggi.daInviare && !this.#scelte) {
      this.#programma(this.#scritture ? MENTRE_SI_SCRIVE : DOPO_UN_INVIO);
    }
    if (errore && PASSEGGERI.includes(errore.motivo)) {
      this.#programma(this.#traQuanto);
    }
  }

  /** Dopo un errore che passa da solo, tra quanti millisecondi si riprova. */
  get #traQuanto(): number {
    return Math.max(DOPO_UN_ERRORE, (this.#attesa ?? 0) - Date.now());
  }

  // Collegamento

  /**
   * Con il proprio token, che dice chi si è, oppure con un invito, che lo dice al suo posto.
   * Controlla che funzioni e solo allora lo conserva. Lancia `ErroreSync`. `scadenza` è quella del
   * token, `null` se non scade.
   */
  async collega(chi: string | Invito, scadenza?: string | null): Promise<void> {
    const valore =
      typeof chi === 'string' ? await this.#conToken(chi, scadenza) : await this.#conInvito(chi);
    await this.#archivio.scriviMeta(ACCESSO, valore);
    if (typeof chi !== 'string' && chi.gestore) {
      await this.#archivio.scriviMeta(DETTO_GESTORE, { io: chi.id, gestisce: null });
    }
    this.#cambia({ errore: null });
    await this.#aggiorna();
    void this.sincronizza();
  }

  /**
   * Sostituisce il proprio token senza scollegarsi: libri, modifiche da inviare e stato restano dove
   * sono. Il nuovo deve essere della stessa persona. Funziona anche se quello di prima è scaduto.
   */
  async cambiaToken(token: string, scadenza: string | null): Promise<void> {
    const attuale = await this.#archivio.leggiMeta(ACCESSO, accesso);
    if (attuale?.tramite !== 'token') throw new Error('Prima collegati.');
    if (attuale.token === token) throw new ErroreSync('token-uguale');
    const nuovo = await this.#conToken(token, scadenza);
    if (nuovo.login !== attuale.login) throw new ErroreSync('token-altrui');
    if (!(await this.#sostituisci(ACCESSO, attuale.token, nuovo))) {
      throw new Error('Intanto il collegamento è cambiato.');
    }
    this.#cambia({ errore: null });
    await this.#aggiorna();
    // Quella in corso usa ancora il token di prima, e può non riuscire.
    void Promise.resolve(this.#inCorso).then(() => this.sincronizza());
  }

  /** Quando scade il token in uso; `null` se non scade o non si sa. Dopo non lo si chiede più. */
  async segnaScadenza(scadenza: string | null): Promise<void> {
    const attuale = await this.#archivio.leggiMeta(ACCESSO, accesso);
    if (attuale?.tramite !== 'token') return;
    await this.#sostituisci(ACCESSO, attuale.token, { ...attuale, scadenza });
    await this.#aggiorna();
  }

  async #conToken(token: string, scadenza: string | null | undefined): Promise<Accesso> {
    const github = new GitHub(token, this.#opzioni);
    const { login, name } = await github.utente();
    const testa = await this.#controllaAccesso(github);
    const { circolo } = (await guardaCircolo(github, testa)).situazione;
    // Con la sola chiave si entrerebbe tutti come la stessa persona, che non esiste.
    if (circolo?.servizio === normalizzaLogin(login)) throw new ErroreSync('serve-invito');
    const nome = name?.trim() || login;
    return {
      token,
      login: normalizzaLogin(login),
      nome,
      tramite: 'token',
      scadenza: github.scadenza ?? scadenza,
    };
  }

  async #conInvito({ token, id, nome }: Invito): Promise<Accesso> {
    await this.#controllaAccesso(new GitHub(token, this.#opzioni));
    return { token, login: id, nome, tramite: 'invito' };
  }

  /** La repository si vede, è privata e ci si può scrivere. Restituisce la testa del ramo. */
  async #controllaAccesso(github: GitHub): Promise<string> {
    await github.controllaRepository();
    const testa = await github.testa();
    await github.controllaScrittura();
    return testa;
  }

  /** Modifiche di chi usa questo dispositivo che gli altri non hanno ancora, anche se è uscito. */
  async inSospeso(): Promise<number> {
    const io = await this.#archivio.chiUsa();
    if (!io) return 0;
    const { daInviare, conflitti } = await new Locale(this.#deposito, io).conteggi();
    return daInviare + conflitti;
  }

  /** Il codice per entrare come me da un altro dispositivo; `null` se qui non c'è la chiave. */
  async mioInvito(): Promise<string | null> {
    const mio = this.#accesso;
    if (!mio) return null;
    if (mio.tramite === 'token') return this.invitoPer(mio.login, mio.nome);
    const nome = (await this.#firma(mio))?.name ?? mio.nome;
    return this.#invito(mio.token, mio.login, nome);
  }

  /** Dentro c'è anche il nome di chi amministra: chi entra deve saperlo prima. */
  async #invito(token: string, id: string, nome: string): Promise<string> {
    const { utenti, gestisce } = await this.#visibili.tutto();
    const gestore = gestisce && (utenti.find(({ login }) => login === gestisce)?.nome ?? gestisce);
    return scriviInvito({
      token,
      id,
      nome: accorcia(nome) || id,
      gestore: gestore && (accorcia(gestore) || gestisce),
    });
  }

  /** Cancella il token. Libri, letture e modifiche da inviare restano su questo dispositivo. */
  async scollega(): Promise<void> {
    clearTimeout(this.#sveglia);
    const io = await this.#archivio.chiUsa();
    if (io) await this.#archivio.scriviMeta(ULTIMO_LOGIN, io);
    await this.#archivio.eliminaMeta(ACCESSO);
    await this.#aggiorna();
  }

  // La chiave del circolo, dalla parte di chi la usa

  /**
   * Se chi amministra ha cambiato la chiave, la nuova è nella repository cifrata con la vecchia.
   * Si sostituisce solo dopo averla provata: se qualcosa va storto si ritenta al prossimo giro.
   */
  async #passaAllaNuova(): Promise<boolean> {
    const attuale = await this.#archivio.leggiMeta(ACCESSO, accesso);
    const mia = await this.#archivio.leggiMeta(CHIAVE, chiaveDelCircolo);
    const rinnovi = (await this.#locale()?.stato())?.circolo?.dati.rinnovi ?? [];
    if (!attuale || !rinnovi.length) return false;
    if (mia) {
      const nuova = await segui(rinnovi, mia.chiave);
      if (nuova && (await this.#vale(nuova))) await this.#sostituisci(CHIAVE, mia.chiave, nuova);
    }
    if (attuale.tramite !== 'invito') return false;
    const nuova = await segui(rinnovi, attuale.token);
    if (!nuova || !(await this.#vale(nuova))) return false;
    return this.#sostituisci(ACCESSO, attuale.token, { ...attuale, token: nuova.chiave });
  }

  async #vale({ chiave }: Chiave): Promise<boolean> {
    try {
      await this.#controllaAccesso(new GitHub(chiave, this.#opzioni));
      return true;
    } catch {
      return false;
    }
  }

  /** Scrive solo se c'è ancora ciò che si è visto: un'altra scheda può essere già uscita. */
  #sostituisci(riga: string, vecchia: string, valore: Accesso | Chiave): Promise<boolean> {
    const segreto = z.union([
      accesso.transform(({ token }) => token),
      chiaveDelCircolo.transform(({ chiave }) => chiave),
    ]);
    return this.#deposito.transazione('scrittura', async (t) => {
      const ora = segreto.safeParse((await t.meta.leggi(riga))?.valore).data;
      if (ora !== vecchia) return false;
      await t.meta.scrivi({ id: riga, valore });
      return true;
    });
  }

  /** Completa il proprio profilo: dispositivo e amicizie. Dice se è cambiato qualcosa. */
  async #segnaPresenza(): Promise<boolean> {
    const attuale = await this.#archivio.leggiMeta(ACCESSO, accesso);
    if (!attuale) return false;
    const gestisce = (await this.#locale()?.stato())?.circolo?.dati.gestisce ?? null;
    if (attuale.tramite !== 'invito') return this.#archivio.segnaPresenza(null, gestisce);
    let nome = await this.#archivio.leggiMeta(DISPOSITIVO, z.string().regex(/^[0-9a-f]{8}$/));
    if (!nome) {
      nome = crypto.randomUUID().slice(0, 8);
      await this.#archivio.scriviMeta(DISPOSITIVO, nome);
    }
    const dispositivo = { nome, impronta: await impronta(attuale.token) };
    return this.#archivio.segnaPresenza(dispositivo, gestisce);
  }

  // La chiave del circolo, dalla parte di chi amministra

  /**
   * Chi amministra lo dice nel file comune, dove tutti lo leggono: da lì viene l'amicizia con tutti.
   * Lo scrive la sua app, che si riconosce perché ha la chiave in uso. Se c'è già qualcuno, resta.
   */
  async #segnaGestore(): Promise<boolean> {
    const mia = await this.#archivio.leggiMeta(CHIAVE, chiaveDelCircolo);
    const io = this.#accesso?.login;
    const noto = (await this.#locale()?.stato())?.circolo?.dati;
    if (!mia || !io || !noto || noto.gestisce) return false;
    const segno = await impronta(mia.chiave);
    if (noto.impronta !== segno) return false;
    await this.#amministra(async ({ circolo }) =>
      !circolo || circolo.gestisce || circolo.impronta !== segno
        ? null
        : { messaggio: `${io} gestisce il circolo`, circolo: { ...circolo, gestisce: io } },
    );
    return true;
  }

  /** Un invito da mandare; `null` se su questo dispositivo non c'è la chiave. */
  async invitoPer(id: string, nome: string): Promise<string | null> {
    const mia = await this.#archivio.leggiMeta(CHIAVE, chiaveDelCircolo);
    return mia && this.#invito(mia.chiave, id, nome);
  }

  /**
   * Conserva qui la chiave del circolo, la prima volta o su un altro dispositivo di chi amministra.
   * Se non è quella in uso la rifiuta, a meno che `nuova` dica che è voluto.
   */
  async impostaChiave(chiave: string, scadenza: string, { nuova = false } = {}): Promise<void> {
    await this.#cambiaChiave(chiave, scadenza, async ({ circolo }, servizio, segno) => {
      if (circolo && circolo.impronta !== segno && !nuova) throw new ErroreSync('chiave-diversa');
      if (circolo?.impronta === segno) return null;
      return {
        messaggio: 'imposta la chiave del circolo',
        circolo: { ...this.#comune(circolo), servizio, impronta: segno, rinnovi: [] },
      };
    });
  }

  /** Sostituisce la chiave: chi ha la vecchia riceve la nuova da solo, cifrata. */
  async rinnovaChiave(chiave: string, scadenza: string): Promise<void> {
    const mia = await this.#archivio.leggiMeta(CHIAVE, chiaveDelCircolo);
    if (!mia) throw new Error('Su questo dispositivo non c’è la chiave da rinnovare.');
    if (mia.chiave === chiave) throw new ErroreSync('chiave-uguale');
    const passaggio = await cifra(mia.chiave, { chiave, scadenza });
    await this.#cambiaChiave(chiave, scadenza, async ({ circolo }, servizio, segno) => {
      if (circolo?.impronta === segno) return null;
      // Da un altro dispositivo può essere già cambiata: chi ha quella attuale resterebbe fuori.
      if (circolo && circolo.impronta !== passaggio.da) throw new ErroreSync('chiave-diversa');
      return {
        messaggio: 'rinnova la chiave del circolo',
        circolo: {
          ...this.#comune(circolo),
          servizio,
          impronta: segno,
          rinnovi: [...(circolo?.rinnovi ?? []), passaggio],
        },
      };
    });
  }

  /**
   * Toglie l'accesso a una persona. La chiave nuova non si lascia nella repository, nemmeno
   * cifrata: chi esce ha la vecchia e potrebbe aprirla. Agli altri serve un link nuovo.
   */
  async rimuovi(id: string, chiave: string, scadenza: string): Promise<void> {
    if (id === this.#accesso?.login) throw new Error('Non puoi togliere te stesso dal circolo.');
    await this.#cambiaChiave(chiave, scadenza, async ({ circolo }, servizio, segno) => {
      const usciti = [...new Set([...(circolo?.usciti ?? []), id])].sort();
      if (circolo?.impronta === segno) {
        // Riprendendo dopo un'interruzione la persona è già fuori: altrimenti è la chiave di prima.
        if (circolo.usciti.includes(id)) return null;
        throw new ErroreSync('chiave-uguale');
      }
      const comune = this.#comune(
        circolo?.gestisce === id ? { ...circolo, gestisce: null } : circolo,
      );
      return {
        messaggio: `toglie ${id} dal circolo`,
        circolo: { ...comune, servizio, impronta: segno, rinnovi: [], usciti },
      };
    });
  }

  /** Ciò che resta quando cambia la chiave. Se nessuno gestisce ancora il circolo, è chi la cambia. */
  #comune(circolo: Circolo | null) {
    const { usciti = [], annullati = [], gestisce = null } = circolo ?? {};
    return {
      versione: 1 as const,
      usciti,
      annullati,
      gestisce: gestisce ?? this.#accesso?.login ?? null,
    };
  }

  /** Prova la chiave, scrive il file comune e solo alla fine la conserva qui. */
  async #cambiaChiave(
    chiave: string,
    scadenza: string,
    decidi: (s: Situazione, servizio: string, segno: string) => Promise<Decisione | null>,
  ): Promise<void> {
    const mio = this.#accesso;
    if (!mio) throw new Error('Prima collegati.');
    const github = new GitHub(chiave, this.#opzioni);
    const servizio = normalizzaLogin((await github.utente()).login);
    const { dati: utenti } = await this.#archivio.elenca('utenti');
    const diQualcuno = utenti.some(({ login }) => login === servizio);
    if (diQualcuno || (mio.tramite === 'token' && mio.login === servizio)) {
      throw new ErroreSync('chiave-personale');
    }
    await this.#controllaAccesso(github);
    const valore = chiaveDelCircolo.parse({ chiave, scadenza: github.scadenza ?? scadenza });
    const segno = await impronta(chiave);
    await this.#amministra((situazione) => decidi(situazione, servizio, segno));
    const vecchia = await this.#archivio.leggiMeta(CHIAVE, chiaveDelCircolo);
    const cambiata = vecchia !== null && vecchia.chiave !== chiave;
    const daEliminare = cambiata || (await this.#daEliminare());
    await this.#archivio.scriviMeta(CHIAVE, { ...valore, daEliminare });
    // Chi amministra può essere a sua volta entrato con un invito.
    if (vecchia && mio.tramite === 'invito' && mio.token === vecchia.chiave) {
      await this.#sostituisci(ACCESSO, vecchia.chiave, { ...mio, token: chiave });
    }
    await this.#aggiorna();
    await this.sincronizza();
  }

  async #daEliminare(): Promise<boolean> {
    return (await this.#archivio.leggiMeta(CHIAVE, conservata))?.daEliminare ?? false;
  }

  /** Chi amministra ha eliminato la chiave di prima dall'account di servizio. */
  async vecchiaEliminata(): Promise<void> {
    const mia = await this.#archivio.leggiMeta(CHIAVE, chiaveDelCircolo);
    if (mia) await this.#archivio.scriviMeta(CHIAVE, mia);
    await this.#aggiorna();
  }

  async #amministra(decidi: (s: Situazione) => Promise<Decisione | null>): Promise<void> {
    const mio = this.#accesso;
    if (!mio) throw new Error('Prima collegati.');
    const github = new GitHub(mio.token, this.#opzioni);
    const locale = new Locale(this.#deposito, mio.login);
    const verifica = (testa: string) => verificaRamo(github, locale, testa);
    await scriviCircolo(github, await this.#firma(mio), verifica, decidi, this.#attendi);
  }

  /**
   * Crea il profilo di una persona nuova, già amica di chi la invita. Il nome può essere già usato:
   * l'id sarà diverso.
   */
  async invita(nome: string): Promise<{ id: string; nome: string }> {
    const io = this.#accesso?.login;
    if (!io) throw new Error('Prima collegati.');
    const { dati: libri } = await this.#archivio.elenca('libri');
    const proprietari = libri.flatMap(({ creatoDa }) => creatoDa ?? []);
    let creato = { id: '', nome: '' };
    await this.#amministra(async ({ occupati }) => {
      const nuovo = nuovaPersona(nome, new Set([...occupati, ...proprietari]), io);
      creato = { id: nuovo.login, nome: nuovo.nome };
      return { messaggio: `invita ${nuovo.login}`, nuovo };
    });
    await this.#archivio.decidiAmicizia(creato.id, true);
    await this.sincronizza();
    return creato;
  }

  /** Come `sincronizza`, per chi non può proseguire con dati vecchi. */
  async #aggiornaODillo(): Promise<void> {
    await this.sincronizza();
    if (this.#stato.errore) throw new Error(this.#stato.errore.testo);
  }

  /** Chi ha già questo nome, guardando anche gli inviti fatti da un altro dispositivo. */
  async omonimi(nome: string): Promise<Utente[]> {
    await this.#aggiornaODillo();
    const { dati } = await this.#archivio.elenca('utenti');
    return dati.filter((utente) => stessoNome(utente.nome, nome));
  }

  /**
   * Toglie il profilo di chi non ha mai aperto il link. La chiave non cambia: un link già mandato
   * funziona ancora, e chi lo apre ricompare.
   */
  async annullaInvito(id: string): Promise<void> {
    for (let tentativo = 1; tentativo <= 5; tentativo++) {
      await this.#aggiornaODillo();
      const noto = (await this.#locale()?.stato())?.commit;
      let superato = false;
      await this.#amministra(async ({ testa, circolo }) => {
        // Chi è stato invitato può entrare proprio ora: si decide solo su ciò che si è appena letto.
        superato = testa !== noto;
        if (superato || !circolo) return null;
        const tolto = await this.#archivio.leggi('utenti', id);
        if (!tolto) return null;
        if (!(await this.#maiUsato(tolto))) {
          throw new Error('Questo invito è già stato usato: non si può più annullare.');
        }
        const annullati = [...new Set([...circolo.annullati, id])].sort();
        return {
          messaggio: `annulla l’invito di ${id}`,
          tolto,
          circolo: { ...circolo, annullati },
        };
      });
      if (superato) continue;
      await this.sincronizza();
      return;
    }
    throw new ErroreSync('occupato');
  }

  async #maiUsato(utente: Utente): Promise<boolean> {
    const { login: id } = utente;
    if (id === this.#accesso?.login) return false;
    const [libri, letture] = await Promise.all([
      this.#archivio.elenca('libri'),
      this.#archivio.elenca('letture'),
    ]);
    const attivi = new Set([
      ...libri.dati.map(({ creatoDa }) => creatoDa),
      ...letture.dati.map((lettura) => lettura.utente),
    ]);
    return maiEntrato(utente, attivi);
  }

  /** Chi era uscito torna nel circolo, con i libri che aveva. Gli serve un invito. */
  async riammetti(id: string): Promise<void> {
    await this.#amministra(async ({ circolo }) => {
      if (!circolo?.usciti.includes(id)) return null;
      const usciti = circolo.usciti.filter((altro) => altro !== id);
      return { messaggio: `riammette ${id} nel circolo`, circolo: { ...circolo, usciti } };
    });
    await this.sincronizza();
  }

  // Conflitti e copertine

  async conflitti(): Promise<ConflittoAperto[]> {
    return (await this.#locale()?.conflitti()) ?? [];
  }

  /** Libri da tenere o da cancellare, dopo aver cancellato tutto da un altro dispositivo. */
  async sospesi(): Promise<Sospeso[]> {
    return (await this.#locale()?.sospesi()) ?? [];
  }

  /** La risposta a molti libri che stanno per sparire. */
  async rispondi(risposta: Risposta): Promise<void> {
    if (!this.#accesso) return;
    // Rimettendoli si rinuncia alle copertine che non si trovano più: prima bisogna averci provato.
    if (risposta === 'rimetti') await this.#salvaCopertine();
    await this.#locale()?.rispondi(risposta);
    await this.#aggiorna();
    // Quella in corso può aver già deciso di fermarsi.
    await this.#inCorso;
    await this.sincronizza();
  }

  /**
   * Scarica le copertine dei miei libri che non sono ancora qui. Quelle che non esistono più si
   * saltano; se manca la rete lancia un errore, perché di loro non si sa ancora nulla.
   */
  async #salvaCopertine(): Promise<void> {
    const [locale, accesso] = [this.#locale(), this.#accesso];
    if (!locale || !accesso) return;
    const github = new GitHub(accesso.token, this.#opzioni);
    for (const { id, sha } of await locale.copertineSoloLi()) {
      let byte: Uint8Array;
      try {
        byte = await github.blob(sha);
      } catch (errore) {
        if (errore instanceof ErroreSync && errore.motivo === 'non-visibile') continue;
        throw errore;
      }
      await locale.conservaCopertina(id, sha, byte).catch(() => {});
    }
  }

  async risolvi(
    conflitto: { tipo: TipoFile; id: string; shaRemoto: string | null },
    scelta: Scelta,
  ): Promise<void> {
    await this.#locale()?.risolvi(conflitto, scelta);
  }

  /**
   * Dall'archivio, oppure da GitHub la prima volta che serve. `null` se non c'è, se manca la rete o
   * se il libro è di chi non è un amico.
   */
  async copertina(libroId: string): Promise<Blob | null> {
    return (await this.cercaCopertina(libroId)).foto;
  }

  /** Come `copertina`, ma se non c'è dice perché: solo a volte serve riprovare. */
  async cercaCopertina(libroId: string): Promise<CopertinaCercata> {
    if (!(await this.#visibili.copertina(libroId))) return NON_ESISTE;
    const presente = await this.#archivio.leggiCopertina(libroId);
    if (presente) return { foto: presente };
    const locale = this.#locale();
    if (!locale || !this.#accesso) return NON_ORA;
    const sha = await locale.copertinaMancante(libroId);
    if (!sha || this.#rifiutate.has(sha)) return NON_ESISTE;
    try {
      const byte = await new GitHub(this.#accesso.token, this.#opzioni).blob(sha);
      await locale.conservaCopertina(libroId, sha, byte);
    } catch (errore) {
      if (!(errore instanceof ErroreSync)) this.#rifiutate.add(sha);
      else if (errore.motivo !== 'non-visibile') return NON_ORA;
      return NON_ESISTE;
    }
    const foto = await this.#archivio.leggiCopertina(libroId);
    return foto ? { foto } : NON_ESISTE;
  }

  /** L'altra immagine di un conflitto: si guarda soltanto, non si conserva. */
  async immagine(sha: string): Promise<Blob | null> {
    if (!this.#accesso) return null;
    try {
      const byte = await new GitHub(this.#accesso.token, this.#opzioni).blob(sha);
      return new Blob([copertinaRicevuta(byte)], { type: 'image/jpeg' });
    } catch {
      return null;
    }
  }
}

/** `non-ora`: manca la rete, o GitHub non risponde. Più tardi può riuscire. */
export type CopertinaCercata = { foto: Blob } | { foto: null; perche: 'non-esiste' | 'non-ora' };
const NON_ESISTE: CopertinaCercata = { foto: null, perche: 'non-esiste' };
const NON_ORA: CopertinaCercata = { foto: null, perche: 'non-ora' };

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
