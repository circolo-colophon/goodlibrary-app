import { ErroreSync, type GitHub } from './github';
import type { FileRemoto } from './locale';

// La chiave del circolo ha 5.000 richieste all'ora per tutti. Chi entra in un circolo grande ne
// farebbe di più, una per file: così invece se ne chiedono molti insieme, con GraphQL, che ha un
// limite a parte. Misurato il 2 gennaio 2027: 100 file costano un punto su 5.000 e circa un secondo.

/** Fino a qui una richiesta per file, come sempre. */
export const SOGLIA_GRUPPI = 20;
const GRUPPO = 100;
/** Se nemmeno pochi file arrivano in tempo, il problema non è quanti sono. */
const GRUPPO_MINIMO = 25;
/** In byte. Un libro ne pesa 800: conta solo con recensioni lunghissime. */
const PESO_GRUPPO = 1_000_000;
/** GraphQL taglia i testi a 512.000: da qui in su si chiedono da soli. */
const PESO_TESTO = 500_000;
/** In millisecondi: oltre, il prossimo gruppo è la metà. */
const LENTO = 8_000;
/**
 * Quante richieste restano sempre agli altri quando si deve scaricare molto un file per volta: senza,
 * chi entra fermerebbe per un'ora l'app di tutti.
 */
export const RISERVA = 1_000;

export interface Ricevuto {
  remoto: FileRemoto;
  byte: Uint8Array;
}

/**
 * Scarica a gruppi e passa ogni gruppo a `accogli`, uno per volta: GitHub limita anche quanto lavoro
 * gli si chiede al minuto. Restituisce i file da chiedere uno per uno, perché troppo lunghi, arrivati
 * male o perché GraphQL non risponde. Se le richieste finiscono lancia `limite`.
 */
export async function scaricaAGruppi(
  github: GitHub,
  file: readonly FileRemoto[],
  accogli: (ricevuti: Ricevuto[]) => Promise<void>,
): Promise<FileRemoto[]> {
  const unoPerUno = file.filter(({ peso }) => peso > PESO_TESTO);
  const coda = file.filter(({ peso }) => peso <= PESO_TESTO);
  let quanti = GRUPPO;
  for (let da = 0; da < coda.length; ) {
    const gruppo = prossimi(coda, da, quanti);
    const inizio = performance.now();
    const risposta = await github.testi([...new Set(gruppo.map(({ sha }) => sha))]);
    const lento = performance.now() - inizio > LENTO;
    if (risposta.esito === 'pesante' && quanti > GRUPPO_MINIMO) {
      quanti = meta(quanti);
      continue;
    }
    if (risposta.esito !== 'letti' || !risposta.testi.size) {
      return [...unoPerUno, ...coda.slice(da)];
    }
    const arrivati: Ricevuto[] = [];
    for (const remoto of gruppo) {
      const byte = risposta.testi.get(remoto.sha);
      if (byte) arrivati.push({ remoto, byte });
      else unoPerUno.push(remoto);
    }
    await accogli(arrivati);
    da += gruppo.length;
    if (lento || risposta.meno) quanti = meta(quanti);
  }
  return unoPerUno;
}

const meta = (quanti: number) => Math.max(GRUPPO_MINIMO, Math.ceil(quanti / 2));

/** Almeno uno, poi finché non sono troppi o non pesano troppo. */
function prossimi(coda: readonly FileRemoto[], da: number, quanti: number): FileRemoto[] {
  let peso = 0;
  let a = da;
  while (a < coda.length && a < da + quanti) {
    peso += coda[a]?.peso ?? 0;
    if (a > da && peso > PESO_GRUPPO) break;
    a++;
  }
  return coda.slice(da, a);
}

/** Da chiamare prima di ogni file, se sono tanti: lancia `limite` quando resta solo la riserva. */
export function lasciaAgliAltri({ restano }: GitHub): void {
  if (restano && restano.quante <= RISERVA && restano.finoA > Date.now()) {
    throw new ErroreSync('limite', restano.finoA);
  }
}
