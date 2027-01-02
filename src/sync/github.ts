import { CONFIG } from '../config';
import { shaDiGit } from '../dominio/sha';
import { z } from '../dominio/zod';

const API = 'https://api.github.com';
const VERSIONE_API = '2026-03-10';
const TENTATIVI = 4;
/** Oltre questa attesa non si tiene occupata la sincronizzazione: si riprova più tardi. */
const ATTESA_MASSIMA = 15_000;
const TEMPO_MASSIMO = 45_000;
/** Un gruppo di testi che non arriva in questo tempo è troppo grande per la rete che c'è. */
const TEMPO_GRUPPO = 20_000;

export type MotivoSync =
  | 'token-errato'
  | 'non-visibile'
  | 'permesso'
  | 'limite'
  | 'non-privata'
  | 'ramo-mancante'
  | 'altro-ramo'
  | 'cancellazioni'
  | 'troncato'
  | 'versione-futura'
  | 'rete'
  | 'temporaneo'
  | 'occupato'
  | 'risposta'
  | 'serve-invito'
  | 'token-altrui'
  | 'token-uguale'
  | 'chiave-personale'
  | 'chiave-uguale'
  | 'chiave-diversa';

const NOME = `${CONFIG.organizzazione}/${CONFIG.repositoryDati}`;

export const TESTI: Record<MotivoSync, string> = {
  'token-errato':
    'GitHub non riconosce il token: è sbagliato, scaduto o revocato. Creane uno nuovo e, in Impostazioni, premi «Cambia token».',
  'non-visibile': `Il token funziona, ma non vede ${NOME}. O non comprende quella repository, o è ancora in attesa di approvazione dal proprietario dell’organizzazione.`,
  permesso:
    'Il token non può scrivere nella repository. Serve il permesso Contents → Read and write, e una scadenza entro 366 giorni.',
  limite: 'Troppe richieste a GitHub in poco tempo. L’app riproverà da sola più tardi.',
  'non-privata': `La repository ${NOME} è pubblica: chiunque potrebbe leggere i vostri dati. La sincronizzazione resta ferma finché non torna privata.`,
  'ramo-mancante': `Nella repository ${NOME} manca il ramo «${CONFIG.ramoDati}»: forse i dati hanno cambiato posto. Aggiorna l’app: chiudila, riaprila e, se compare, premi «Aggiorna». I libri e le modifiche sono al sicuro su questo dispositivo.`,
  'altro-ramo':
    'I dati su questo dispositivo vengono da un altro ramo della repository. Per non mescolarli la sincronizzazione è ferma.',
  cancellazioni:
    'Prima di aggiornare controlla i tuoi libri: molti stanno per sparire o cambiare. Su questo dispositivo non è stato toccato nulla.',
  troncato:
    'L’elenco dei file ricevuto da GitHub è incompleto. Per sicurezza non è stato cambiato nulla.',
  'versione-futura': 'I dati su GitHub vengono da una versione più recente: aggiorna l’app.',
  rete: 'GitHub non è raggiungibile. Le modifiche restano qui e partiranno al ritorno della rete.',
  temporaneo: 'GitHub ha un problema momentaneo. L’app riproverà da sola.',
  occupato:
    'Altri dispositivi stanno inviando modifiche nello stesso momento. L’app riproverà da sola.',
  risposta: 'GitHub ha risposto in un modo inatteso. Se succede ancora, aggiorna l’app.',
  'serve-invito':
    'Questa è la chiave del circolo, non un token personale: da sola non dice chi sei. Per entrare serve un invito, da chiedere a chi amministra.',
  'token-altrui':
    'Questo token è di un altro account di GitHub. Per cambiarlo serve uno nuovo dello stesso account.',
  'token-uguale': 'Questo è il token che usi già. Creane uno nuovo e incolla quello.',
  'chiave-personale':
    'Questo token appartiene a una persona del circolo. La chiave va creata con l’account di servizio.',
  'chiave-uguale': 'Questa è la chiave già in uso. Creane una nuova e incolla quella.',
  'chiave-diversa':
    'Questa non è la chiave in uso ora. Se l’hai appena creata puoi usarla, ma a chi è già entrato servirà un link nuovo.',
};

const AVVISA = 'Le tue modifiche restano qui. Avvisa chi ti ha invitato.';
const NON_VALE_PIU =
  'Il tuo invito non vale più. Chiedine uno nuovo a chi ti ha invitato: i tuoi libri restano qui.';
