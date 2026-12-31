import type { Page } from '@playwright/test';
import type { TipoFoto } from '../src/estrazione/tipi';
import type { RigaOcr } from '../src/ocr/motore';

// Un libro che non esiste, le sue "foto" disegnate e un motore OCR finto che sa cosa c'è scritto.

/** Una riga come la restituisce il motore. */
export type RigaLetta = Pick<RigaOcr, 'testo' | 'confidenza' | 'box' | 'altezza'>;

type RigaDisegnata = [testo: string, x: number, y: number, corpo: number];

export const PAGINE: Record<TipoFoto, { fondo: string; righe: RigaDisegnata[] }> = {
  copertina: {
    fondo: '#f0c8c0',
    righe: [
      ['NIVES CADORIN', 0.3, 0.12, 0.03],
      ['QUELLO CHE', 0.22, 0.25, 0.055],
      ['RESTA', 0.34, 0.32, 0.055],
      ['DELLA NEVE', 0.22, 0.39, 0.055],
      ['Ponte alle Grazie', 0.36, 0.9, 0.016],
    ],
  },
  frontespizio: {
    fondo: '#c0f0c8',
    righe: [
      ['Nives Cadorin', 0.35, 0.18, 0.026],
      ['QUELLO CHE', 0.27, 0.25, 0.042],
      ['RESTA', 0.38, 0.3, 0.042],
      ['DELLA NEVE', 0.27, 0.35, 0.042],
      ['Ponte alle Grazie', 0.36, 0.87, 0.018],
    ],
  },
  colophon: {
    fondo: '#c0c8f0',
    righe: [
      ['Titolo originale: Was vom Schnee bleibt', 0.1, 0.1, 0.014],
      ['Traduzione dal tedesco di Livia Pasini', 0.1, 0.13, 0.014],
      ['© 2018 Ponte alle Grazie, Milano', 0.1, 0.6, 0.014],
      ['Prima edizione nella collana Scrittori', 0.1, 0.63, 0.014],
      ['febbraio 2018', 0.1, 0.65, 0.014],
      ['Tricesima edizione: maggio 2025', 0.1, 0.68, 0.014],
      ['ISBN 978-88-99999-01-8', 0.1, 0.71, 0.014],
    ],
  },
  finito: {
    fondo: '#f0f0b0',
    righe: [
      ['Finito di stampare', 0.35, 0.8, 0.014],
      ['nel mese di maggio 2025', 0.32, 0.82, 0.014],
    ],
  },
};

/**
 * Mette un motore finto al posto di PaddleOCR. Riconosce la pagina dal colore del fondo e il verso
 * dal quadrato nero in alto a sinistra. `window.ocrFinto` ne regola la lentezza e i guasti.
 */
