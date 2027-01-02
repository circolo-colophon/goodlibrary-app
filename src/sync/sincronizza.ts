import { ErroreDati } from '../dominio/formato';
import { PESO_MASSIMO_COPERTINA } from '../dominio/jpeg';
import { FILE_SCHEMA, leggiFile } from '../dominio/percorsi';
import { VERSIONE_SCHEMA } from '../dominio/schemi';
import { shaDiGit } from '../dominio/sha';
import { z } from '../dominio/zod';
import { FILE_CIRCOLO, leggiCircolo } from './circolo';
import { type Autore, type Cambio, ErroreSync, type GitHub, RamoSuperato } from './github';
import { lasciaAgliAltri, type Ricevuto, SOGLIA_GRUPPI, scaricaAGruppi } from './gruppi';
import {
  type DaRicevere,
  type Locale,
  type Modifica,
  riconosci,
  type Scarto,
  type StatoSync,
} from './locale';
import { messaggio } from './messaggio';
import { verificaRamo } from './ramo';

const TENTATIVI = 5;
const RICHIESTE_INSIEME = 6;
const PESO_MASSIMO_JSON = 1_000_000;
/** Voci per richiesta quando si crea l'albero: un'importazione grande va divisa. */
const VOCI_PER_ALBERO = 300;
/**
 * GitHub accetta circa 80 scritture al minuto, e ogni copertina ne costa una. Le altre partono con
 * la sincronizzazione successiva.
 */
export const COPERTINE_PER_INVIO = 30;

const CONTENUTO_SCHEMA = `${JSON.stringify({ versione: VERSIONE_SCHEMA }, null, 2)}\n`;
const fileSchema = z.looseObject({ versione: z.number().int().min(1) });

export interface Avanzamento {
  fatti: number;
  totali: number;
}

export interface Lavoro {
  github: GitHub;
  locale: Locale;
  /** Nome con cui creare il proprio profilo, se manca. */
  nome: string;
  /** Chi firma i commit, se il token non è suo. */
  autore?: Autore | null;
  avanzamento?: (stato: Avanzamento) => void;
  attendi?: (ms: number) => Promise<void>;
}

/** Riceve, fonde e invia. Se si interrompe in un punto qualsiasi, basta richiamarla. */
export async function sincronizza(lavoro: Lavoro): Promise<void> {
  const { github, locale } = lavoro;
  const attendi = lavoro.attendi ?? ((ms) => new Promise<void>((fatto) => setTimeout(fatto, ms)));
  for (let tentativo = 1; tentativo <= TENTATIVI; tentativo++) {
    const testa = await github.testa();
    await verificaRamo(github, locale, testa);
    await recuperaInvio(github, locale, testa);
    let stato = await locale.stato();

    const nuovo =
      stato?.commit !== testa ||
      stato.schema !== VERSIONE_SCHEMA ||
      stato.circolo === undefined ||
      // Finché non si sa chi gestisce si guarda ogni volta: può averlo letto una versione dell'app
      // che non lo capiva, e chi vede tutto non deve restare nascosto.
      (stato.circolo !== null && !stato.circolo.dati.gestisce);
    if (nuovo) {
      await github.controllaRepository();
      stato = await ricevi(lavoro, testa);
    } else await locale.chiudiAllarme();
    if (!stato) throw new ErroreSync('risposta');
    await locale.riconcilia();
    await locale.assicuraProfilo(lavoro.nome, stato.scarti);
    const modifiche = limita(await locale.daInviare());
    if (!modifiche.length) return;
    // Mai inviare dati personali senza aver appena visto che la repository è privata.
    if (!nuovo) await github.controllaRepository();
    try {
      await invia(lavoro, stato, modifiche);
      return;
    } catch (errore) {
      if (!(errore instanceof RamoSuperato)) throw errore;
      // L'invio resta annotato: un tentativo rimasto senza risposta può essere arrivato lo stesso.
      await attendi(Math.random() * 500 * tentativo);
    }
  }
  throw new ErroreSync('occupato');
}

/**
 * Se l'ultimo invio si è interrotto senza una risposta, scopre se era arrivato. Senza, le proprie
 * modifiche tornerebbero da GitHub come se le avesse fatte un altro.
 */
async function recuperaInvio(github: GitHub, locale: Locale, testa: string): Promise<void> {
  const sospeso = await locale.invioInSospeso();
  if (!sospeso) return;
  if (await github.contiene(testa, sospeso.commit)) await locale.segnaInviate(sospeso.voci, null);
  else await locale.dimenticaInvio();
}