/** Per chi è entrato con un invito, e non sa che dietro c'è GitHub. */
const TESTI_INVITO: Partial<Record<MotivoSync, string>> = {
  'token-errato': NON_VALE_PIU,
  'non-visibile': NON_VALE_PIU,
  permesso: NON_VALE_PIU,
  limite: 'Troppe richieste in poco tempo. L’app riproverà da sola più tardi.',
  'non-privata': `I libri del circolo non sono più protetti, quindi per sicurezza è tutto fermo. ${AVVISA}`,
  'ramo-mancante': `I libri del circolo hanno cambiato posto. Aggiorna l’app: chiudila, riaprila e, se compare, premi «Aggiorna». I tuoi libri e le tue modifiche sono al sicuro su questo dispositivo. Se non basta, avvisa chi ti ha invitato.`,
  'altro-ramo': `I libri su questo dispositivo vengono da un altro archivio, e per non mescolarli è tutto fermo. ${AVVISA}`,
  troncato: 'L’elenco dei libri è arrivato incompleto. Per sicurezza non è stato cambiato nulla.',
  'versione-futura': 'Gli altri usano una versione più recente: aggiorna l’app.',
  rete: 'Non c’è rete. Le modifiche restano qui e partiranno appena torna.',
  temporaneo: 'C’è un problema momentaneo. L’app riproverà da sola.',
  risposta: 'È arrivata una risposta inattesa. Se succede ancora, aggiorna l’app.',
};

export type Tramite = 'token' | 'invito';
export const testoErrore = (motivo: MotivoSync, tramite: Tramite): string =>
  (tramite === 'invito' && TESTI_INVITO[motivo]) || TESTI[motivo];

/** Il messaggio viene sempre da `TESTI`: niente dettagli della richiesta, che contiene il token. */
export class ErroreSync extends Error {
  override name = 'ErroreSync';
  constructor(
    readonly motivo: MotivoSync,
    /** Istante (ms) prima del quale è inutile riprovare. */
    readonly riprovaDopo: number | null = null,
  ) {
    super(TESTI[motivo]);
  }
}

/** Il ramo è avanzato mentre si preparava l'invio: bisogna ricevere e riprovare. */
export class RamoSuperato extends Error {
  override name = 'RamoSuperato';
}

const sha = z.string().regex(/^[0-9a-f]{40}$/);
const conSha = z.object({ sha });
const utente = z.object({ login: z.string().min(1), name: z.string().nullish() });
const repository = z.object({ private: z.boolean() });
const riferimento = z.object({ object: conSha });
const commit = z.object({ sha, tree: conSha });
const albero = z.object({
  tree: z.array(z.object({ path: z.string(), type: z.string(), sha, size: z.number().optional() })),
  truncated: z.boolean(),
});
const blob = z.object({ content: z.string(), encoding: z.literal('base64') });
/** Un testo chiesto con GraphQL. Di ciò che non è un file mancano tutti i campi. */
const testoBlob = z.object({
  text: z.string(),
  isTruncated: z.literal(false),
  isBinary: z.literal(false).nullable(),
});
const rispostaGraphql = z.object({
  data: z.object({ repository: z.record(z.string(), z.unknown()).nullable() }).nullish(),
  errors: z
    .array(z.object({ type: z.string().nullish(), message: z.string().nullish() }))
    .nullish(),
});
const confronto = z.object({ status: z.enum(['ahead', 'behind', 'identical', 'diverged']) });

export interface VoceAlbero {
  path: string;
  type: string;
  sha: string;
  size?: number | undefined;
}

/** `sha: null` cancella il file; `content` lo crea senza una richiesta a parte. */
export type Cambio = { path: string } & ({ content: string } | { sha: string | null });

/**
 * Com'è andata con un gruppo di testi. `pesante`: nessuna risposta in tempo, conviene chiederne meno.
 * `assente`: da qui non si può avere nulla, e si passa a una richiesta per file. `meno`: i testi ci
 * sono, ma GitHub ne ha lasciati fuori perché erano troppi insieme.
 */
export type EsitoGruppo =
  | { esito: 'letti'; testi: Map<string, Uint8Array>; meno: boolean }
  | { esito: 'pesante' | 'assente' };

/** Chi firma un commit, quando il token non è suo. */
export interface Autore {
  name: string;
  email: string;
}

export interface Opzioni {
  fetch?: (richiesta: Request) => Promise<Response>;
  attendi?: (ms: number) => Promise<void>;
  /** Solo per i test: l'app usa sempre `CONFIG.ramoDati`. */
  ramo?: string;
}

