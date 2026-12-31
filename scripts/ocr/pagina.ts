import { trovaBordi } from '../../src/dominio/bordi';
import { giraFoto, normalizza } from '../../src/ocr/foto';
import { leggiFoto, PREPARAZIONE } from '../../src/ocr/leggi';
import type { MotoreOcr } from '../../src/ocr/motore';
import { creaPaddle, type ModelloPaddle } from '../../src/ocr/paddle';
import { spianaFoto } from '../../src/ocr/pagina';
import { apriFoto, type Rotazione } from '../../src/ocr/prepara';
import { nellaFoto } from '../../src/ocr/spiana';
import { cercaBordi, pixelDaFoto, pixelPerBordi } from '../../src/ui/copertina/elabora';
import { RITOCCO_INIZIALE } from '../../src/ui/copertina/ritocco';
import { rifotografa, type Variante } from './rifotografa';

/**
 * Una prova si descrive con una stringa, `paddle/v5-latin/1600/zone0.4`: modello, lato, ritocchi.
 * Con `bozza` la foto passa prima da `normalizza`, come quando si riprende
 * una bozza o si rilegge una foto ritagliata.
 */
async function crea(prova: string): Promise<{ motore: MotoreOcr; resto: string[] }> {
  const [, modello, ...resto] = prova.split('/');
  const soglia = resto.find((parte) => parte.startsWith('zone'))?.slice(4);
  const motore = await creaPaddle({
    modello: modello as ModelloPaddle,
    sogliaZone: soglia ? Number(soglia) : undefined,
  });
  return { motore, resto };
}

interface Preparata {
  variante?: Variante;
  /** È già solo il libro, senza tavolo intorno. */
  ritagliata?: boolean;
  rotazione?: Rotazione;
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
  async leggi(indirizzo: string, variante?: Variante) {
    if (!attuale) throw new Error('Motore non avviato.');
    const [lato, ...ritocchi] = attuale.resto;
    const scaricata = await (await fetch(indirizzo)).blob();
    const originale = variante ? await rifotografa(scaricata, variante) : scaricata;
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
  /**
   * Come la legge «Aggiungi una citazione»: la pagina spianata, e quanto ci si mette. Con `allarga` il
   * taglio si sposta apposta verso la pagina accanto, per vedere se le righe mescolate si segnalano.
   */
  async spianata(indirizzo: string, allarga = 0) {
    if (!attuale) throw new Error('Motore non avviato.');
    const file = await (await fetch(indirizzo)).blob();
    let spianata = await spianaFoto(file);
    if (allarga) {
      const { bordi, griglia, accanto } = spianata;
      const lato = (punti: number[], di: number) =>
        punti.map((x, i) =>
          nellaFoto(griglia, { x: Math.min(1, Math.max(0, x + di)), y: i / (punti.length - 1) }),
        );
      spianata = await spianaFoto(file, undefined, {
        lati: {
          sinistra: lato(bordi.sinistra, accanto.sinistra ? -allarga : 0),
          destra: lato(bordi.destra, accanto.destra ? allarga : 0),
        },
      });
    }
    const { daLeggere, jpeg, ms, testo, avvisi, bordi, tratto, dubbie, accanto, incerti } =
      spianata;
    const inizio = performance.now();
    const letto = await leggiFoto(attuale.motore, await apriFoto(daLeggere), PREPARAZIONE, {
      versi: [0, 180],
    });
    const lettura = Math.round(performance.now() - inizio);
    const byte = new Uint8Array(await jpeg.arrayBuffer());
    let foto = '';
    for (const b of byte) foto += String.fromCharCode(b);
    return {
      ...letto,
      ms: lettura,
      msSpiana: Math.round(ms),
      testo,
      avvisi,
      bordi,
      tratto,
      dubbie,
      accanto,
      incerti,
      foto: btoa(foto),
    };
  },
  /** I bordi del libro, e quanto tempo serve solo per cercarli. */
  async bordi(indirizzo: string) {
    const scaricata = await (await fetch(indirizzo)).blob();
    const { jpeg, larghezza, altezza } = await normalizza(scaricata);
    const pixel = await pixelPerBordi(jpeg);
    const inizio = performance.now();
    const bordi = trovaBordi(pixel);
    return { bordi, larghezza, altezza, ms: performance.now() - inizio };
  },
  /** I pixel da cui si ricava l'impronta, e se si sono trovati i bordi del libro. */
  async pixel(indirizzo: string, { variante, ritagliata = false, rotazione = 0 }: Preparata) {
    const scaricata = await (await fetch(indirizzo)).blob();
    const rifatta = variante ? await rifotografa(scaricata, variante) : scaricata;
    // Come nell'app: prima si raddrizza il verso, che lo dice la lettura, poi si cercano i bordi.
    const foto = rotazione ? (await giraFoto(rifatta, rotazione)).jpeg : rifatta;
    const angoli = ritagliata ? null : ((await cercaBordi(foto))?.angoli ?? null);
    const { dati } = await pixelDaFoto(foto, { ...RITOCCO_INIZIALE, angoli });
    return { bordi: angoli !== null, rgba: btoa(String.fromCharCode(...dati)) };
  },
};

declare global {
  interface Window {
    ocr: typeof ocr;
  }
}
window.ocr = ocr;