async function ricevi(lavoro: Lavoro, testa: string): Promise<StatoSync> {
  const { github, locale, avanzamento } = lavoro;
  const alberoSha = await github.alberoDelCommit(testa);
  const albero = await github.albero(alberoSha);
  const schema = albero.find(({ path }) => path === FILE_SCHEMA);
  // Quasi sempre è il file che scriviamo noi: riconoscerlo evita di scaricarlo ogni volta.
  if (schema && schema.sha !== shaDiGit(CONTENUTO_SCHEMA)) {
    if ((schema.size ?? 0) > PESO_MASSIMO_JSON) throw new ErroreSync('risposta');
    await controllaVersione(github, schema.sha);
  }

  const suo = albero.find(({ path }) => path === FILE_CIRCOLO);
  const noto = (await locale.stato())?.circolo;
  const { file, scarti } = riconosci(albero);
  // Da qui in poi si scrive nell'archivio.
  const esito = await locale.sorveglia(file, testa, await riscritta(github, locale, testa));
  if (esito === 'ferma') throw new ErroreSync('cancellazioni');
  const rimetti = esito === 'rimetti';
  let circolo: StatoSync['circolo'] = null;
  // Una versione precedente dell'app può averlo letto senza capire chi amministra: lo si rilegge.
  if (suo && noto?.sha === suo.sha && noto.dati.gestisce) circolo = noto;
  else if (suo) {
    const byte = (suo.size ?? 0) <= PESO_MASSIMO_JSON ? await github.blob(suo.sha) : null;
    try {
      if (!byte) throw new Error('File troppo grande.');
      circolo = { sha: suo.sha, dati: leggiCircolo(new TextDecoder().decode(byte)) };
    } catch {
      // Riguarda la chiave comune, non i libri: quelli si sincronizzano lo stesso.
      scarti.push({ percorso: FILE_CIRCOLO, motivo: 'Questa versione dell’app non sa leggerlo.' });
    }
  }
  for (const { tipo, percorso, peso } of file.values()) {
    if (tipo === 'copertine' && peso > PESO_MASSIMO_COPERTINA) {
      scarti.push({ percorso, motivo: 'Copertina troppo pesante.' });
    }
  }
  const daScaricare = await locale.daScaricare(file);
  let fatti = 0;
  const totali = daScaricare.length;
  if (totali) avanzamento?.({ fatti, totali });
  const accogli = async (ricevuti: Ricevuto[]) => {
    scarti.push(...(await conserva(locale, ricevuti, rimetti)));
    fatti += ricevuti.length;
    avanzamento?.({ fatti, totali });
  };
  // Ogni gruppo si scrive appena arriva: se ci si ferma a metà, la volta dopo si riprende da lì.
  const unoPerUno =
    totali > SOGLIA_GRUPPI ? await scaricaAGruppi(github, daScaricare, accogli) : daScaricare;
  const tanti = unoPerUno.length > SOGLIA_GRUPPI;
  await inParallelo(unoPerUno, RICHIESTE_INSIEME, async (remoto) => {
    if (tanti) lasciaAgliAltri(github);
    if (remoto.peso <= PESO_MASSIMO_JSON) {
      await accogli([{ remoto, byte: await github.blob(remoto.sha) }]);
    } else {
      scarti.push({ percorso: remoto.percorso, motivo: 'File troppo grande.' });
      avanzamento?.({ fatti: ++fatti, totali });
    }
  });

  scarti.sort((a, b) => (a.percorso < b.percorso ? -1 : 1));
  const stato: StatoSync = {
    ramo: github.ramo,
    commit: testa,
    albero: alberoSha,
    schema: VERSIONE_SCHEMA,
    conSchema: schema !== undefined,
    scarti,
    circolo,
  };
  await locale.concludiRicezione(file, stato, rimetti);
  return stato;
}

/**
 * Se l'ultimo commit visto qui non fa più parte del ramo: qualcuno lo ha ricreato o riportato
 * indietro. Non conta se l'utente ha già detto che va bene così.
 */
async function riscritta(github: GitHub, locale: Locale, testa: string): Promise<boolean> {
  const stato = await locale.stato();
  if (!stato || (await github.contiene(testa, stato.commit))) return false;
  const nota = await locale.allarme();
  return nota?.scelta !== 'toglili' || !(await github.contiene(testa, nota.commit));
}

