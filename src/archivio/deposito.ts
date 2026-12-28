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
}

/** Byte e non Blob: Safari ha una lunga storia di Blob illeggibili dentro IndexedDB. */
export type VoceCopertina = Voce<Uint8Array<ArrayBuffer>, { sha: string }>;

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
