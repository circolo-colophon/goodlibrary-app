import { CONFIG } from '../config';
import { sha1, shaDiGit } from '../dominio/sha';

// GitHub simulato in memoria: solo per i test, l'app non lo importa mai. Risponde come le Git Data
// API vere, errori compresi. Gli SHA dei file sono quelli di git, quelli di alberi e commit no.

type Albero = Map<string, string>;

interface CommitFinto {
  albero: string;
  genitori: string[];
  messaggio: string;
  autore: string;
}

export interface Persona {
  login: string;
  name?: string | null;
  /** Senza accesso alla repository GitHub risponde 404, senza scrittura 403. */
  accesso?: 'scrittura' | 'lettura' | 'nessuno';
}

/** Un file come lo descrive GraphQL. */
export interface TestoFinto {
  isTruncated: boolean;
  isBinary: boolean;
  text: string | null;
}

/** Oltre questa lunghezza GraphQL taglia il testo: misurato sulle API vere. */
const TESTO_MASSIMO = 512_000;

const PREFISSO = `/repos/${CONFIG.organizzazione}/${CONFIG.repositoryDati}`;

export class GitHubFinto {
  readonly persone = new Map<string, Persona>();
  readonly #blob = new Map<string, Uint8Array>();
  readonly #alberi = new Map<string, Albero>();
  readonly #commit = new Map<string, CommitFinto>();
  readonly rami = new Map<string, string>();
  /** `METODO /percorso` di ogni richiesta arrivata, senza la parte comune. */
  readonly richieste: string[] = [];
  /** Tutto ciò che è passato fuori dall'intestazione del token: indirizzi e corpi. */
  readonly traffico: string[] = [];
  /** L'autore indicato in ogni commit creato, `null` se lo ha scelto GitHub. */
  readonly firme: ({ name: string; email: string } | null)[] = [];
  privata = true;
  troncato = false;
  /**
   * Quante richieste restano in quest'ora, comuni a tutti come con la chiave del circolo. `core` sono
   * quelle di oggi, `graphql` i punti dell'altra API. `null`: nessun limite.
   */
  limiti: { core: number; graphql: number; azzeramento: number } | null = null;
  /** Cambia, o toglie, un testo chiesto con GraphQL prima di rispondere. */
  ritocca: ((sha: string, voce: TestoFinto) => TestoFinto | null) | null = null;
  /** Se restituisce una risposta, GitHub dà quella senza eseguire la richiesta. */
  intercetta: ((metodo: string, percorso: string) => Response | null) | null = null;
  #contatore = 0;

  /** `ramo` è quello guardato da `testa`, `file`, `cronologia` e dalle altre scorciatoie dei test. */
  constructor(public ramo: string = CONFIG.ramoDati) {
    const albero = this.#nuovoAlbero(new Map([['README.md', this.#nuovoBlob('# goodlibrary\n')]]));
    const primo = this.#nuovoCommit({ albero, genitori: [], messaggio: 'README', autore: '' });
    this.rami.set('main', primo);
    this.rami.set(ramo, primo);
  }

  /** Aggiunge una persona e restituisce il suo token. `segno` serve ad averne più di uno. */
  invita(persona: Persona, segno = 'x'): string {
    const token = `github_pat_${persona.login.replaceAll('-', '_')}_${segno.repeat(24)}`;
    this.persone.set(token, persona);
    return token;
  }

  get testa(): string {
    return this.rami.get(this.ramo) ?? '';
  }

  /** I messaggi del ramo, dal più recente. */
  get cronologia(): string[] {
    const messaggi: string[] = [];
    let sha: string | undefined = this.testa;
    while (sha) {
      const commit = this.#commit.get(sha);
      if (commit) messaggi.push(commit.messaggio);
      sha = commit?.genitori[0];
    }
    return messaggi;
  }

  /** Chi ha aggiunto, cambiato o cancellato quale file, dal più recente. */
  get scritture(): { autore: string; percorso: string; testo: string }[] {
    const tutte: { autore: string; percorso: string; testo: string }[] = [];
    let commit = this.#commit.get(this.testa);
    while (commit) {
      const { autore, albero, genitori } = commit;
      const padre: CommitFinto | undefined = this.#commit.get(genitori[0] ?? '');
      const [dopo, prima] = [albero, padre?.albero ?? ''].map(
        (sha) => this.#alberi.get(sha) ?? new Map<string, string>(),
      ) as [Albero, Albero];
      for (const percorso of new Set([...prima.keys(), ...dopo.keys()])) {
        if (prima.get(percorso) === dopo.get(percorso)) continue;
        // Di un file cancellato conta che cosa c'era.
        const byte = this.#blob.get(dopo.get(percorso) ?? prima.get(percorso) ?? '');
        tutte.push({ autore, percorso, testo: new TextDecoder().decode(byte) });
      }
      commit = padre;
    }
    return tutte;
  }

