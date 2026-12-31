import { type Avviso, avvisiDi, type Foto, inFoto } from './foto';
import { inGrigi } from './pixel';
import { apriFoto, contesto, inTela, libera } from './prepara';
import { type Griglia, POCHE_ZONE, type Spianata } from './spiana';

export interface FotoSpianata extends Foto {
  /** La stessa pagina senza compressione, da dare al motore: letta così sbaglia un po' meno. */
  daLeggere: Blob;
  griglia: Griglia;
  avvisi: Avviso[];
  /** Se c'è del testo; altrimenti è inutile farla leggere. */
  testo: boolean;
  ms: number;
}

/** La stessa misura a cui legge il motore. */
const LATO = 1600;

/** Dalla foto di un libro aperto alla sola pagina, diritta e piana. */
export async function spianaFoto(file: Blob, segnale?: AbortSignal): Promise<FotoSpianata> {
  const immagine = await apriFoto(file);
  const inizio = performance.now();
  const ridotta = inTela(immagine, LATO);
  immagine.src = '';
  const {
    data: dati,
    width: w,
    height: h,
  } = contesto(ridotta).getImageData(0, 0, ridotta.width, ridotta.height);
  libera(ridotta);
  const avvisi = avvisiDi(inGrigi(dati, w, h));
  const spianata = await nelWorker({ dati, w, h }, segnale);
  const tela = document.createElement('canvas');
  [tela.width, tela.height] = [spianata.w, spianata.h];
  try {
    contesto(tela).putImageData(new ImageData(spianata.dati, spianata.w, spianata.h), 0, 0);
    const daLeggere = await new Promise<Blob>((fatto, rifiuta) =>
      tela.toBlob((png) => (png ? fatto(png) : rifiuta(new Error('Foto non preparata.')))),
    );
    const foto = await inFoto(tela);
    segnale?.throwIfAborted();
    const ms = performance.now() - inizio;
    const testo = spianata.zone >= POCHE_ZONE;
    return { ...foto, daLeggere, griglia: spianata.griglia, avvisi, testo, ms };
  } finally {
    libera(tela);
  }
}

function nelWorker(
  { dati, ...misure }: { dati: Uint8ClampedArray<ArrayBuffer>; w: number; h: number },
  segnale?: AbortSignal,
): Promise<Spianata> {
  segnale?.throwIfAborted();
  const worker = new Worker(new URL('./spiana.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Spianata>((fatto, rifiuta) => {
    worker.onmessage = ({ data }: MessageEvent<Spianata>) => fatto(data);
    worker.onerror = () => rifiuta(new Error('La pagina non si è potuta preparare.'));
    segnale?.addEventListener('abort', () => rifiuta(segnale.reason), { once: true });
    worker.postMessage({ dati, ...misure }, [dati.buffer]);
  }).finally(() => worker.terminate());
}