async function controllaVersione(github: GitHub, sha: string): Promise<void> {
  let versione: number;
  try {
    versione = fileSchema.parse(JSON.parse(inTesto(await github.blob(sha)))).versione;
  } catch (errore) {
    throw errore instanceof ErroreSync ? errore : new ErroreSync('risposta');
  }
  if (versione > VERSIONE_SCHEMA) throw new ErroreSync('versione-futura');
}

/** Scrive insieme i file ricevuti. Quelli non validi si saltano e si elencano: non bloccano gli altri. */
async function conserva(locale: Locale, ricevuti: Ricevuto[], rimetti: boolean): Promise<Scarto[]> {
  const scarti: Scarto[] = [];
  const validi: DaRicevere[] = [];
  for (const { remoto, byte } of ricevuti) {
    const { tipo, percorso, sha } = remoto;
    if (tipo === 'copertine') continue; // si scaricano solo quando servono a schermo
    let testo: string;
    try {
      testo = inTesto(byte);
    } catch {
      scarti.push({ percorso, motivo: 'Il file non è testo valido.' });
      continue;
    }
    try {
      const dati = leggiFile(tipo, percorso, testo);
      if ('creatoDa' in dati && !dati.creatoDa) {
        scarti.push({ percorso, motivo: 'Il libro non dice di chi è.' });
      } else validi.push({ tipo, percorso, sha, dati } as DaRicevere);
    } catch (errore) {
      if (!(errore instanceof ErroreDati)) throw errore;
      scarti.push({ percorso, motivo: errore.message });
    }
  }
  return [...scarti, ...(validi.length ? await locale.riceviInsieme(validi, rimetti) : [])];
}

/** Le copertine oltre il limite aspettano il giro successivo; le cancellazioni non costano nulla. */
function limita(modifiche: Modifica[]): Modifica[] {
  let copertine = 0;
  return modifiche.filter(
    (m) => !(m.contenuto instanceof Uint8Array) || ++copertine <= COPERTINE_PER_INVIO,
  );
}

async function invia(
  { github, locale, autore = null }: Lavoro,
  stato: StatoSync,
  modifiche: Modifica[],
): Promise<void> {
  await inParallelo(modifiche, 2, async ({ contenuto, sha }) => {
    if (!(contenuto instanceof Uint8Array)) return;
    if ((await github.creaBlob(contenuto)) !== sha) throw new ErroreSync('risposta');
  });

  const cambi: Cambio[] = modifiche.map(({ percorso, contenuto, sha }) =>
    typeof contenuto === 'string'
      ? { path: percorso, content: contenuto }
      : { path: percorso, sha },
  );
  if (!stato.conSchema) cambi.push({ path: FILE_SCHEMA, content: CONTENUTO_SCHEMA });
  let albero = stato.albero;
  for (let i = 0; i < cambi.length; i += VOCI_PER_ALBERO) {
    albero = await github.creaAlbero(albero, cambi.slice(i, i + VOCI_PER_ALBERO));
  }

  const voci = modifiche.map(({ tipo, id, sha, dati }) => ({ tipo, id, sha, dati }));
  if (albero === stato.albero) {
    // GitHub ha già esattamente questi file: un commit vuoto non serve.
    await locale.segnaInviate(voci, stato);
    return;
  }
  const testo = messaggio(modifiche.map(({ descrizione }) => descrizione));
  const commit = await github.creaCommit(testo, albero, stato.commit, autore);
  await locale.annotaInvio({ commit, voci });
  await github.spostaRamo(commit);
  await locale.segnaInviate(voci, { ...stato, commit, albero, conSchema: true });
}

function inTesto(byte: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(byte);
}

/** Al primo errore non comincia altro, ma aspetta ciò che è già partito. */
async function inParallelo<V>(
  voci: V[],
  insieme: number,
  lavoro: (voce: V) => Promise<void>,
): Promise<void> {
  let prossima = 0;
  let fallito = false;
  const esiti = await Promise.allSettled(
    Array.from({ length: Math.min(insieme, voci.length) }, async () => {
      while (prossima < voci.length && !fallito) {
        const voce = voci[prossima++] as V;
        try {
          await lavoro(voce);
        } catch (errore) {
          fallito = true;
          throw errore;
        }
      }
    }),
  );
  for (const esito of esiti) if (esito.status === 'rejected') throw esito.reason;
}
