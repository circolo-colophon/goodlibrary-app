import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Lettore } from './lettore';
import type { MotoreOcr } from './motore';

vi.mock('./prepara', () => ({
  apriFoto: async () => ({ naturalWidth: 900, naturalHeight: 1600, src: '' }),
  prepara: () => ({}),
  libera: () => {},
}));

const RIGA = {
  testo: 'Una riga inventata, lunga abbastanza da bastare',
  confidenza: 0.99,
  box: { x: 0.1, y: 0.1, w: 0.8, h: 0.02 },
  altezza: 0.02,
};

let creati = 0;
let chiusi = 0;
let finisci: (() => void)[] = [];
/** Un motore che non finisce mai di leggere finché non glielo si dice. */
const motore = async (): Promise<MotoreOcr> => {
  creati++;
  return {
    nome: 'lento',
    leggi: () => new Promise((fatto) => finisci.push(() => fatto([RIGA]))),
    chiudi: async () => {
      chiusi++;
    },
  };
};
const foto = new Blob();
const attesa = () => new Promise((fatto) => setTimeout(fatto, 0));

beforeEach(() => {
  [creati, chiusi, finisci] = [0, 0, []];
});

describe('fermare davvero una lettura', () => {
  it('con `interrompi` il motore si spegne a metà pagina, e la foto dopo ne prepara un altro', async () => {
    const lettore = new Lettore(motore);
    const controllo = new AbortController();
    const prima = lettore.leggi(foto, { segnale: controllo.signal, interrompi: true });
    await attesa();
    expect([finisci.length, chiusi]).toEqual([1, 0]);
    controllo.abort();
    await expect(prima).rejects.toThrow(/abort/i);
    await attesa();
    expect(chiusi).toBe(1);

    const seconda = lettore.leggi(foto);
    await attesa();
    finisci.at(-1)?.();
    expect((await seconda).righe).toHaveLength(1);
    expect(creati).toBe(2);
  });

  it('senza, finisce la pagina e resta pronto', async () => {
    const lettore = new Lettore(motore);
    const controllo = new AbortController();
    const prima = lettore.leggi(foto, { segnale: controllo.signal });
    await attesa();
    controllo.abort();
    finisci[0]?.();
    await prima;
    expect([creati, chiusi]).toEqual([1, 0]);
  });

  it('annullando mentre il motore si prepara, la preparazione continua finché non si va via', async () => {
    let spento: AbortSignal | undefined;
    let pronto: (motore: MotoreOcr) => void = () => {};
    const lettore = new Lettore((segnale) => {
      spento = segnale;
      return new Promise((fatto) => {
        pronto = fatto;
      });
    });
    const controllo = new AbortController();
    const lettura = lettore.leggi(foto, { segnale: controllo.signal, interrompi: true });
    await attesa();
    controllo.abort();
    await expect(lettura).rejects.toThrow(/abort/i);
    expect(spento?.aborted).toBe(false);
    // Lasciando la pagina si ferma anche quella.
    lettore.riposa();
    await attesa();
    expect(spento?.aborted).toBe(true);
    pronto(await motore());
    await attesa();
    expect(chiusi).toBe(1);
  });
});