/** I fine-grained token hanno questa forma. Controllarla evita anche intestazioni non valide. */
export function tokenPlausibile(token: string): boolean {
  return /^github_pat_[A-Za-z0-9_]{20,300}$/.test(token);
}

export class GitHub {
  /** Il ramo su cui si legge e si scrive. */
  readonly ramo: string;
  readonly #token: string;
  readonly #fetch: (richiesta: Request) => Promise<Response>;
  readonly #attendi: (ms: number) => Promise<void>;
  readonly #repo = `/repos/${NOME}`;
  #scadenza: string | null = null;
  #restano: { quante: number; finoA: number } | null = null;

  constructor(token: string, opzioni: Opzioni = {}) {
    // Un'intestazione non valida farebbe fallire fetch con un errore che riporta il token.
    if (!tokenPlausibile(token)) throw new ErroreSync('token-errato');
    this.#token = token;
    this.ramo = opzioni.ramo ?? CONFIG.ramoDati;
    this.#fetch = opzioni.fetch ?? ((richiesta) => fetch(richiesta));
    this.#attendi = opzioni.attendi ?? ((ms) => new Promise((fatto) => setTimeout(fatto, ms)));
  }

  /**
   * Quando scade il token, es. `2027-12-29`. Oggi GitHub lo scrive nelle risposte ma non lascia che
   * un browser lo legga: resta `null`, e la data va chiesta.
   */
  get scadenza(): string | null {
    return this.#scadenza;
  }

  /**
   * Le richieste rimaste in quest'ora, GraphQL escluso, e quando tornano tutte (ms). Con la chiave del
   * circolo sono di tutti insieme. `null` se non si sa.
   */
  get restano(): { quante: number; finoA: number } | null {
    return this.#restano;
  }

  utente() {
    return this.#chiedi('GET', '/user', utente);
  }

  /** Rifiuta una repository che non sia privata. */
  async controllaRepository(): Promise<void> {
    const { private: privata } = await this.#chiedi('GET', this.#repo, repository);
    if (!privata) throw new ErroreSync('non-privata');
  }

  /**
   * GitHub riporta i permessi della persona, non quelli del token: l'unico modo di sapere se può
   * scrivere è provarci. Un blob che nessun commit usa non compare da nessuna parte.
   */
  async controllaScrittura(): Promise<void> {
    await this.creaBlob(new TextEncoder().encode('prova di scrittura\n'));
  }

  /** SHA dell'ultimo commit del ramo. */
  async testa(): Promise<string> {
    const esito = await this.#chiedi('GET', `${this.#ramo('ref')}`, riferimento, [404, 409]);
    if (esito) return esito.object.sha;
    await this.controllaRepository(); // il 404 può anche dire che non si vede la repository
    throw new ErroreSync('ramo-mancante');
  }

