import { Dexie, type Table } from 'dexie';
import type { Deposito, Tabella, Tabelle } from './deposito';
import { TABELLE } from './deposito';

export class DepositoDexie implements Deposito {
  readonly #db: Dexie;

  constructor(nome = 'goodlibrary') {
    this.#db = new Dexie(nome);
    this.#db.version(1).stores(Object.fromEntries(TABELLE.map((tabella) => [tabella, 'id'])));
  }

  transazione<T>(
    modo: 'lettura' | 'scrittura',
    lavoro: (tabelle: Tabelle) => Promise<T>,
  ): Promise<T> {
    const tabelle = Object.fromEntries(
      TABELLE.map((nome) => [nome, tabella(this.#db.table(nome))]),
    ) as unknown as Tabelle;
    // `async` è indispensabile: Dexie tiene aperta la transazione tra un await e l'altro solo se
    // riconosce una funzione dichiarata così. Senza, fallisce con PrematureCommitError.
    return this.#db.transaction(modo === 'lettura' ? 'r' : 'rw', [...TABELLE], async () =>
      lavoro(tabelle),
    );
  }
}

function tabella(tabella: Table<{ id: string }, string>): Tabella<{ id: string }> {
  return {
    leggi: (id) => tabella.get(id),
    tutte: () => tabella.toArray(),
    scrivi: async (riga) => {
      await tabella.put(riga);
    },
    elimina: (id) => tabella.delete(id),
  };
}
