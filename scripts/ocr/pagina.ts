import { normalizza } from '../../src/ocr/foto';
import { leggiFoto } from '../../src/ocr/leggi';
import type { MotoreOcr } from '../../src/ocr/motore';
import { creaPaddle, type ModelloPaddle } from '../../src/ocr/paddle';
import { apriFoto } from '../../src/ocr/prepara';

/**
 * Una prova si descrive con una stringa, `paddle/v5-latin/1600/zone0.4`: modello, lato, ritocchi.
 * Con `bozza` la foto passa prima da `normalizza`, come quando si riprende
 * una bozza o si rilegge una foto ritagliata.
 */
async function crea(prova: string): Promise<{ motore: MotoreOcr; resto: string[] }> {
  const [, modello, ...resto] = prova.split('/');
  const soglia = resto.find((parte) => parte.startsWith('zone'))?.slice(4);
  const motore = await creaPaddle(modello as ModelloPaddle, soglia ? Number(soglia) : undefined);
  return { motore, resto };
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
    const originale = await (await fetch(indirizzo)).blob();
    const foto = await apriFoto(
      ritocchi.includes('bozza') ? (await normalizza(originale)).jpeg : originale,
    );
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