  async alberoDelCommit(commitSha: string): Promise<string> {
    return (await this.#chiedi('GET', `${this.#repo}/git/commits/${commitSha}`, commit)).tree.sha;
  }

  /** Tutti i file. Un elenco troncato è un errore: i file mancanti sembrerebbero cancellati. */
  async albero(alberoSha: string): Promise<VoceAlbero[]> {
    const percorso = `${this.#repo}/git/trees/${alberoSha}?recursive=1`;
    const { tree, truncated } = await this.#chiedi('GET', percorso, albero);
    if (truncated) throw new ErroreSync('troncato');
    return tree.filter(({ type }) => type === 'blob');
  }

  async blob(blobSha: string): Promise<Uint8Array<ArrayBuffer>> {
    const { content } = await this.#chiedi('GET', `${this.#repo}/git/blobs/${blobSha}`, blob);
    return Uint8Array.from(atob(content.replace(/\s/g, '')), (c) => c.charCodeAt(0));
  }

  /**
   * I testi di molti file con una richiesta sola, che conta su un limite a parte. Ci sono solo quelli
   * il cui SHA, ricalcolato qui, è quello chiesto: chi manca, è troncato, è binario o è diverso va
   * chiesto con `blob`. Lancia un errore solo se le richieste sono finite.
   */
  async testi(shas: readonly string[]): Promise<EsitoGruppo> {
    const voci = shas.map(
      (uno, i) => `t${i}:object(oid:"${sha.parse(uno)}"){...on Blob{text isTruncated isBinary}}`,
    );
    const corpo = {
      query: `query($proprietario:String!,$nome:String!){repository(owner:$proprietario,name:$nome){${voci.join(' ')}}}`,
      variables: { proprietario: CONFIG.organizzazione, nome: CONFIG.repositoryDati },
    };
    for (let tentativo = 1; ; tentativo++) {
      const { risposta, dati } = await this.#invia('POST', '/graphql', corpo, TEMPO_GRUPPO);
      if (!risposta) return { esito: 'pesante' };
      const letta = risposta.ok ? rispostaGraphql.safeParse(dati).data : undefined;
      const errore = risposta.ok
        ? letta?.errors?.some(finite) && limite(risposta.headers)
        : interpreta(risposta, dati);
      if (errore && errore.motivo === 'limite') {
        const attesa = (errore.riprovaDopo ?? 0) - Date.now();
        if (tentativo === TENTATIVI || attesa > ATTESA_MASSIMA) throw errore;
        await this.#attendi(Math.max(0, attesa));
        continue;
      }
      if (errore) return { esito: errore.motivo === 'temporaneo' ? 'pesante' : 'assente' };
      const trovati = letta?.data?.repository;
      if (!trovati) {
        return { esito: letta?.errors?.some(troppoInsieme) ? 'pesante' : 'assente' };
      }
      const testi = new Map<string, Uint8Array>();
      for (const [i, uno] of shas.entries()) {
        const voce = testoBlob.safeParse(trovati[`t${i}`]).data;
        if (!voce) continue;
        const byte = new TextEncoder().encode(voce.text);
        if (shaDiGit(byte) === uno) testi.set(uno, byte);
      }
      return { esito: 'letti', testi, meno: letta?.errors?.some(troppoInsieme) ?? false };
    }
  }

  /** `true` se il ramo, ora a `testa`, contiene già `commitSha`. */
  async contiene(testa: string, commitSha: string): Promise<boolean> {
    if (testa === commitSha) return true;
    // Dalla seconda pagina in poi GitHub non elenca i file cambiati, che qui non servono e pesano.
    const percorso = `${this.#repo}/compare/${commitSha}...${testa}?per_page=1&page=2`;
    const esito = await this.#chiedi('GET', percorso, confronto, [404]);
    return esito?.status === 'ahead' || esito?.status === 'identical';
  }

  async creaBlob(byte: Uint8Array): Promise<string> {
    let testo = '';
    for (let i = 0; i < byte.length; i += 8192) {
      testo += String.fromCharCode(...byte.subarray(i, i + 8192));
    }
    const corpo = { content: btoa(testo), encoding: 'base64' };
    return (await this.#chiedi('POST', `${this.#repo}/git/blobs`, conSha, [], corpo)).sha;
  }

  async creaAlbero(base: string, cambi: Cambio[]): Promise<string> {
    const tree = cambi.map((cambio) => ({ mode: '100644', type: 'blob', ...cambio }));
    const corpo = { base_tree: base, tree };
    return (await this.#chiedi('POST', `${this.#repo}/git/trees`, conSha, [], corpo)).sha;
  }

  async creaCommit(
    message: string,
    tree: string,
    genitore: string,
    author: Autore | null = null,
  ): Promise<string> {
    const corpo = { message, tree, parents: [genitore], ...(author && { author }) };
    return (await this.#chiedi('POST', `${this.#repo}/git/commits`, conSha, [], corpo)).sha;
  }

  /** Senza `force`, sempre: se il ramo è avanzato lancia `RamoSuperato` e non tocca nulla. */
  async spostaRamo(commitSha: string): Promise<void> {
    const corpo = { sha: commitSha, force: false };
    const esito = await this.#chiedi('PATCH', this.#ramo('refs'), riferimento, [409, 422], corpo);
    if (!esito) throw new RamoSuperato();
  }

  /** Al singolare per leggere, al plurale per scrivere: così vogliono le API. */
  #ramo(risorsa: 'ref' | 'refs'): string {
    return `${this.#repo}/git/${risorsa}/heads/${this.ramo}`;
  }

  /** Con uno dei codici in `ammessi` restituisce `null` invece di fallire. */
  async #chiedi<V>(metodo: string, percorso: string, schema: z.ZodType<V>): Promise<V>;
  async #chiedi<V>(
    metodo: string,
    percorso: string,
    schema: z.ZodType<V>,
    ammessi: [],
    corpo: unknown,
  ): Promise<V>;
  async #chiedi<V>(
    metodo: string,
    percorso: string,
    schema: z.ZodType<V>,
    ammessi: number[],
    corpo?: unknown,
  ): Promise<V | null>;
  async #chiedi<V>(
    metodo: string,
    percorso: string,
    schema: z.ZodType<V>,
    ammessi: number[] = [],
    corpo?: unknown,
  ): Promise<V | null> {
    // Ripetere una POST è innocuo: blob e alberi dipendono solo dal contenuto, e un commit in più
    // non si vede finché il ramo non lo raggiunge.
    for (let tentativo = 1; ; tentativo++) {
      const { risposta, dati } = await this.#invia(metodo, percorso, corpo);
      if (risposta?.ok) {
        const esito = schema.safeParse(dati);
        if (esito.success) return esito.data;
        throw new ErroreSync('risposta');
      }
      if (risposta && ammessi.includes(risposta.status)) return null;
      const errore = risposta ? interpreta(risposta, dati) : new ErroreSync('rete');
      if (!['rete', 'temporaneo', 'limite'].includes(errore.motivo)) throw errore;
      const attesa = errore.riprovaDopo
        ? errore.riprovaDopo - Date.now()
        : 1000 * 2 ** (tentativo - 1) * (0.75 + Math.random() / 2);
      if (tentativo === TENTATIVI || attesa > ATTESA_MASSIMA) throw errore;
      await this.#attendi(Math.max(0, attesa));
    }
  }

