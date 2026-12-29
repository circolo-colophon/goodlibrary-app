import { useEffect, useState, useSyncExternalStore } from 'react';
import { coloriDaFoto, inchiostroSu, troppoChiaro } from '../../dominio/colori';
import type { Libro } from '../../dominio/schemi';
import { z } from '../../dominio/zod';

const esa = z.string().regex(/^#[0-9a-f]{6}$/);
const voce = z.object({
  /** `modificatoIl` del libro: cambiare la copertina cambia anche quello. */
  firma: z.string(),
  fondo: esa,
  fascia: esa,
  /** Copertina chiara dove sta il segnalibro, che allora diventa scuro. */
  chiara: z.boolean(),
});
export const SCHEMA_COLORI = z.record(z.string(), voce);
export type Colori = z.infer<typeof voce>;

interface Strumenti {
  leggi(): Promise<Record<string, Colori> | null>;
  scrivi(colori: Record<string, Colori>): Promise<void>;
}

const LARGHEZZA = 64;
const ALTEZZA = 96;
const PAUSA = 1_000;

const firmaDi = (libro: Libro) => libro.modificatoIl ?? '';

/** I colori presi dalle copertine: si calcolano una volta e poi si conservano. */
export class RegistroColori {
  readonly #strumenti: Strumenti;
  readonly #ascoltatori = new Set<() => void>();
  #colori: Record<string, Colori> = {};
  #caricamento: Promise<void> | null = null;
  #coda: Promise<void> = Promise.resolve();
  #sveglia: ReturnType<typeof setTimeout> | undefined;

  constructor(strumenti: Strumenti) {
    this.#strumenti = strumenti;
  }

  /** Da attendere prima di disegnare i libri: così i dorsi nascono già del loro colore. */
  carica(): Promise<void> {
    this.#caricamento ??= this.#strumenti.leggi().then(
      (letti) => {
        this.#colori = { ...letti, ...this.#colori };
      },
      () => {},
    );
    return this.#caricamento;
  }

  readonly osserva = (ascoltatore: () => void): (() => void) => {
    this.#ascoltatori.add(ascoltatore);
    return () => this.#ascoltatori.delete(ascoltatore);
  };

  /** Quelli di una copertina precedente valgono finché non ci sono i nuovi. */
  di(libro: Libro): Colori | null {
    return (libro.copertina && this.#colori[libro.id]) || null;
  }

  daImparare(libro: Libro): boolean {
    return libro.copertina && this.#colori[libro.id]?.firma !== firmaDi(libro);
  }

  /** Uno per volta, lasciando respirare la pagina tra l'uno e l'altro. */
  impara(libro: Libro, copertina: Blob): void {
    this.#coda = this.#coda.then(async () => {
      if (!this.daImparare(libro)) return;
      await new Promise((avanti) => setTimeout(avanti));
      const nuovi = await ricava(copertina).catch(() => null);
      if (!nuovi) return;
      this.#colori = { ...this.#colori, [libro.id]: { firma: firmaDi(libro), ...nuovi } };
      for (const ascoltatore of this.#ascoltatori) ascoltatore();
      this.#sveglia ??= setTimeout(() => {
        this.#sveglia = undefined;
        this.#strumenti.scrivi(this.#colori).catch(() => {});
      }, PAUSA);
    });
  }
}

async function ricava(copertina: Blob): Promise<Omit<Colori, 'firma'> | null> {
  const immagine = await createImageBitmap(copertina);
  const tela = document.createElement('canvas');
  tela.width = LARGHEZZA;
  tela.height = ALTEZZA;
  const disegno = tela.getContext('2d', { willReadFrequently: true });
  disegno?.drawImage(immagine, 0, 0, LARGHEZZA, ALTEZZA);
  immagine.close();
  if (!disegno) return null;
  const [fondo, secondo] = coloriDaFoto(disegno.getImageData(0, 0, LARGHEZZA, ALTEZZA).data);
  // Il segnalibro copre circa questa zona, in alto a destra.
  const chiara = troppoChiaro(disegno.getImageData(48, 0, 12, 20).data);
  tela.width = 0; // iOS libera la memoria del canvas solo così
  return fondo ? { fondo, fascia: secondo ?? inchiostroSu(fondo), chiara } : null;
}

/** Da dove la libreria prende le immagini: l'archivio vero, o i libri inventati di prova. */
export interface Fonte {
  copertina(libroId: string): Promise<Blob | null>;
  colori: RegistroColori;
}

/** `null` se il libro non ha un'immagine, o finché i suoi colori non sono pronti. */
export function useColori(libro: Libro, { colori }: Fonte): Colori | null {
  return useSyncExternalStore(colori.osserva, () => colori.di(libro));
}

/**
 * L'immagine di un libro: `undefined` mentre si carica, `null` se non c'è. Con `attesa` si
 * risparmiano le letture dei libri che scorrono via.
 */
export function useCopertina(
  libro: Libro,
  fonte: Fonte,
  { attiva = true, attesa = 0 } = {},
): Blob | null | undefined {
  const serve = attiva && libro.copertina;
  const [immagine, setImmagine] = useState<Blob | null>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: si rilegge quando cambia il libro.
  useEffect(() => {
    if (!serve) return;
    let presente = true;
    const orologio = setTimeout(async () => {
      const letta = await fonte.copertina(libro.id).catch(() => null);
      if (letta && fonte.colori.daImparare(libro)) fonte.colori.impara(libro, letta);
      if (presente) setImmagine(letta);
    }, attesa);
    return () => {
      presente = false;
      clearTimeout(orologio);
    };
  }, [serve, fonte, libro.id, libro.modificatoIl, attesa]);
  return serve ? immagine : null;
}
