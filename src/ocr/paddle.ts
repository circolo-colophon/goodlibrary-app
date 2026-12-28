import { PaddleOCR } from '@paddleocr/paddleocr-js';
import { CONFIG } from '../config';
import { CARTELLA_OCR, type MotoreOcr } from './motore';

/**
 * Quale usa l'app lo decide `modelloOcr` in `config.ts`; `#/prova-ocr` li offre tutti finché non ci
 * sono i tempi sui telefoni (piano 5). Ogni modello si scarica quando lo si usa.
 */
export const MODELLI_PADDLE = {
  'v5-latin': ['PP-OCRv5_mobile_det', 'latin_PP-OCRv5_mobile_rec'],
  'v6-tiny': ['PP-OCRv6_tiny_det', 'PP-OCRv6_tiny_rec'],
} as const;
export type ModelloPaddle = keyof typeof MODELLI_PADDLE;

/**
 * Punteggio minimo perché una zona sia considerata testo. Con lo 0,6 predefinito saltano intere
 * righe curve vicino alla rilegatura.
 */
const SOGLIA_ZONE = 0.4;

export async function creaPaddle(
  modello: ModelloPaddle = CONFIG.modelloOcr,
  sogliaZone = SOGLIA_ZONE,
): Promise<MotoreOcr> {
  const [rileva, riconosci] = MODELLI_PADDLE[modello];
  const cartella = new URL(`${CARTELLA_OCR}paddle/`, location.href).href;
  const ocr = await PaddleOCR.create({
    textDetectionModelName: rileva,
    textDetectionModelAsset: { url: `${cartella}${rileva}_onnx_infer.tar` },
    textRecognitionModelName: riconosci,
    textRecognitionModelAsset: { url: `${cartella}${riconosci}_onnx_infer.tar` },
    // Nel worker la CSP della pagina non vale: OpenCV.js, che usa `new Function`, funziona solo lì.
    worker: true,
    ortOptions: {
      backend: 'wasm',
      wasmPaths: new URL(`${CARTELLA_OCR}ort-1.24.3/`, location.href).href,
      numThreads: 1,
    },
  });
  return {
    nome: `paddle ${modello}`,
    async leggi(img) {
      const [esito] = await ocr.predict(await createImageBitmap(img), {
        textDetBoxThresh: sogliaZone,
        textDetLimitType: 'max',
        textDetLimitSideLen: Math.max(img.width, img.height),
      });
      return (esito?.items ?? [])
        .filter(({ text }) => text.trim())
        .map(({ text, score, poly }) => {
          const x = poly.map((p) => p[0]);
          const y = poly.map((p) => p[1]);
          const [sinistra, sopra] = [Math.min(...x), Math.min(...y)];
          const [w, h] = [Math.max(...x) - sinistra, Math.max(...y) - sopra];
          return {
            testo: text.trim(),
            confidenza: score,
            box: {
              x: sinistra / img.width,
              y: sopra / img.height,
              w: w / img.width,
              h: h / img.height,
            },
            altezza: h / img.height,
          };
        });
    },
    chiudi: () => ocr.dispose(),
  };
}