export async function motoreFinto(
  pagina: Page,
  opzioni: { ms?: number; rotto?: boolean; illeggibile?: boolean; righe?: RigaLetta[] } = {},
) {
  await pagina.addInitScript(
    ({ pagine, opzioni }) => {
      const finto = {
        ms: 0,
        rotto: false,
        illeggibile: false,
        righe: null,
        creati: 0,
        chiusi: 0,
        letture: 0,
        ...opzioni,
      };
      const colore = (dati: Uint8ClampedArray) => [dati[0] ?? 0, dati[1] ?? 0, dati[2] ?? 0];
      const leggi = async (tela: HTMLCanvasElement) => {
        finto.letture++;
        const disegno = tela.getContext('2d');
        if (!disegno) throw new Error('canvas');
        const [w, h] = [tela.width, tela.height];
        const segno = colore(disegno.getImageData(w * 0.03, h * 0.02, 1, 1).data);
        const fondo = colore(disegno.getImageData(w * 0.5, h * 0.03, 1, 1).data);
        await new Promise((fatto) => setTimeout(fatto, finto.ms));
        if (finto.rotto) throw new Error('Il motore finto è rotto.');
        if (finto.illeggibile) {
          const box = { x: 0.2, y: 0.3, w: 0.6, h: 0.05 };
          return [{ testo: 'Xqzw Krt', confidenza: 0.5, box, altezza: 0.05 }];
        }
        // Una pagina spianata non ha più né il segno né un fondo da riconoscere.
        if (finto.righe) return finto.righe;
        const distanza = (altro: string) =>
          [1, 3, 5].reduce(
            (t, i, n) => t + Math.abs(Number.parseInt(altro.slice(i, i + 2), 16) - (fondo[n] ?? 0)),
            0,
          );
        const pagina = Object.values(pagine).find((p) => distanza(p.fondo) < 30);
        // Girata, o ritagliata senza il segno ma ancora dritta: conta solo il segno.
        if (!pagina || segno.some((v) => v > 90)) return [];
        return pagina.righe.map(([testo, x, y, corpo]) => {
          const larga = Math.min(
            0.95 - x,
            (testo.length * corpo) / (/[a-z]/.test(testo) ? 1.4 : 1),
          );
          return {
            testo,
            confidenza: 0.98,
            box: { x, y, w: larga, h: corpo * 1.1 },
            altezza: corpo * 1.1,
          };
        });
      };
      Object.assign(window, { ocrFinto: finto, ocrFintoLeggi: leggi });
    },
    { pagine: PAGINE, opzioni },
  );
  await pagina.route('**/assets/paddle-*.js', (rotta) =>
    rotta.fulfill({
      contentType: 'text/javascript',
      body: `export async function creaPaddle() {
        window.ocrFinto.creati++;
        return {
          nome: 'finto',
          leggi: window.ocrFintoLeggi,
          chiudi: async () => { window.ocrFinto.chiusi++; },
        };
      }`,
    }),
  );
}

export interface OcrFinto {
  ms: number;
  rotto: boolean;
  /** Legge una riga senza senso al posto di quelle vere. */
  illeggibile: boolean;
  /** Se ci sono, le legge in qualunque foto. */
  righe: RigaLetta[] | null;
  creati: number;
  chiusi: number;
  letture: number;
}
declare global {
  interface Window {
    ocrFinto: OcrFinto;
  }
}

/** Disegna la foto di una pagina, volendo girata, sfocata o buia. */
export async function foto(
  pagina: Page,
  tipo: TipoFoto,
  opzioni: { gradi?: 0 | 90 | 180 | 270; buia?: boolean; vuota?: boolean } = {},
) {
  const dati = await pagina.evaluate(
    ({ fondo, righe, gradi, buia, vuota }) => {
      const [w, h] = [1500, 2000];
      const tela = document.createElement('canvas');
      const girata = gradi === 90 || gradi === 270;
      [tela.width, tela.height] = girata ? [h, w] : [w, h];
      const disegno = tela.getContext('2d');
      if (!disegno) throw new Error('canvas');
      disegno.translate(tela.width / 2, tela.height / 2);
      disegno.rotate((gradi * Math.PI) / 180);
      disegno.translate(-w / 2, -h / 2);
      disegno.fillStyle = vuota ? '#ffffff' : fondo;
      disegno.fillRect(0, 0, w, h);
      disegno.fillStyle = '#101010';
      if (!vuota) disegno.fillRect(0, 0, w * 0.06, h * 0.04);
      disegno.textBaseline = 'top';
      for (const [testo, x, y, corpo] of righe) {
        disegno.font = `${corpo * h}px Georgia, serif`;
        disegno.fillText(testo, x * w, y * h);
      }
      if (buia) {
        disegno.fillStyle = 'rgb(0 0 0 / 0.8)';
        disegno.fillRect(0, 0, w, h);
      }
      return tela.toDataURL('image/jpeg', 0.92).split(',')[1] ?? '';
    },
    { ...PAGINE[tipo], gradi: 0, buia: false, vuota: false, ...opzioni },
  );
  return { name: `${tipo}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(dati, 'base64') };
}
