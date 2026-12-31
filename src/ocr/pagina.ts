import { type Avviso, avvisiDi, type Foto, inFoto } from './foto';
import { inGrigi } from './pixel';
import { apriFoto, contesto, inTela, libera } from './prepara';
import {
  type Griglia,
  type Immagine,
  POCHE_ZONE,
  type Scelta,
  type Spianata,
  type Taglio,
} from './spiana';

/** La foto spianata, intera: si vede anche la pagina accanto, se c'è. */
export interface FotoSpianata extends Foto, Taglio {
  /** La sola pagina, senza compressione, da dare al motore: letta così sbaglia un po' meno. */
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
export async function spianaFoto(
  file: Blob,
  segnale?: AbortSignal,
  scelta: Scelta = {},
): Promise<FotoSpianata> {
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
  const spianata = await nelWorker({ dati, w, h, scelta }, segnale);
  const { pagina, griglia, bordi, tratto, accanto, dubbie, incerti } = spianata;
  const daLeggere = await conTela(
    pagina,
    (tela) =>
      new Promise<Blob>((fatto, rifiuta) =>
        tela.toBlob((png) => (png ? fatto(png) : rifiuta(new Error('Foto non preparata.')))),
      ),
  );
  const foto = await conTela(spianata, inFoto);
  segnale?.throwIfAborted();
  return {
    ...foto,
    daLeggere,
    bordi,
    tratto,
    accanto,
    dubbie,
    incerti,
    griglia,
    avvisi,
    testo: spianata.zone >= POCHE_ZONE,
    ms: performance.now() - inizio,
  };
}

async function conTela<T>(
  { dati, w, h }: Immagine,
  usa: (tela: HTMLCanvasElement) => Promise<T>,
): Promise<T> {
  const tela = document.createElement('canvas');
  [tela.width, tela.height] = [w, h];
  try {
    contesto(tela).putImageData(new ImageData(dati, w, h), 0, 0);
    return await usa(tela);
  } finally {
    libera(tela);
  }
}

export interface DaSpianare extends Immagine {
  scelta: Scelta;
}

function nelWorker({ dati, ...altro }: DaSpianare, segnale?: AbortSignal): Promise<Spianata> {
  segnale?.throwIfAborted();
  const worker = new Worker(new URL('./spiana.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Spianata>((fatto, rifiuta) => {
    worker.onmessage = ({ data }: MessageEvent<Spianata>) => fatto(data);
    worker.onerror = () => rifiuta(new Error('La pagina non si è potuta preparare.'));
    segnale?.addEventListener('abort', () => rifiuta(segnale.reason), { once: true });
    worker.postMessage({ dati, ...altro }, [dati.buffer]);
  }).finally(() => worker.terminate());
}
