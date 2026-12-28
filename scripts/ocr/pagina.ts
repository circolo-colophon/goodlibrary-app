import { leggiFoto } from '../../src/ocr/leggi';
import type { MotoreOcr } from '../../src/ocr/motore';
import { creaPaddle, type ModelloPaddle } from '../../src/ocr/paddle';
import { apriFoto } from '../../src/ocr/prepara';
import { creaTesseract, type Segmentazione } from '../../src/ocr/tesseract';

/**
 * Una prova si descrive con una stringa, per esempio `tesseract/best_int/3/2200/contrasto` o
 * `paddle/v5-latin/2200/zone0.4`: motore, modello, segmentazione (solo Tesseract), lato e ritocchi.
 */
async function crea(prova: string): Promise<{ motore: MotoreOcr; resto: string[] }> {
  const [motore, modello, ...resto] = prova.split('/');
  if (motore === 'paddle') {
    const soglia = resto.find((parte) => parte.startsWith('zone'))?.slice(4);
    const paddle = await creaPaddle(modello as ModelloPaddle, soglia ? Number(soglia) : undefined);
    return { motore: paddle, resto };
  }
  const segmentazione = resto.shift() as Segmentazione;
  return {
    motore: await creaTesseract(modello as 'best_int' | 'completo', segmentazione),
    resto,
  };
}

let attuale: { prova: string; motore: MotoreOcr; resto: string[]; avvio: number } | undefined;

const ocr = {
  /** Prepara il motore, se è diverso da quello già pronto, e dice quanto ci ha messo. */
  async avvia(prova: string): Promise<number> {
    if (attuale?.prova === prova) return attuale.avvio;
    await attuale?.motore.chiudi();
    const inizio = performance.now();
    const creato = await crea(prova);
    attuale = { prova, ...creato, avvio: performance.now() - inizio };
    return attuale.avvio;
  },
  async leggi(indirizzo: string) {
    if (!attuale) throw new Error('Motore non avviato.');
    const [lato, ...ritocchi] = attuale.resto;
    const foto = await apriFoto(await (await fetch(indirizzo)).blob());
    const inizio = performance.now();
    const letto = await leggiFoto(attuale.motore, foto, {
      lato: Number(lato),
      grigi: ritocchi.includes('grigi'),
      contrasto: ritocchi.includes('contrasto'),
      raddrizza: ritocchi.includes('raddrizza'),
    });
    return { ...letto, ms: Math.round(performance.now() - inizio) };
  },
};

declare global {
  interface Window {
    ocr: typeof ocr;
  }
}
window.ocr = ocr;
