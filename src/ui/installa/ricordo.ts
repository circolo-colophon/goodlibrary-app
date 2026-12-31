import { istante } from '../../dominio/date';
import { z } from '../../dominio/zod';
import { archivio, sessione, useDati } from '../dati';
import { ambiente, modo } from '../inviti/dispositivo';

const CHIAVE = 'installazione';
const TABELLE = ['meta'] as const;

const SCHEMA = z.object({
  /**
   * L'app è installata, anche se ora la si guarda dal browser. Si sa solo dove l'archivio è lo
   * stesso; altrove resta falso, ed è vero dentro l'app, che lo sa già da sé.
   */
  installata: z.boolean().optional(),
  /** Il promemoria in Libreria non serve più. */
  chiuso: z.boolean().optional(),
  /** Quando la si è proposta dopo un invito: contano solo i libri aggiunti da lì in poi. */
  dal: z.string().optional(),
});
type Ricordo = z.infer<typeof SCHEMA>;

/** L'ultimo letto: riaprendo una pagina si sa già che cosa mostrare, e nulla si sposta dopo. */
let ultimo: Ricordo | undefined;
const leggi = async (): Promise<Ricordo> => {
  ultimo = (await archivio.leggiMeta(CHIAVE, SCHEMA)) ?? {};
  return ultimo;
};
const carica = async () => {
  // Serve al promemoria, che non deve comparire se c'è un libro a metà.
  await sessione.guarda();
  return leggi();
};

/** `undefined` finché non si è letto. */
export const useRicordo = (): Ricordo | undefined => useDati(carica, TABELLE) ?? ultimo;

let coda: Promise<void> = Promise.resolve();

/** Una alla volta: due scritture vicine non devono cancellarsi a vicenda. */
export function ricorda(parte: Ricordo): Promise<void> {
  coda = coda
    .then(async () => {
      const nuovo = { ...(await leggi()), ...parte };
      await archivio.scriviMeta(CHIAVE, nuovo);
      ultimo = nuovo;
    })
    // Senza spazio non si ricorda, ma tutto il resto funziona.
    .catch(() => {});
  return coda;
}

export function segnaInstallata(installata: boolean): void {
  leggi()
    .then((prima) => {
      if (Boolean(prima.installata) !== installata) void ricorda({ installata });
    })
    // Se l'archivio non si apre lo segnala già l'indicatore.
    .catch(() => {});
}

/**
 * Se dopo essere entrati con un invito conviene proporre di installarla. Su iPhone lo si è già
 * chiesto prima, e dove non si può non si dice nulla: resta scritto in Impostazioni.
 */
export async function proponiDopoInvito(): Promise<boolean> {
  const dove = ambiente();
  if (dove !== 'android' && dove !== 'altro') return false;
  if (modo() === 'passa-a-chrome') return false;
  // Una volta sola: chi incolla un invito nuovo ha già risposto.
  const { installata, dal } = await leggi().catch((): Ricordo => ({}));
  if (installata || dal) return false;
  void ricorda({ dal: istante() });
  return true;
}