  /** I byte di un file del ramo, per i test sulle immagini. */
  byte(percorso: string): Uint8Array | null {
    const sha = this.#alberi.get(this.#commit.get(this.testa)?.albero ?? '')?.get(percorso);
    return (sha && this.#blob.get(sha)) || null;
  }

  /** Contenuto attuale del ramo: percorso e testo. */
  get file(): Record<string, string> {
    const albero = this.#alberi.get(this.#commit.get(this.testa)?.albero ?? '') ?? new Map();
    return Object.fromEntries(
      [...albero]
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([percorso, sha]) => [percorso, new TextDecoder().decode(this.#blob.get(sha))]),
    );
  }

  /** Come una modifica fatta a mano dal sito. `null` cancella il file. */
  scriviAMano(file: Record<string, string | Uint8Array | null>): void {
    const albero = new Map(this.#alberi.get(this.#commit.get(this.testa)?.albero ?? ''));
    for (const [percorso, contenuto] of Object.entries(file)) {
      if (contenuto === null) albero.delete(percorso);
      else albero.set(percorso, this.#nuovoBlob(contenuto));
    }
    const nuovo = {
      albero: this.#nuovoAlbero(albero),
      genitori: [this.testa],
      messaggio: 'a mano',
      autore: '',
    };
    this.rami.set(this.ramo, this.#nuovoCommit(nuovo));
  }

  /** Il trasloco del piano 8: `main` riceve gli stessi commit e il ramo di prima sparisce. */
  trasloca(): void {
    this.rami.set('main', this.testa);
    this.rami.delete(this.ramo);
    this.ramo = 'main';
  }

  /** Il ramo riportato con la forza a un altro commit, o ricreato. */
  riscrivi(commit: string): void {
    this.rami.set(this.ramo, commit);
  }

  /** Un commit senza genitori con i soli file indicati, come in un ramo ricreato da zero. */
  daZero(file: Record<string, string | Uint8Array>): void {
    const voci = Object.entries(file).map(([percorso, contenuto]): [string, string] => [
      percorso,
      this.#nuovoBlob(contenuto),
    ]);
    const albero = this.#nuovoAlbero(new Map(voci));
    this.riscrivi(this.#nuovoCommit({ albero, genitori: [], messaggio: 'da zero', autore: '' }));
  }

  /** Come GitHub quando fa pulizia: di ciò che nessun ramo raggiunge non resta nulla. */
  faiPulizia(): void {
    const commit = new Set([...this.rami.values()]);
    for (const sha of commit) for (const g of this.#commit.get(sha)?.genitori ?? []) commit.add(g);
    for (const sha of [...this.#commit.keys()]) if (!commit.has(sha)) this.#commit.delete(sha);
    const alberi = new Set([...this.#commit.values()].map(({ albero }) => albero));
    for (const sha of [...this.#alberi.keys()]) if (!alberi.has(sha)) this.#alberi.delete(sha);
    const blob = new Set([...this.#alberi.values()].flatMap((albero) => [...albero.values()]));
    for (const sha of [...this.#blob.keys()]) if (!blob.has(sha)) this.#blob.delete(sha);
  }

  readonly fetch = async (richiesta: Request): Promise<Response> => {
    const { pathname, search } = new URL(richiesta.url);
    const testo = await richiesta.text();
    const percorso = pathname.replace(PREFISSO, '');
    this.richieste.push(`${richiesta.method} ${percorso}`);
    this.traffico.push(`${richiesta.method} ${richiesta.url} ${testo}`);
    const intercettata = this.intercetta?.(richiesta.method, percorso);
    if (intercettata) return intercettata;

    const token = richiesta.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
    const persona = this.persone.get(token);
    if (!persona) return errore(401, 'Bad credentials');
    const quale = pathname === '/graphql' ? 'graphql' : 'core';
    if (this.limiti && this.limiti[quale] <= 0) return this.#esaurite(quale);
    if (this.limiti) this.limiti[quale]--;
    const esito = this.#rispondi(richiesta.method, pathname, search, testo, persona);
    return this.#conLimiti(esito, quale);
  };

  #rispondi(
    metodo: string,
    pathname: string,
    search: string,
    testo: string,
    persona: Persona,
  ): Response {
    const percorso = pathname.replace(PREFISSO, '');
    if (pathname === '/user') {
      return risposta(200, { login: persona.login, name: persona.name ?? null });
    }
    if (pathname === '/graphql') return this.#graphql(testo, persona);
    if (!pathname.startsWith(PREFISSO) || persona.accesso === 'nessuno') {
      return errore(404, 'Not Found');
    }
    if (metodo !== 'GET' && persona.accesso === 'lettura') {
      return errore(403, 'Resource not accessible by personal access token');
    }
    const corpo = testo ? (JSON.parse(testo) as Record<string, unknown>) : {};
    return this.#esegui(`${metodo} ${percorso}`, search, corpo, persona.login);
  }

  #conLimiti(esito: Response, quale: 'core' | 'graphql'): Response {
    if (!this.limiti) return esito;
    esito.headers.set('x-ratelimit-resource', quale);
    esito.headers.set('x-ratelimit-remaining', String(this.limiti[quale]));
    esito.headers.set('x-ratelimit-reset', String(this.limiti.azzeramento));
    return esito;
  }

  /** Le richieste di quest'ora sono finite. GraphQL lo dice con un 200, le altre API con un 403. */
  #esaurite(quale: 'core' | 'graphql'): Response {
    const message = 'API rate limit exceeded for user ID 1.';
    return this.#conLimiti(
      quale === 'core'
        ? errore(403, message)
        : risposta(200, { errors: [{ type: 'RATE_LIMITED', message }] }),
      quale,
    );
  }

  /** Solo la domanda che fa l'app: tanti file della repository, ognuno con il suo SHA. */
  #graphql(testo: string, persona: Persona): Response {
    const { query, variables } = JSON.parse(testo) as {
      query: string;
      variables: Record<string, string>;
    };
    const { organizzazione, repositoryDati } = CONFIG;
    if (
      persona.accesso === 'nessuno' ||
      variables.proprietario !== organizzazione ||
      variables.nome !== repositoryDati
    ) {
      const errors = [{ type: 'NOT_FOUND', message: 'Could not resolve to a Repository' }];
      return risposta(200, { data: { repository: null }, errors });
    }
    const repository: Record<string, TestoFinto | null> = {};
    for (const [, nome = '', sha = ''] of query.matchAll(
      /(\w+): ?object\(oid: ?"([0-9a-f]{40})"\)/g,
    )) {
      const byte = this.#blob.get(sha);
      const voce = byte ? comeTesto(byte) : null;
      repository[nome] = voce && this.ritocca ? this.ritocca(sha, voce) : voce;
    }
    return risposta(200, { data: { repository } });
  }

  #esegui(
    richiesta: string,
    search: string,
    corpo: Record<string, unknown>,
    autore: string,
  ): Response {
    const [, azione = '', argomento = ''] =
      /^(\w+ (?:\/git\/\w+|\/compare)?)\/?(.*)$/.exec(richiesta) ?? [];
    switch (azione) {
      case 'GET ':
        return risposta(200, { private: this.privata });
      case 'GET /git/ref': {
        const sha = this.rami.get(argomento.replace('heads/', ''));
        return sha ? risposta(200, { object: { sha, type: 'commit' } }) : errore(404, 'Not Found');
      }
      case 'GET /git/commits': {
        const commit = this.#commit.get(argomento);
        if (!commit) return errore(404, 'Not Found');
        return risposta(200, { sha: argomento, tree: { sha: commit.albero } });
      }
      case 'GET /git/trees': {
        const albero = this.#alberi.get(argomento);
        if (!albero || search !== '?recursive=1') return errore(404, 'Not Found');
        const tree = [...albero].map(([path, sha]) => ({
          path,
          mode: '100644',
          type: 'blob',
          sha,
          size: this.#blob.get(sha)?.length,
        }));
        return risposta(200, {
          sha: argomento,
          tree: this.troncato ? tree.slice(0, 1) : tree,
          truncated: this.troncato,
        });
      }
      case 'GET /git/blobs': {
        const byte = this.#blob.get(argomento);
        if (!byte) return errore(404, 'Not Found');
        // Come GitHub, va a capo ogni 60 caratteri.
        const content = inBase64(byte).replace(/.{60}/g, '$&\n');
        return risposta(200, { sha: argomento, size: byte.length, encoding: 'base64', content });
      }
      case 'GET /compare': {
        const [base = '', testa = ''] = argomento.split('...');
        if (!this.#commit.has(base) || !this.#commit.has(testa)) return errore(404, 'Not Found');
        const avanti = this.#discende(testa, base);
        const indietro = this.#discende(base, testa);
        const status = avanti
          ? indietro
            ? 'identical'
            : 'ahead'
          : indietro
            ? 'behind'
            : 'diverged';
        return risposta(200, { status });
      }
      case 'POST /git/blobs': {
        const byte = Uint8Array.from(atob(String(corpo.content)), (c) => c.charCodeAt(0));
        return risposta(201, { sha: this.#nuovoBlob(byte) });
      }
      case 'POST /git/trees':
        return this.#creaAlbero(corpo);
      case 'POST /git/commits': {
        const genitori = corpo.parents as string[];
        const albero = String(corpo.tree);
        if (!this.#alberi.has(albero) || !genitori.every((sha) => this.#commit.has(sha))) {
          return errore(422, 'Tree SHA does not exist');
        }
        const messaggio = String(corpo.message);
        // Chi entra con un invito usa il token dell'account di servizio, ma firma con il suo nome.
        const firma = corpo.author as { name: string; email: string } | undefined;
        const chi = firma ? firma.email.replace(/@.*/, '') : autore;
        const sha = this.#nuovoCommit({ albero, genitori, messaggio, autore: chi });
        this.firme.push(firma ?? null);
        return risposta(201, { sha, tree: { sha: albero } });
      }
      case 'PATCH /git/refs': {
        const ramo = argomento.replace('heads/', '');
        const attuale = this.rami.get(ramo);
        const sha = String(corpo.sha);
        if (!attuale || !this.#commit.has(sha)) return errore(422, 'Reference does not exist');
        if (corpo.force !== false || !this.#discende(sha, attuale)) {
          return errore(422, 'Update is not a fast forward');
        }
        this.rami.set(ramo, sha);
        return risposta(200, { object: { sha, type: 'commit' } });
      }
      default:
        return errore(404, 'Not Found');
    }
  }

  #creaAlbero(corpo: Record<string, unknown>): Response {
    const base = this.#alberi.get(String(corpo.base_tree));
    if (!base) return errore(422, 'base_tree is not a valid tree oid');
    const albero = new Map(base);
    for (const voce of corpo.tree as { path: string; sha?: string | null; content?: string }[]) {
      if (voce.content !== undefined) albero.set(voce.path, this.#nuovoBlob(voce.content));
      else if (voce.sha === null) {
        if (!albero.delete(voce.path)) return errore(422, 'GitRPC::BadObjectState');
      } else if (voce.sha && this.#blob.has(voce.sha)) albero.set(voce.path, voce.sha);
      else return errore(422, 'tree.sha is not a valid blob');
    }
    return risposta(201, { sha: this.#nuovoAlbero(albero) });
  }

  #discende(figlio: string, antenato: string): boolean {
    const daVedere = [figlio];
    const visti = new Set<string>();
    for (let sha = daVedere.pop(); sha; sha = daVedere.pop()) {
      if (sha === antenato) return true;
      if (visti.has(sha)) continue;
      visti.add(sha);
      daVedere.push(...(this.#commit.get(sha)?.genitori ?? []));
    }
    return false;
  }

  #nuovoBlob(contenuto: string | Uint8Array): string {
    const byte = typeof contenuto === 'string' ? new TextEncoder().encode(contenuto) : contenuto;
    const sha = shaDiGit(byte);
    this.#blob.set(sha, byte);
    return sha;
  }

  #nuovoAlbero(albero: Albero): string {
    const righe = [...albero].map((voce) => voce.join(' ')).sort();
    const sha = sha1(new TextEncoder().encode(`tree ${righe.join('\n')}`));
    this.#alberi.set(sha, albero);
    return sha;
  }

  #nuovoCommit(commit: CommitFinto): string {
    const testo = `commit ${++this.#contatore} ${commit.albero} ${commit.genitori.join(' ')}`;
    const sha = sha1(new TextEncoder().encode(testo));
    this.#commit.set(sha, commit);
    return sha;
  }
}

function risposta(stato: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status: stato,
    headers: { 'content-type': 'application/json' },
  });
}

function errore(stato: number, message: string): Response {
  return risposta(stato, { message, status: String(stato) });
}

/** Un file binario non ha testo; i caratteri non validi si perdono, senza che GitHub lo dica. */
function comeTesto(byte: Uint8Array): TestoFinto {
  if (byte.includes(0)) return { isTruncated: false, isBinary: true, text: null };
  const intero = new TextDecoder('utf-8', { ignoreBOM: true }).decode(byte);
  return {
    isTruncated: intero.length > TESTO_MASSIMO,
    isBinary: false,
    text: intero.slice(0, TESTO_MASSIMO),
  };
}

function inBase64(byte: Uint8Array): string {
  let testo = '';
  for (const n of byte) testo += String.fromCharCode(n);
  return btoa(testo);
}
