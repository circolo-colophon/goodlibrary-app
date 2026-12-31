import { CAMPI, type Dati, SCHEMI, type Tipo, VERSIONE_SCHEMA } from './schemi';
import { z } from './zod';

type Oggetto = Record<string, unknown>;
export type Migrazioni = Record<number, (dati: Oggetto) => Oggetto>;

/** `MIGRAZIONI.libri[1]` porterà un libro dalla versione 1 alla 2. Per ora non ce ne sono. */
const MIGRAZIONI: Record<Tipo, Migrazioni> = {
  libri: {},
  letture: {},
  citazioni: {},
  utenti: {},
};

export type MotivoErrore = 'non-valido' | 'versione-futura';

export class ErroreDati extends Error {
  override name = 'ErroreDati';
  constructor(
    readonly motivo: MotivoErrore,
    messaggio: string,
  ) {
    super(messaggio);
  }
}

/** Applica un passo alla volta. Un oggetto più recente di `finoA` resta com'è. */
export function migra(dati: Oggetto, passi: Migrazioni, finoA: number): Oggetto {
  let attuale = dati;
  for (let versione = Number(dati.schema); versione < finoA; versione++) {
    const passo = passi[versione];
    if (!passo)
      throw new ErroreDati('non-valido', `Manca la migrazione dalla versione ${versione}`);
    attuale = { ...passo(attuale), schema: versione + 1 };
  }
  return attuale;
}

/** Scritto da una versione più recente dell'app: si può mostrare, non modificare. */
export function solaLettura(dati: { schema: number }): boolean {
  return dati.schema > VERSIONE_SCHEMA;
}

export function assicuraModificabile(dati: { schema: number }): void {
  if (solaLettura(dati)) {
    throw new ErroreDati('versione-futura', 'Per modificare questi dati aggiorna l’app.');
  }
}

const conVersione = z.looseObject({ schema: z.number().int().min(1) });

/** Unico ingresso per i dati che arrivano da rete, file o IndexedDB. */
export function leggi<T extends Tipo>(tipo: T, grezzo: unknown): Dati[T] {
  const busta = conVersione.safeParse(grezzo);
  if (!busta.success) throw new ErroreDati('non-valido', 'Manca la versione dello schema.');
  const esito = SCHEMI[tipo].safeParse(migra(busta.data, MIGRAZIONI[tipo], VERSIONE_SCHEMA));
  if (esito.success) return esito.data;
  if (solaLettura(busta.data)) {
    throw new ErroreDati('versione-futura', 'Per leggere questi dati aggiorna l’app.');
  }
  throw new ErroreDati('non-valido', z.prettifyError(esito.error));
}

export function leggiJson<T extends Tipo>(tipo: T, testo: string): Dati[T] {
  let grezzo: unknown;
  try {
    grezzo = JSON.parse(testo);
  } catch {
    throw new ErroreDati('non-valido', 'Il file non è JSON valido.');
  }
  return leggi(tipo, grezzo);
}

function ordinaChiavi(valore: unknown, prima: string[] = []): unknown {
  if (Array.isArray(valore)) return valore.map((voce) => ordinaChiavi(voce));
  if (typeof valore !== 'object' || valore === null) return valore;
  const oggetto = valore as Oggetto;
  const altre = Object.keys(oggetto)
    .filter((chiave) => !prima.includes(chiave))
    .sort();
  return Object.fromEntries(
    [...prima.filter((chiave) => chiave in oggetto), ...altre].map((chiave) => [
      chiave,
      ordinaChiavi(oggetto[chiave]),
    ]),
  );
}

/** Confronta due valori JSON senza badare all'ordine delle chiavi. */
export function stessoValore(a: unknown, b: unknown): boolean {
  return JSON.stringify(ordinaChiavi(a)) === JSON.stringify(ordinaChiavi(b));
}

/** Li scrive l'app a ogni modifica: non si chiedono mai. */
export const AUTOMATICI = [
  'schema',
  'creatoDa',
  'creatoIl',
  'modificatoDa',
  'modificatoIl',
  'recensitoIl',
];

/** Campi con valori diversi, senza contare quelli che scrive l'app. */
export function campiDiversi(l: object, r: object): string[] {
  const [a, b] = [l as Oggetto, r as Oggetto];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (campo) => !AUTOMATICI.includes(campo) && !stessoValore(a[campo], b[campo]),
  );
}

/** Lo stesso dato produce sempre gli stessi byte: prima i campi noti, poi gli altri in ordine alfabetico. */
export function scriviJson<T extends Tipo>(tipo: T, dati: Dati[T]): string {
  return `${JSON.stringify(ordinaChiavi(dati, CAMPI[tipo]), null, 2)}\n`;
}
