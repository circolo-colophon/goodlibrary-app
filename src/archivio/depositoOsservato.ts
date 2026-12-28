import type { Deposito, Tabella, Tabelle } from './deposito';
import { TABELLE } from './deposito';

type Canale = Pick<BroadcastChannel, 'postMessage' | 'addEventListener'>;

/**
 * Avvisa quando i dati cambiano, anche se a cambiarli è stata un'altra scheda aperta. Le bozze non
 * contano: si riscrivono a ogni lettera, e ogni avviso fa rileggere l'intera libreria.
 */
export class DepositoOsservato implements Deposito {
  readonly #interno: Deposito;
  readonly #canale: Canale | null;
  readonly #ascoltatori = new Set<() => void>();

  constructor(interno: Deposito, canale: Canale | null = null) {
    this.#interno = interno;
    this.#canale = canale;
    canale?.addEventListener('message', () => this.#avvisa());
  }

  /** Restituisce la funzione per smettere. */
  readonly osserva = (ascoltatore: () => void): (() => void) => {
    this.#ascoltatori.add(ascoltatore);
    return () => this.#ascoltatori.delete(ascoltatore);
  };

  async transazione<T>(
    modo: 'lettura' | 'scrittura',
    lavoro: (tabelle: Tabelle) => Promise<T>,
  ): Promise<T> {
    if (modo === 'lettura') return this.#interno.transazione(modo, lavoro);
    let cambiato = false;
    const segna = () => {
      cambiato = true;
    };
    const esito = await this.#interno.transazione(modo, async (tabelle) => {
      const spiate = Object.fromEntries(
        TABELLE.map((nome) => [
          nome,
          nome === 'bozze' ? tabelle[nome] : spia(tabelle[nome], segna),
        ]),
      );
      return lavoro(spiate as unknown as Tabelle);
    });
    if (cambiato) {
      this.#avvisa();
      this.#canale?.postMessage('cambiato');
    }
    return esito;
  }

  #avvisa(): void {
    for (const ascoltatore of this.#ascoltatori) ascoltatore();
  }
}

function spia(tabella: unknown, segna: () => void): Tabella<{ id: string }> {
  const vera = tabella as Tabella<{ id: string }>;
  return {
    leggi: (id) => vera.leggi(id),
    tutte: () => vera.tutte(),
    scrivi: (riga) => {
      segna();
      return vera.scrivi(riga);
    },
    elimina: (id) => {
      segna();
      return vera.elimina(id);
    },
  };
}
