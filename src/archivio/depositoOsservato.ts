import type { Deposito, NomeTabella, Tabella, Tabelle } from './deposito';
import { TABELLE } from './deposito';

type Canale = Pick<BroadcastChannel, 'postMessage' | 'addEventListener'>;

type Ascoltatore = (cambiate: ReadonlySet<NomeTabella>) => void;

/** Riga di `meta` con i colori ricavati dalle copertine: si possono sempre ricalcolare. */
export const COLORI = 'colori-copertine';

/**
 * Avvisa quando i dati cambiano, e in quali tabelle, anche se a cambiarli è stata un'altra scheda
 * aperta. Le bozze e i colori delle copertine non contano: si riscrivono spesso, e ogni avviso fa
 * rileggere l'intera libreria.
 */
export class DepositoOsservato implements Deposito {
  readonly #interno: Deposito;
  readonly #canale: Canale | null;
  readonly #ascoltatori = new Set<Ascoltatore>();

  constructor(interno: Deposito, canale: Canale | null = null) {
    this.#interno = interno;
    this.#canale = canale;
    canale?.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
      // Una scheda con una versione precedente dell'app non dice quali tabelle ha cambiato.
      const nomi = Array.isArray(data) ? TABELLE.filter((nome) => data.includes(nome)) : TABELLE;
      this.#avvisa(new Set(nomi));
    });
  }

  /** Restituisce la funzione per smettere. */
  readonly osserva = (ascoltatore: Ascoltatore): (() => void) => {
    this.#ascoltatori.add(ascoltatore);
    return () => this.#ascoltatori.delete(ascoltatore);
  };

  async transazione<T>(
    modo: 'lettura' | 'scrittura',
    lavoro: (tabelle: Tabelle) => Promise<T>,
  ): Promise<T> {
    if (modo === 'lettura') return this.#interno.transazione(modo, lavoro);
    const cambiate = new Set<NomeTabella>();
    const esito = await this.#interno.transazione(modo, async (tabelle) => {
      const spiate = Object.fromEntries(
        TABELLE.map((nome) => [
          nome,
          nome === 'bozze'
            ? tabelle[nome]
            : spia(tabelle[nome], (id) => {
                if (nome !== 'meta' || id !== COLORI) cambiate.add(nome);
              }),
        ]),
      );
      return lavoro(spiate as unknown as Tabelle);
    });
    if (cambiate.size) {
      this.#avvisa(cambiate);
      this.#canale?.postMessage([...cambiate]);
    }
    return esito;
  }

  #avvisa(cambiate: ReadonlySet<NomeTabella>): void {
    for (const ascoltatore of this.#ascoltatori) ascoltatore(cambiate);
  }
}

function spia(tabella: unknown, segna: (id: string) => void): Tabella<{ id: string }> {
  const vera = tabella as Tabella<{ id: string }>;
  return {
    leggi: (id) => vera.leggi(id),
    tutte: () => vera.tutte(),
    scrivi: (riga) => {
      segna(riga.id);
      return vera.scrivi(riga);
    },
    elimina: (id) => {
      segna(id);
      return vera.elimina(id);
    },
  };
}
