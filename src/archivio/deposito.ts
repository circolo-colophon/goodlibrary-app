import type { Dati, Tipo } from '../dominio/schemi';

/**
 * Un oggetto da tenere allineato con GitHub.
 *
 * `base` è l'ultima versione vista nella repository, con il suo SHA: il piano 4 la usa per
 * fondere le modifiche. `null` se l'oggetto non è mai stato sincronizzato.
 */
export interface Voce<D, B = { sha: string; dati: D }> {
  id: string;
  dati: D;
  base: B | null;
  modificato: boolean;
  /** Resta segnata finché la cancellazione non è arrivata su GitHub. */
  cancellato: boolean;
  /**
   * Versione su GitHub che non si può fondere da sola, in attesa della scelta dell'utente; `null`
   * dentro `remoto` significa cancellata. `base` resta quella di prima, e finché c'è un conflitto
   * la voce non si invia.
   */
  conflitto?: { remoto: B | null } | undefined;
}

/**
 * Byte e non Blob: Safari ha una lunga storia di Blob illeggibili dentro IndexedDB. `null` se
 * l'immagine è su GitHub e non è ancora servita a schermo.
 */
export type VoceCopertina = Voce<Uint8Array<ArrayBuffer> | null, BaseCopertina>;

export interface BaseCopertina {
  sha: string;
  /** Con questo nome non è nel ramo, ma git la conosce già: per metterla basta lo SHA. */
  tolta?: boolean | undefined;
}

export interface Bozza {
  id: string;
  contenuto: unknown;
  modificatoIl: string;
}

export interface Meta {
  id: string;
  valore: unknown;
}

export type Righe = { [T in Tipo]: Voce<Dati[T]> } & {
  copertine: VoceCopertina;
  bozze: Bozza;
  meta: Meta;
};
export type NomeTabella = keyof Righe;
export const TABELLE = [
  'libri',
  'letture',
  'utenti',
  'copertine',
  'bozze',
  'meta',
  'citazioni',
] as const satisfies NomeTabella[];

export interface Tabella<R> {
  leggi(id: string): Promise<R | undefined>;
  /** In ordine di id. */
  tutte(): Promise<R[]>;
  scrivi(riga: R): Promise<void>;
  elimina(id: string): Promise<void>;
}
export type Tabelle = { [N in NomeTabella]: Tabella<Righe[N]> };

/** Dove stanno le righe. Non conosce le regole dell'app: quelle sono in `archivio.ts`. */
export interface Deposito {
  /**
   * Esegue `lavoro` per intero o per niente. Dentro si possono attendere solo le tabelle:
   * IndexedDB chiude la transazione se si aspetta altro.
   */
  transazione<T>(
    modo: 'lettura' | 'scrittura',
    lavoro: (tabelle: Tabelle) => Promise<T>,
  ): Promise<T>;
}

/** La tabella di un tipo, con i suoi dati: TypeScript da solo non segue il legame tra i due. */
export function tabellaDi<T extends Tipo>(tabelle: Tabelle, tipo: T): Tabella<Voce<Dati[T]>> {
  return tabelle[tipo] as unknown as Tabella<Voce<Dati[T]>>;
}
