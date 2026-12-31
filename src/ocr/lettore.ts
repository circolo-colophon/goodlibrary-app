import { type ComeLeggere, type Lettura, leggiFoto, PREPARAZIONE } from './leggi';
import type { MotoreOcr } from './motore';
import { apriFoto } from './prepara';

export interface EsitoLettura extends Lettura {
  /** Millisecondi per leggere la foto, senza contare la preparazione del motore. */
  ms: number;
  /** Millisecondi per preparare il motore, se è successo per questa foto; altrimenti `null`. */
  avvio: number | null;
}

/** `motore`: si sta preparando, e la prima volta scaricando. */
export type Fase = 'motore' | 'lettura';

export interface ComeLeggereInCoda extends ComeLeggere {
  avanza?: (fase: Fase) => void;
  /**
   * Annullando, il motore si spegne anche a metà di una pagina. Senza, finisce da solo quella che sta
   * leggendo, e resta pronto per la prossima.
   */
  interrompi?: boolean;
}

/**
 * Legge le foto una alla volta, nell'ordine in cui arrivano: iOS chiude le pagine che usano troppa
 * memoria. Il motore si prepara alla prima foto e resta pronto per le successive.
 */
export class Lettore {
  readonly #crea: (spento: AbortSignal) => Promise<MotoreOcr>;
  #motore: Promise<MotoreOcr> | null = null;
  /** Spegne il motore di adesso, anche se si sta ancora preparando. */
  #spegni = new AbortController();
  #coda: Promise<unknown> = Promise.resolve();

  constructor(crea: (spento: AbortSignal) => Promise<MotoreOcr>) {
    this.#crea = crea;
  }

  /** Si rifiuta con un `AbortError` se la lettura viene annullata. */
  leggi(
    foto: Blob,
    { avanza, interrompi = false, ...come }: ComeLeggereInCoda = {},
  ): Promise<EsitoLettura> {
    const { segnale } = come;
    let legge = false;
    const lavoro = async () => {
      segnale?.throwIfAborted();
      avanza?.('motore');
      const partenza = performance.now();
      const daCreare = !this.#motore;
      if (daCreare) this.#spegni = new AbortController();
      this.#motore ??= this.#crea(this.#spegni.signal);
      const mio = this.#motore;
      let motore: MotoreOcr;
      try {
        motore = await mio;
      } catch {
        if (this.#motore === mio) this.#motore = null; // così la prossima foto riprova
        throw new Error(
          'Il motore di lettura non si è avviato. La prima volta serve la rete per scaricarlo.',
        );
      }
      const avvio = daCreare ? performance.now() - partenza : null;
      segnale?.throwIfAborted();
      avanza?.('lettura');
      legge = true;
      const immagine = await apriFoto(foto);
      try {
        const inizio = performance.now();
        const lettura = await leggiFoto(motore, immagine, PREPARAZIONE, come);
        return { ...lettura, ms: performance.now() - inizio, avvio };
      } catch (errore) {
        // Dopo un guasto il worker può essere inservibile: si riparte da uno nuovo.
        if (!segnale?.aborted) this.chiudi();
        throw errore;
      } finally {
        immagine.src = '';
        legge = false;
      }
    };
    const esito = this.#coda.then(() => {
      if (!interrompi || !segnale) return lavoro();
      // Chi aspetta riparte subito, senza attendere che il motore se ne accorga.
      const annullata = new Promise<never>((_, rifiuta) => {
        const ferma = () => {
          if (legge) this.chiudi();
          rifiuta(segnale.reason);
        };
        if (segnale.aborted) ferma();
        else segnale.addEventListener('abort', ferma, { once: true });
      });
      return Promise.race([lavoro(), annullata]);
    });
    this.#coda = esito.catch(() => {});
    return esito;
  }

  /** Chiude il motore quando ha finito le letture in coda. */
  riposa(): void {
    const ultima = this.#coda;
    void ultima.then(() => {
      if (this.#coda === ultima) this.chiudi();
    });
  }

  /** Ferma il worker e libera la memoria. Una lettura successiva ne prepara uno nuovo. */
  chiudi(): void {
    this.#spegni.abort();
    this.#motore?.then((motore) => motore.chiudi()).catch(() => {});
    this.#motore = null;
  }
}

/** Il lettore dell'app, con il modello scelto in `config.ts`. */
export const nuovoLettore = () =>
  new Lettore(async (spento) => (await import('./paddle')).creaPaddle({ spento }));
