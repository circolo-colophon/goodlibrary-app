import type { Visibili } from '../../archivio/visibili';
import { giaDritta } from '../../dominio/crea';
import { improntaDaTesto, improntaInTesto } from '../../dominio/impronta';
import type { Libro } from '../../dominio/schemi';
import { eMio } from '../../dominio/stesso';
import { z } from '../../dominio/zod';

const voce = z.object({
  /** `modificatoIl` del libro: cambiare la copertina cambia anche quello. */
  firma: z.string(),
  impronta: z.string(),
});
export const SCHEMA_IMPRONTE = z.record(z.string(), voce);
type Impronte = z.infer<typeof SCHEMA_IMPRONTE>;

interface Strumenti {
  leggi(): Promise<Impronte | null>;
  scrivi(impronte: Impronte): Promise<void>;
  /** Una mia copertina, scaricandola se qui non c'è. */
  mia(libroId: string): Promise<Blob | null>;
  /** Quella di un amico, solo se è già su questo dispositivo. */
  diAmico: Visibili['immagine'];
  calcola(copertina: Blob, dritta: boolean): Promise<Int8Array>;
  /** Quando la pagina è ferma: su un telefono lento un calcolo la blocca per un quinto di secondo. */
  quiete?(): Promise<void>;
}

const PAUSA_SCRITTURA = 1_000;
/** Tra una copertina e l'altra: chi scorre la libreria non se ne deve accorgere. */
const RESPIRO = 40;
/** Un'immagine che non c'è si richiede solo dopo un po'. */
const RIPROVA_DOPO = 5 * 60_000;

const firmaDi = (libro: Libro) => libro.modificatoIl ?? '';

/**
 * Le impronte delle copertine, per riconoscere un libro dalla foto. Si calcolano in sottofondo una
 * volta e restano solo su questo dispositivo, come i colori dei dorsi.
 */
export class RegistroImpronte {
  readonly #strumenti: Strumenti;
  readonly #ascoltatori = new Set<() => void>();
  #impronte: Impronte = {};
  #versione = 0;
  readonly #pronte = new Map<string, { testo: string; impronta: Int8Array | null }>();
  readonly #mancate = new Map<string, number>();
  #caricamento: Promise<void> | null = null;
  #sveglia: ReturnType<typeof setTimeout> | undefined;
  /** Cresce a ogni `aggiorna`: il giro precedente si ferma. */
  #giro = 0;

  constructor(strumenti: Strumenti) {
    this.#strumenti = strumenti;
  }

  readonly osserva = (ascoltatore: () => void): (() => void) => {
    this.#ascoltatori.add(ascoltatore);
    return () => this.#ascoltatori.delete(ascoltatore);
  };
  /** Cambia quando c'è un'impronta nuova. */
  readonly versione = (): number => this.#versione;

  /** `null` se il libro non ha una copertina, o se la sua è cambiata e non si è ancora riguardata. */
  readonly di = (libro: Libro): Int8Array | null => {
    const sua = libro.copertina ? this.#impronte[libro.id] : undefined;
    if (sua?.firma !== firmaDi(libro)) return null;
    const pronta = this.#pronte.get(libro.id);
    if (pronta?.testo === sua.impronta) return pronta.impronta;
    const impronta = improntaDaTesto(sua.impronta);
    this.#pronte.set(libro.id, { testo: sua.impronta, impronta });
    return impronta;
  };

  /**
   * Calcola quelle che mancano e dimentica le altre: `libri` sono quelli che si possono vedere, e di
   * chi non è più un amico non deve restare nulla.
   */
  async aggiorna(libri: Libro[], io: string | null): Promise<void> {
    const giro = ++this.#giro;
    this.#caricamento ??= this.#strumenti.leggi().then(
      (lette) => {
        this.#impronte = { ...lette, ...this.#impronte };
        this.#avvisa();
      },
      () => {},
    );
    await this.#caricamento;
    if (giro !== this.#giro) return;
    const visibili = new Set(libri.map(({ id }) => id));
    const tenute = Object.entries(this.#impronte).filter(([id]) => visibili.has(id));
    if (tenute.length < Object.keys(this.#impronte).length) {
      this.#impronte = Object.fromEntries(tenute);
      for (const id of this.#pronte.keys()) if (!visibili.has(id)) this.#pronte.delete(id);
      this.#conserva();
    }
    for (const libro of libri) {
      if (!libro.copertina || this.di(libro)) continue;
      if (Date.now() - (this.#mancate.get(libro.id) ?? -RIPROVA_DOPO) < RIPROVA_DOPO) continue;
      await new Promise((avanti) => setTimeout(avanti, RESPIRO));
      await this.#strumenti.quiete?.();
      if (giro !== this.#giro) return;
      const impronta = await this.#ricava(libro, io).catch(() => null);
      // Intanto l'amicizia può essere finita, o la copertina cambiata: ci pensa il giro nuovo.
      if (giro !== this.#giro) return;
      if (!impronta) {
        this.#mancate.set(libro.id, Date.now());
        continue;
      }
      const nuova = { firma: firmaDi(libro), impronta: improntaInTesto(impronta) };
      this.#impronte = { ...this.#impronte, [libro.id]: nuova };
      this.#avvisa();
      this.#conserva();
    }
  }

  async #ricava(libro: Libro, io: string | null): Promise<Int8Array | null> {
    const { mia, diAmico, calcola } = this.#strumenti;
    const copertina = await (eMio(libro, io) ? mia(libro.id) : diAmico(libro.id));
    return copertina && calcola(copertina, giaDritta(libro));
  }

  #avvisa(): void {
    this.#versione++;
    for (const ascoltatore of this.#ascoltatori) ascoltatore();
  }

  #conserva(): void {
    this.#sveglia ??= setTimeout(() => {
      this.#sveglia = undefined;
      this.#strumenti.scrivi(this.#impronte).catch(() => {});
    }, PAUSA_SCRITTURA);
  }
}
