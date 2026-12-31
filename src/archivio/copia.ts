import { strFromU8, strToU8, unzipSync, type Zippable, zipSync } from 'fflate';
import { assicuraModificabile, scriviJson } from '../dominio/formato';
import { copertinaRicevuta } from '../dominio/jpeg';
import {
  analizzaPercorso,
  FILE_SCHEMA,
  leggiFile,
  percorsoCopertina,
  percorsoDi,
} from '../dominio/percorsi';
import {
  type Citazione,
  type Dati,
  type Lettura,
  type Libro,
  TIPI,
  type Tipo,
  type Utente,
  VERSIONE_SCHEMA,
} from '../dominio/schemi';
import { eMio } from '../dominio/stesso';
import { z } from '../dominio/zod';
import type { Archivio, EsitoAggiunta, Oggetto } from './archivio';

const PESO_MASSIMO_FILE = 5_000_000;
/**
 * Un file costruito apposta può pesare poco e, aperto, riempire la memoria. In una copia vera quasi
 * tutto il peso sono le copertine, che non si comprimono: aperta è grande quanto chiusa, più i testi.
 */
const TESTI_MASSIMI = 50_000_000;
const pesoAmmesso = (zip: number) => TESTI_MASSIMI + 2 * zip;
const CARTELLE = /^(libri|letture|citazioni|utenti|copertine)\//;

const fileSchema = z.looseObject({ versione: z.number().int().min(1) });

export interface Esportazione {
  zip: Blob;
  /** Percorsi rimasti fuori: file che questa versione non sa leggere, copertine mai scaricate. */
  esclusi: string[];
}

export interface EsitoImportazione extends Omit<EsitoAggiunta, 'rifiutati'> {
  scartati: { percorso: string; motivo: string }[];
}

/**
 * La mia libreria in uno .zip con la stessa struttura della repository. I libri degli altri, le
 * bozze e il token restano fuori.
 */
export async function esporta(archivio: Archivio): Promise<Esportazione> {
  const file: Zippable = {
    [FILE_SCHEMA]: strToU8(`${JSON.stringify({ versione: VERSIONE_SCHEMA }, null, 2)}\n`),
  };
  const esclusi: string[] = [];
  const io = await archivio.chiUsa();
  const miei = new Set<string>();
  for (const tipo of TIPI) {
    const { dati, illeggibili } = await archivio.elenca(tipo);
    for (const oggetto of dati) {
      if (!eDi(tipo, oggetto, io)) continue;
      file[percorsoDi(tipo, oggetto)] = strToU8(scriviJson(tipo, oggetto));
      if (tipo === 'libri') miei.add((oggetto as Libro).id);
    }
    esclusi.push(...illeggibili.map((id) => `${tipo}/${id}`));
  }
  for (const voce of await archivio.vociCopertine()) {
    // I JPEG sono già compressi: riprovarci costa tempo e non toglie nulla.
    if (voce.cancellato || !miei.has(voce.id)) continue;
    if (voce.dati) file[percorsoCopertina(voce.id)] = [voce.dati, { level: 0 }];
    else esclusi.push(percorsoCopertina(voce.id));
  }
  const zip = zipSync(file) as Uint8Array<ArrayBuffer>;
  return { zip: new Blob([zip], { type: 'application/zip' }), esclusi };
}

function eDi<T extends Tipo>(tipo: T, dati: Dati[T], io: string | null): boolean {
  if (tipo === 'libri') return eMio(dati as Libro, io);
  if (tipo === 'utenti') return (dati as Utente).login === io;
  return (dati as Lettura | Citazione).utente === io;
}

/**
 * Aggiunge il contenuto di uno .zip esportato dall'app o scaricato da GitHub, che mette tutto
 * dentro una cartella in più. Non sovrascrive nulla: per un ripristino completo si parte da un
 * archivio vuoto. Un file non valido non blocca gli altri, e quelli di altre persone si saltano.
 */
export async function importa(archivio: Archivio, zip: Blob): Promise<EsitoImportazione> {
  const scartati: EsitoImportazione['scartati'] = [];
  const file = estrai(new Uint8Array(await zip.arrayBuffer()), scartati);
  controllaVersione(file.get(FILE_SCHEMA));

  const oggetti: Oggetto[] = [];
  const copertine = new Map<string, Uint8Array>();
  for (const [percorso, byte] of file) {
    if (percorso === FILE_SCHEMA) continue;
    try {
      const riferimento = analizzaPercorso(percorso);
      if (!riferimento) throw new Error('Nome del file non previsto.');
      if (riferimento.tipo === 'copertine') {
        copertine.set(riferimento.id, copertinaRicevuta(byte));
      } else {
        const { tipo } = riferimento;
        const testo = new TextDecoder('utf-8', { fatal: true }).decode(byte);
        const dati = leggiFile(tipo, percorso, testo);
        assicuraModificabile(dati);
        oggetti.push({ tipo, dati } as Oggetto);
      }
    } catch (errore) {
      scartati.push({ percorso, motivo: errore instanceof Error ? errore.message : 'Errore.' });
    }
  }
  const { rifiutati, ...esito } = await archivio.aggiungiMancanti(oggetti, copertine);
  return { ...esito, scartati: [...scartati, ...rifiutati] };
}

function estrai(
  byte: Uint8Array,
  scartati: EsitoImportazione['scartati'],
): Map<string, Uint8Array> {
  let radice: string | undefined;
  const file = new Map<string, Uint8Array>();
  let peso = 0;
  let troppo = false;
  try {
    // Primo passaggio sui soli nomi, per trovare la cartella che contiene schema.json.
    unzipSync(byte, {
      filter: ({ name }) => {
        const trovato = /^([^/]+\/)?schema\.json$/.exec(name);
        if (trovato) radice ??= trovato[1] ?? '';
        return false;
      },
    });
    if (radice === undefined) throw new Error();
    const inizio = radice;
    const contenuto = unzipSync(byte, {
      filter: ({ name, originalSize }) => {
        if (!name.startsWith(inizio) || name.endsWith('/')) return false;
        const percorso = name.slice(inizio.length);
        if (percorso !== FILE_SCHEMA && !CARTELLE.test(percorso)) return false;
        if (originalSize <= PESO_MASSIMO_FILE) {
          peso += originalSize;
          if (peso <= pesoAmmesso(byte.length)) return true;
          troppo = true;
          throw new Error();
        }
        scartati.push({ percorso, motivo: 'File troppo grande.' });
        return false;
      },
    });
    for (const [nome, dati] of Object.entries(contenuto)) file.set(nome.slice(inizio.length), dati);
  } catch {
    if (troppo) {
      throw new Error(
        'Aperto, questo file riempirebbe la memoria: non è una copia fatta dall’app.',
      );
    }
    throw new Error('Questo file non è una copia di GoodLibrary.');
  }
  return file;
}

function controllaVersione(byte: Uint8Array | undefined): void {
  let versione: number;
  try {
    versione = fileSchema.parse(JSON.parse(strFromU8(byte ?? new Uint8Array()))).versione;
  } catch {
    throw new Error('Il file schema.json della copia è danneggiato.');
  }
  if (versione > VERSIONE_SCHEMA) {
    throw new Error('Questa copia viene da una versione più recente: prima aggiorna l’app.');
  }
}
