import { PaddleOCR } from '@paddleocr/paddleocr-js';
import { describe, expect, it } from 'vitest';
import { ferma } from './paddle';

describe('fermare il motore', () => {
  // Il canale con il worker non è tra i tipi della libreria: un aggiornamento può toglierlo, e
  // annullare una lettura tornerebbe ad aspettare la fine della pagina.
  it('la libreria ha ancora ciò che serve a spegnerlo subito', async () => {
    const ocr = await PaddleOCR.create({
      worker: true,
      initialize: false,
      textDetectionModelName: 'PP-OCRv5_mobile_det',
      textDetectionModelAsset: { url: 'https://esempio.invalid/zone.tar' },
      textRecognitionModelName: 'latin_PP-OCRv5_mobile_rec',
      textRecognitionModelAsset: { url: 'https://esempio.invalid/lettere.tar' },
    });
    expect(ferma(ocr)).toBe(true);
  });

  it('se non c’è più lo dice', () => {
    expect(ferma({})).toBe(false);
  });
});
