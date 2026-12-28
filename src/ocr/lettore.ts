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

/**
 * Legge le foto una alla volta, nell'ordine in cui arrivano: iOS chiude le pagine che usano troppa
 * memoria. Il motore si prepara alla prima foto e resta pronto per le successive.
 */
export class Lettore {
  readonly #crea: () => Promise<MotoreOcr>;
  #motore: Promise<MotoreOcr> | null = null;
  #coda: Promise<unknown> = Promise.resolve();

  constructor(crea: () => Promise<MotoreOcr>) {
    this.#crea = crea;
  }

  /** Si rifiuta con un `AbortError` se la lettura viene annullata. */
  leggi(
    foto: Blob,
    { verso, segnale, avanza }: ComeLeggere & { avanza?: (fase: Fase) => void } = {},
  ): Promise<EsitoLettura> {
    const esito = this.#coda.then(async () => {
      segnale?.throwIfAborted();
      avanza?.('motore');
      const partenza = performance.now();
      const daCreare = !this.#motore;
      this.#motore ??= this.#crea();
      let motore: MotoreOcr;
      try {
        motore = await this.#motore;
      } catch {
        this.#motore = null; // così la prossima foto riprova
        throw new Error(
          'Il motore di lettura non si è avviato. La prima volta serve la rete per scaricarlo.',
        );
      }
      const avvio = daCreare ? performance.now() - partenza : null;
      segnale?.throwIfAborted();
      avanza?.('lettura');
      const immagine = await apriFoto(foto);
      try {
        const inizio = performance.now();
        const lettura = await leggiFoto(motore, immagine, PREPARAZIONE, { verso, segnale });
        return { ...lettura, ms: performance.now() - inizio, avvio };
      } catch (errore) {
        // Dopo un guasto il worker può essere inservibile: si riparte da uno nuovo.
        if (!segnale?.aborted) this.chiudi();
        throw errore;
      } finally {
        immagine.src = '';
      }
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
    this.#motore?.then((motore) => motore.chiudi()).catch(() => {});
    this.#motore = null;
  }
}

/** Il lettore dell'app, con il modello scelto in `config.ts`. */
export const nuovoLettore = () => new Lettore(async () => (await import('./paddle')).creaPaddle());
