import type { Libro } from '../../dominio/schemi';
import type { CopertinaCercata } from '../../sync/servizio';
import { type Copertina, MISURE_CARTONCINO } from './disegna';

/** Quante copertine si leggono, o si scaricano, insieme. */
const INSIEME = 4;
/** Dopo tante di fila non riuscite la rete non c'è: insistere farebbe solo aspettare. */
const TROPPE = 3;

export interface Strumenti {
  /** L'immagine, se è già su questo dispositivo. */
  qui(libroId: string): Promise<Blob | null>;
  scarica(libroId: string): Promise<CopertinaCercata>;
  inRete(): boolean;
  /** `null` se il file non si riesce ad aprire. */
  misura(foto: Blob): Promise<{ larghezza: number; altezza: number } | null>;
  fondo(libro: Libro): string | null;
}

export interface StatoRaccolta {
  fase: 'leggo' | 'scarico' | 'pronta';
  fatte: number;
  /** Nella fase `scarico` sono solo quelle che qui non c'erano. */
  tutte: number;
  copertine: ReadonlyMap<string, Copertina>;
  /** Per ora non si sono potute scaricare: più tardi si può riprovare. */
  mancanti: ReadonlySet<string>;
  /** Il libro dice di averla, ma non si trova o non si apre. */
  perse: ReadonlySet<string>;
}

/**
 * Le copertine per un'immagine: prima quelle che sono già qui, poi si scaricano le altre. Restano
 * compresse, perché aperte tutte insieme sarebbero troppe.
 */
export class Raccolta {
  readonly #libri: Libro[];
  readonly #strumenti: Strumenti;
  readonly #ascoltatori = new Set<() => void>();
  readonly #copertine = new Map<string, Copertina>();
  readonly #mancanti = new Set<string>();
  readonly #perse = new Set<string>();
  readonly #attese = new Map<string, Attesa>();
  #attiva = false;
  #lavoro: Promise<void> | null = null;
  #stato: StatoRaccolta;

  constructor(libri: Libro[], strumenti: Strumenti) {
    this.#libri = libri;
    this.#strumenti = strumenti;
    for (const { id } of libri) this.#attese.set(id, attesa());
    this.#stato = {
      fase: 'leggo',
      fatte: 0,
      tutte: libri.length,
      copertine: this.#copertine,
      mancanti: this.#mancanti,
      perse: this.#perse,
    };
  }

  readonly leggiStato = (): StatoRaccolta => this.#stato;

  readonly osserva = (ascoltatore: () => void): (() => void) => {
    this.#ascoltatori.add(ascoltatore);
    return () => this.#ascoltatori.delete(ascoltatore);
  };

  /** La stessa immagine per chi la mostra nell'elenco: così non si scarica due volte. */
  readonly copertina = (libroId: string): Promise<Blob | null> =>
    this.#attese.get(libroId)?.promessa ?? Promise.resolve(null);

  avvia(): Promise<void> {
    this.#attiva = true;
    this.#lavoro ??= this.#raccogli();
    return this.#lavoro;
  }

  /** Chi se ne va dalla pagina non continua a scaricare. */
  ferma(): void {
    this.#attiva = false;
  }

  #cambia(parte: Partial<StatoRaccolta>): void {
    this.#stato = { ...this.#stato, ...parte };
    for (const ascoltatore of this.#ascoltatori) ascoltatore();
  }

  async #raccogli(): Promise<void> {
    const { qui, scarica, inRete } = this.#strumenti;
    const assenti: Libro[] = [];
    await aGruppi(this.#libri, async (libro) => {
      const foto = libro.copertina ? await qui(libro.id).catch(() => null) : null;
      if (libro.copertina && !foto) assenti.push(libro);
      else await this.#metti(libro, foto);
      this.#cambia({ fatte: this.#stato.fatte + 1 });
    });
    const provaci = () => this.#attiva && inRete();
    if (assenti.length && provaci()) {
      this.#cambia({ fase: 'scarico', fatte: 0, tutte: assenti.length });
    }
    let fallite = 0;
    await aGruppi(assenti, async (libro) => {
      const esito: CopertinaCercata =
        fallite < TROPPE && provaci() ? await scarica(libro.id).catch(() => NON_ORA) : NON_ORA;
      if (esito.foto) fallite = 0;
      else if (esito.perche === 'non-ora') {
        fallite++;
        this.#mancanti.add(libro.id);
      } else this.#perse.add(libro.id);
      await this.#metti(libro, esito.foto);
      this.#cambia({ fatte: this.#stato.fatte + 1 });
    });
    this.#cambia({ fase: 'pronta' });
  }

  async #metti(libro: Libro, foto: Blob | null): Promise<void> {
    const misure = foto && (await this.#strumenti.misura(foto).catch(() => null));
    if (foto && !misure) this.#perse.add(libro.id);
    this.#copertine.set(libro.id, {
      libro,
      foto: misure ? foto : null,
      ...(misure ?? MISURE_CARTONCINO),
      fondo: this.#strumenti.fondo(libro),
    });
    this.#attese.get(libro.id)?.risolvi(misure ? foto : null);
  }
}

const NON_ORA: CopertinaCercata = { foto: null, perche: 'non-ora' };

interface Attesa {
  promessa: Promise<Blob | null>;
  risolvi: (foto: Blob | null) => void;
}

function attesa(): Attesa {
  let risolvi: Attesa['risolvi'] = () => {};
  const promessa = new Promise<Blob | null>((fatto) => {
    risolvi = fatto;
  });
  return { promessa, risolvi };
}

async function aGruppi<V>(voci: V[], fai: (voce: V) => Promise<void>): Promise<void> {
  let prossima = 0;
  const lavora = async () => {
    while (prossima < voci.length) await fai(voci[prossima++] as V);
  };
  await Promise.all(Array.from({ length: INSIEME }, lavora));
}
