import { amicoDi } from '../dominio/amicizie';
import { creaUtente } from '../dominio/crea';
import { scriviJson } from '../dominio/formato';
import { LOGIN } from '../dominio/id';
import { perConfronto, slug } from '../dominio/normalizza';
import { percorsoDi } from '../dominio/percorsi';
import type { Utente } from '../dominio/schemi';
import { z } from '../dominio/zod';
import { IMPRONTA, rinnovo } from './chiave';
import { type Autore, type Cambio, ErroreSync, type GitHub, RamoSuperato } from './github';

/** Alla radice della repository dei dati. Lo scrive solo chi amministra. */
export const FILE_CIRCOLO = 'circolo.json';
const VERSIONE = 1;
const TENTATIVI = 5;

const login = z.string().regex(LOGIN);
/** Ciò che tutti devono sapere della chiave comune. La chiave in chiaro non c'è mai. */
export const circolo = z.object({
  versione: z.literal(VERSIONE),
  /** Login dell'account di servizio: nessuno può usarlo come identità. */
  servizio: login,
  /** Impronta della chiave in uso. */
  impronta: z.string().regex(IMPRONTA),
  rinnovi: z.array(rinnovo).default([]),
  /** Chi non fa più parte del circolo: i suoi libri restano. */
  usciti: z.array(login).default([]),
  /**
   * Inviti annullati prima di essere usati. Il loro id non si riassegna: chi avesse ancora il
   * vecchio link entrerebbe al posto di un'altra persona.
   */
  annullati: z.array(login).default([]),
  /**
   * Chi amministra: è amico di tutti, e tutti lo sanno prima di entrare. Uno solo. `null` finché la
   * sua app non lo scrive: fino ad allora valgono le regole di chiunque.
   */
  gestisce: login.nullable().default(null),
});
export type Circolo = z.infer<typeof circolo>;

const conVersione = z.looseObject({ versione: z.number().int().min(1) });

/** Lancia `ErroreSync` se il file viene da una versione più recente o non si capisce. */
export function leggiCircolo(testo: string): Circolo {
  let grezzo: unknown;
  try {
    grezzo = JSON.parse(testo);
  } catch {
    throw new ErroreSync('risposta');
  }
  const esito = circolo.safeParse(grezzo);
  if (esito.success) return esito.data;
  const futura = (conVersione.safeParse(grezzo).data?.versione ?? 0) > VERSIONE;
  throw new ErroreSync(futura ? 'versione-futura' : 'risposta');
}

export interface Situazione {
  /** Il commit che si sta guardando. */
  testa: string;
  circolo: Circolo | null;
  /** Nomi già usati nella repository, anche da chi non ha più un profilo. */
  occupati: Set<string>;
}

/** Com'è ora il circolo su GitHub. */
export async function guardaCircolo(github: GitHub, testa: string) {
  const alberoSha = await github.alberoDelCommit(testa);
  const file = await github.albero(alberoSha);
  const suo = file.find(({ path }) => path === FILE_CIRCOLO);
  const attuale = suo ? leggiCircolo(new TextDecoder().decode(await github.blob(suo.sha))) : null;
  const occupati = new Set<string>([...(attuale?.usciti ?? []), ...(attuale?.annullati ?? [])]);
  if (attuale) occupati.add(attuale.servizio);
  for (const { path } of file) {
    const nome = /^(?:utenti\/([^/]+)\.json|letture\/([^/]+)\/.+)$/.exec(path);
    const trovato = nome?.[1] ?? nome?.[2];
    if (trovato) occupati.add(trovato);
  }
  return { alberoSha, situazione: { testa, circolo: attuale, occupati } satisfies Situazione };
}

export interface Decisione {
  messaggio: string;
  circolo?: Circolo;
  /** Un profilo che non esiste ancora: è l'unico caso in cui si scrive quello di un altro. */
  nuovo?: Utente;
  /** Il profilo di chi non ha mai usato l'invito. */
  tolto?: Utente;
}

/**
 * Un commit di chi amministra, fuori dalla sincronizzazione. `decidi` riceve ciò che c'è su GitHub
 * in quel momento, e viene richiamata se intanto il ramo è avanzato. Con `null` non si scrive nulla.
 * `verifica` riceve la testa del ramo e lancia un errore se non è quello di questo dispositivo.
 */
export async function scriviCircolo(
  github: GitHub,
  autore: Autore | null,
  verifica: (testa: string) => Promise<void>,
  decidi: (situazione: Situazione) => Promise<Decisione | null>,
  attendi: (ms: number) => Promise<void>,
): Promise<void> {
  for (let tentativo = 1; tentativo <= TENTATIVI; tentativo++) {
    const testa = await github.testa();
    await github.controllaRepository();
    await verifica(testa);
    const { alberoSha, situazione } = await guardaCircolo(github, testa);
    const decisione = await decidi(situazione);
    if (!decisione) return;
    const cambi: Cambio[] = [];
    if (decisione.circolo) {
      const content = `${JSON.stringify(decisione.circolo, null, 2)}\n`;
      cambi.push({ path: FILE_CIRCOLO, content });
    }
    if (decisione.nuovo) {
      if (situazione.occupati.has(decisione.nuovo.login))
        throw new Error('Questo nome esiste già.');
      const content = scriviJson('utenti', decisione.nuovo);
      cambi.push({ path: percorsoDi('utenti', decisione.nuovo), content });
    }
    if (decisione.tolto) cambi.push({ path: percorsoDi('utenti', decisione.tolto), sha: null });
    const albero = await github.creaAlbero(alberoSha, cambi);
    if (albero === alberoSha) return;
    try {
      const commit = await github.creaCommit(decisione.messaggio, albero, testa, autore);
      await github.spostaRamo(commit);
      return;
    } catch (errore) {
      if (!(errore instanceof RamoSuperato)) throw errore;
      await attendi(Math.random() * 500 * tentativo);
    }
  }
  throw new ErroreSync('occupato');
}

/**
 * Come sta una persona rispetto alla chiave in uso. `passa`: ha una chiave vecchia, ma aprendo
 * l'app troverà da sola la nuova. `link`: almeno un suo dispositivo ha bisogno di un link nuovo.
 */
export type Passaggio = 'mai-entrato' | 'dentro' | 'passa' | 'link';

export function passaggio({ dispositivi }: Utente, { impronta, rinnovi }: Circolo): Passaggio {
  const vecchie = dispositivi.map((voce) => voce.slice(-16)).filter((sua) => sua !== impronta);
  if (!dispositivi.length) return 'mai-entrato';
  if (!vecchie.length) return 'dentro';
  return vecchie.every((sua) => rinnovi.some(({ da }) => da === sua)) ? 'passa' : 'link';
}

/** Due nomi che si leggono uguali: `Marco` e ` marco `. */
export function stessoNome(a: string, b: string): boolean {
  const [x, y] = [a, b].map((nome) => perConfronto(nome) || nome.trim());
  return x === y;
}

/** `Marco Rossi` → `marco-rossi`, oppure `marco-rossi-2` se c'è già. Nasce amico di chi lo invita. */
export function nuovaPersona(
  nome: string,
  occupati: ReadonlySet<string>,
  invitante: string,
): Utente {
  const base = slug(nome).slice(0, 30).replace(/-$/, '') || 'amico';
  let id = base;
  for (let n = 2; occupati.has(id); n++) id = `${base}-${n}`;
  return creaUtente(id, nome, [], amicoDi([invitante]));
}
