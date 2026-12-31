import { beforeEach, describe, expect, it, vi } from 'vitest';
import { creaLibro, modificaLibro } from '../../dominio/crea';
import { improntaDi } from '../../dominio/impronta';
import { copertinaInventata } from '../../dominio/improntaFinta';
import type { Libro } from '../../dominio/schemi';
import { RegistroImpronte } from './impronte';

const libro = (titolo: string, di: string): Libro => ({
  ...creaLibro({ titolo, copertina: true }, di, new Date('2026-12-01')),
});
const mio = libro('Il faro', 'anna');
const suo = libro('La neve', 'bea');
const senza = creaLibro({ titolo: 'Mare' }, 'anna');

let chieste: string[];
let scritte: unknown;
let mancante: string | null;
const nuovo = (lette: unknown = null, quiete?: () => Promise<void>) =>
  new RegistroImpronte({
    leggi: async () => lette as null,
    scrivi: async (valore) => {
      scritte = structuredClone(valore);
    },
    mia: async (id) => {
      chieste.push(`mia ${id}`);
      return id === mancante ? null : new Blob([id]);
    },
    diAmico: async (id) => {
      chieste.push(`amico ${id}`);
      return id === mancante ? null : new Blob([id]);
    },
    calcola: async (copertina) => improntaDi(copertinaInventata((await copertina.text()).length)),
    ...(quiete && { quiete }),
  });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-29') });
  chieste = [];
  scritte = null;
  mancante = null;
  return () => vi.useRealTimers();
});
const aggiorna = async (registro: RegistroImpronte, libri: Libro[]) => {
  const giro = registro.aggiorna(libri, 'anna');
  await vi.runAllTimersAsync();
  await giro;
};

describe('impronte conservate', () => {
  it('calcola quelle che mancano, una volta sola, e le ritrova riaprendo', async () => {
    const registro = nuovo();
    await aggiorna(registro, [mio, suo, senza]);
    expect(chieste).toEqual([`mia ${mio.id}`, `amico ${suo.id}`]);
    expect(registro.di(mio)).toBeInstanceOf(Int8Array);
    expect(registro.di(senza)).toBeNull();
    await aggiorna(registro, [mio, suo, senza]);
    const riaperto = nuovo(scritte);
    await aggiorna(riaperto, [mio, suo]);
    expect(chieste).toHaveLength(2);
    expect(riaperto.di(mio)).toEqual(registro.di(mio));
  });

  it('aspetta che la pagina sia ferma prima di ogni calcolo', async () => {
    let ferma = () => {};
    const attese = vi.fn(
      () =>
        new Promise<void>((fatto) => {
          ferma = fatto;
        }),
    );
    const giro = nuovo(null, attese).aggiorna([mio, suo], 'anna');
    await vi.runAllTimersAsync();
    expect(chieste).toEqual([]);
    ferma();
    await vi.runAllTimersAsync();
    expect(chieste).toEqual([`mia ${mio.id}`]);
    ferma();
    await vi.runAllTimersAsync();
    await giro;
    expect(chieste).toHaveLength(2);
    expect(attese).toHaveBeenCalledTimes(2);
  });

  it('se la copertina cambia, quella vecchia non vale più', async () => {
    const registro = nuovo();
    await aggiorna(registro, [mio]);
    const cambiato = modificaLibro(mio, { copertinaDritta: true }, 'anna');
    expect(registro.di(cambiato)).toBeNull();
    await aggiorna(registro, [cambiato]);
    expect(registro.di(cambiato)).not.toBeNull();
  });

  it('di chi non è più un amico non resta nulla', async () => {
    const registro = nuovo();
    await aggiorna(registro, [mio, suo]);
    await aggiorna(registro, [mio]);
    expect(registro.di(suo)).toBeNull();
    expect(Object.keys(scritte as object)).toEqual([mio.id]);
  });

  it('un’immagine che non c’è ancora non blocca le altre, e si richiede più tardi', async () => {
    mancante = mio.id;
    const registro = nuovo();
    await aggiorna(registro, [mio, suo]);
    expect(registro.di(suo)).not.toBeNull();
    await aggiorna(registro, [mio, suo]);
    expect(chieste).toHaveLength(2);
    mancante = null;
    vi.advanceTimersByTime(6 * 60_000);
    await aggiorna(registro, [mio, suo]);
    expect(registro.di(mio)).not.toBeNull();
  });
});
