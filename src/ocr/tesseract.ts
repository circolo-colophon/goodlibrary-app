import { createWorker, OEM, type PSM } from 'tesseract.js';
import { CARTELLA_OCR, type MotoreOcr, type RigaOcr } from './motore';

/** Modalità di Tesseract: 3 automatica, 4 una colonna, 6 un blocco, 11 testo sparso. */
export type Segmentazione = '3' | '4' | '6' | '11';

export async function creaTesseract(
  modello: 'best_int' | 'completo' = 'best_int',
  segmentazione: Segmentazione = '3',
): Promise<MotoreOcr> {
  const worker = await createWorker('ita', OEM.LSTM_ONLY, {
    workerPath: `${CARTELLA_OCR}tesseract/worker.min.js`,
    corePath: `${CARTELLA_OCR}tesseract`,
    langPath: `${CARTELLA_OCR}tesseract/${modello}`,
    workerBlobURL: false,
    // Il modello lo conserva il service worker: una seconda copia in IndexedDB è spazio sprecato.
    cacheMethod: 'none',
  });
  await worker.setParameters({ tessedit_pageseg_mode: segmentazione as PSM });
  return {
    nome: `tesseract ${modello} psm${segmentazione}`,
    async leggi(img) {
      const { data } = await worker.recognize(img, {}, { blocks: true, text: false });
      const righe: RigaOcr[] = [];
      for (const blocco of data.blocks ?? []) {
        for (const paragrafo of blocco.paragraphs) {
          for (const { text, confidence, bbox, rowAttributes } of paragrafo.lines) {
            const testo = text.trim();
            if (!testo) continue;
            righe.push({
              testo,
              confidenza: confidence / 100,
              box: {
                x: bbox.x0 / img.width,
                y: bbox.y0 / img.height,
                w: (bbox.x1 - bbox.x0) / img.width,
                h: (bbox.y1 - bbox.y0) / img.height,
              },
              altezza: rowAttributes.rowHeight / img.height,
            });
          }
        }
      }
      return righe;
    },
    chiudi: async () => {
      await worker.terminate();
    },
  };
}
