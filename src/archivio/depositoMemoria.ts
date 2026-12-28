import type { Deposito, NomeTabella, Tabella, Tabelle } from './deposito';
import { TABELLE } from './deposito';

type Mappe = Record<NomeTabella, Map<string, unknown>>;

/** Per i test. Come IndexedDB copia i dati in entrata e in uscita, e una transazione fallita non lascia traccia. */
export class DepositoMemoria implements Deposito {
  #mappe = Object.fromEntries(TABELLE.map((nome) => [nome, new Map()])) as Mappe;
  #coda: Promise<unknown> = Promise.resolve();

  transazione<T>(
    modo: 'lettura' | 'scrittura',
    lavoro: (tabelle: Tabelle) => Promise<T>,
  ): Promise<T> {
    const esito = this.#coda.then(async () => {
      const copia = Object.fromEntries(
        TABELLE.map((nome) => [nome, new Map(this.#mappe[nome])]),
      ) as Mappe;
      const tabelle = Object.fromEntries(
        TABELLE.map((nome) => [nome, tabella(copia[nome], modo === 'scrittura')]),
      ) as unknown as Tabelle;
      const risultato = await lavoro(tabelle);
      this.#mappe = copia;
      return risultato;
    });
    this.#coda = esito.catch(() => {});
    return esito;
  }
}

function tabella(mappa: Map<string, unknown>, scrivibile: boolean): Tabella<{ id: string }> {
  const controlla = () => {
    if (!scrivibile) throw new Error('Transazione di sola lettura.');
  };
  return {
    leggi: async (id) => structuredClone(mappa.get(id)) as { id: string } | undefined,
    tutte: async () =>
      [...mappa.keys()].sort().map((id) => structuredClone(mappa.get(id)) as { id: string }),
    scrivi: async (riga) => {
      controlla();
      mappa.set(riga.id, structuredClone(riga));
    },
    elimina: async (id) => {
      controlla();
      mappa.delete(id);
    },
  };
}