  /** `risposta` è `null` se la rete è caduta, anche a metà del corpo. */
  async #invia(
    metodo: string,
    percorso: string,
    corpo: unknown,
    tempo = TEMPO_MASSIMO,
  ): Promise<{ risposta: Response | null; dati: unknown }> {
    try {
      const risposta = await this.#fetch(
        new Request(API + percorso, {
          method: metodo,
          headers: {
            accept: 'application/vnd.github+json',
            authorization: `Bearer ${this.#token}`,
            'x-github-api-version': VERSIONE_API,
            ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
          },
          ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
          cache: 'no-store',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(tempo),
        }),
      );
      const scade = risposta.headers.get('github-authentication-token-expiration');
      this.#scadenza ??= /^\d{4}-\d{2}-\d{2}/.exec(scade ?? '')?.[0] ?? null;
      if (risposta.headers.get('x-ratelimit-resource') === 'core') {
        const [quante, finoA] = ['remaining', 'reset'].map((nome) =>
          Number(risposta.headers.get(`x-ratelimit-${nome}`) ?? Number.NaN),
        ) as [number, number];
        if (Number.isFinite(quante + finoA)) this.#restano = { quante, finoA: finoA * 1000 };
      }
      const testo = await risposta.text();
      return { risposta, dati: inJson(testo) };
    } catch {
      return { risposta: null, dati: null };
    }
  }
}

function inJson(testo: string): unknown {
  try {
    return JSON.parse(testo);
  } catch {
    return null;
  }
}

const conMessaggio = z.object({ message: z.string() });

function interpreta(risposta: Response, dati: unknown): ErroreSync {
  const { status, headers } = risposta;
  if (status === 401) return new ErroreSync('token-errato');
  if (status === 404) return new ErroreSync('non-visibile');
  if (status === 403 || status === 429) {
    const messaggio = conMessaggio.safeParse(dati).data?.message ?? '';
    const esaurite = headers.get('x-ratelimit-remaining') === '0';
    if (status === 429 || headers.has('retry-after') || esaurite || /rate limit/i.test(messaggio)) {
      return limite(headers);
    }
    return new ErroreSync('permesso');
  }
  return new ErroreSync(status >= 500 || status === 408 ? 'temporaneo' : 'risposta');
}

type ErroreGraphql = { type?: string | null | undefined; message?: string | null | undefined };
/** GraphQL dice che le richieste sono finite anche con una risposta 200. */
const finite = ({ type, message }: ErroreGraphql) =>
  type === 'RATE_LIMITED' || /rate limit/i.test(message ?? '');
const troppoInsieme = ({ type, message }: ErroreGraphql) =>
  type === 'RESOURCE_LIMITS_EXCEEDED' || /resource limits|timeout|timed out/i.test(message ?? '');

const limite = (headers: Headers) => new ErroreSync('limite', quando(headers));

/** GitHub chiede di attendere almeno un minuto quando non dice quanto. */
function quando(headers: Headers): number {
  const attesa = Number(headers.get('retry-after') ?? Number.NaN);
  const esaurite = headers.get('x-ratelimit-remaining') === '0';
  if (Number.isFinite(attesa)) return Date.now() + attesa * 1000;
  const azzeramento = Number(headers.get('x-ratelimit-reset') ?? Number.NaN) * 1000;
  return esaurite && Number.isFinite(azzeramento) ? azzeramento : Date.now() + 60_000;
}
