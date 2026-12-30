import { type Angoli, ruota } from '../../dominio/prospettiva';
import { TESTO_SUFFICIENTE } from '../../ocr/leggi';
import type { EsitoLettura, Lettore } from '../../ocr/lettore';
import type { Rotazione } from '../../ocr/prepara';
import { cercaBordi, perLeggere } from './elabora';
import { RITOCCO_INIZIALE, type Ritocco } from './ritocco';

/** Il motore può essere da scaricare: oltre questo tempo si va avanti, e chi guarda corregge. */
const ATTESA = 20_000;
/** Senza testo si prova il lato più probabile, lo stesso da cui parte la lettura. */
const PROBABILE: Rotazione = 270;

export interface Proposta {
  ritocco: Ritocco;
  /** Il libro era coricato e il testo non ha detto da che parte girarlo. */
  versoIncerto: boolean;
}

/** Cerca il libro nella foto. Se è coricato lo propone in piedi, nel verso in cui si legge. */
export async function proponi(foto: Blob, lettore: Pick<Lettore, 'leggi'>): Promise<Proposta> {
  const bordi = await cercaBordi(foto).catch(() => null);
  if (!bordi) return { ritocco: RITOCCO_INIZIALE, versoIncerto: false };
  const { angoli, affidabile, coricato } = bordi;
  const ritocco: Ritocco = { ...RITOCCO_INIZIALE, angoli, dubbi: !affidabile };
  if (!coricato) return { ritocco, versoIncerto: false };
  const letto = await versoLetto(() => perLeggere(foto, angoli), lettore);
  return {
    ritocco: { ...ritocco, angoli: gira(angoli, letto ?? PROBABILE) },
    versoIncerto: letto === null,
  };
}

/** Di quanto girare la copertina perché si legga; `null` se il testo non basta a dirlo. */
export async function versoLetto(
  copertina: () => Promise<Blob>,
  lettore: Pick<Lettore, 'leggi'>,
  attesa = ATTESA,
): Promise<Rotazione | null> {
  const ferma = new AbortController();
  let sveglia: ReturnType<typeof setTimeout> | undefined;
  const scaduta = new Promise<null>((fatto) => {
    sveglia = setTimeout(() => fatto(null), attesa);
  });
  try {
    const lettura = lettore.leggi(await copertina(), { segnale: ferma.signal });
    const esito: EsitoLettura | null = await Promise.race([lettura, scaduta]);
    if (!esito) return null;
    const scelto = esito.tentativi.find(({ rotazione }) => rotazione === esito.rotazione);
    return scelto && scelto.credibile >= TESTO_SUFFICIENTE ? esito.rotazione : null;
  } catch {
    return null;
  } finally {
    clearTimeout(sveglia);
    ferma.abort();
  }
}

function gira(angoli: Angoli, rotazione: Rotazione): Angoli {
  let girati = angoli;
  for (let gradi = 0; gradi < rotazione; gradi += 90) girati = ruota(girati);
  return girati;
}
