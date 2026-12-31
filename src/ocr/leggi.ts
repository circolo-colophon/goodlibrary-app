import type { MotoreOcr, RigaOcr } from './motore';
import { libera, type Preparazione, prepara, type Rotazione } from './prepara';

export interface Lettura {
  righe: RigaOcr[];
  rotazione: Rotazione;
  /** Versi provati e quanto testo credibile ha dato ciascuno. */
  tentativi: { rotazione: Rotazione; credibile: number }[];
}

/**
 * Quanto testo credibile c'è: lettere e cifre delle righe sicure e orizzontali. Una pagina
 * storta di 90 gradi dà poche righe, incerte o in verticale. Il testo che traspare dal retro
 * produce lettere a caso con confidenza fino a 0,8: per questo la soglia è alta.
 */
export function testoCredibile(righe: RigaOcr[]): number {
  let totale = 0;
  for (const { testo, confidenza, box } of righe) {
    const segni = testo.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
    if (segni >= 4 && confidenza >= 0.85 && box.w > box.h * 0.8) totale += segni * confidenza;
  }
  return totale;
}

export interface ComeLeggere {
  /** Il verso scelto dall'utente: si prova solo quello. */
  verso?: Rotazione | undefined;
  /** I versi da provare, in ordine, se si sa già che la pagina non è coricata. */
  versi?: Rotazione[] | undefined;
  /** Ferma la lettura prima del prossimo tentativo: quello in corso non si può interrompere. */
  segnale?: AbortSignal | undefined;
}

/** La migliore nelle prove: contrasto e raddrizzamento non aggiungono nulla con PaddleOCR. */
export const PREPARAZIONE: Preparazione = { lato: 1600 };

/** Sotto questo valore il testo letto non basta per fidarsi del verso della pagina. */
export const TESTO_SUFFICIENTE = 25;

/**
 * Legge la foto e, se il testo non convince, riprova con la pagina girata. Succede davvero:
 * fotografando dall'alto il telefono sbaglia spesso l'orientamento e non lo scrive nell'EXIF.
 *
 * Le pagine dei libri sono alte: una foto larga è quasi certamente girata, e si parte da lì
 * perché ogni tentativo sul telefono costa secondi. Una foto alta che non si legge è più
 * probabilmente capovolta che sdraiata.
 */
export async function leggiFoto(
  motore: MotoreOcr,
  foto: HTMLImageElement,
  opzioni: Omit<Preparazione, 'rotazione'> = PREPARAZIONE,
  { verso, versi: soli, segnale }: ComeLeggere = {},
): Promise<Lettura> {
  const larga = foto.naturalWidth > foto.naturalHeight;
  const versi: Rotazione[] =
    verso !== undefined ? [verso] : (soli ?? (larga ? [270, 90, 0, 180] : [0, 180, 270, 90]));
  const tentativi: Lettura['tentativi'] = [];
  let migliore: { righe: RigaOcr[]; rotazione: Rotazione; credibile: number } | undefined;
  for (const rotazione of versi) {
    segnale?.throwIfAborted();
    const tela = prepara(foto, { ...opzioni, rotazione });
    let righe: RigaOcr[];
    try {
      righe = await motore.leggi(tela);
    } finally {
      libera(tela);
    }
    const credibile = Math.round(testoCredibile(righe));
    tentativi.push({ rotazione, credibile });
    if (!migliore || credibile > migliore.credibile) migliore = { righe, rotazione, credibile };
    if (credibile >= TESTO_SUFFICIENTE) break;
  }
  return { righe: migliore?.righe ?? [], rotazione: migliore?.rotazione ?? 0, tentativi };
}
