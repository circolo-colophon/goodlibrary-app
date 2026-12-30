import { describe, expect, it, vi } from 'vitest';
import type { EsitoLettura } from '../../ocr/lettore';
import type { Rotazione } from '../../ocr/prepara';
import { versoLetto } from './proponi';

const copertina = async () => new Blob(['copertina']);
const esito = (rotazione: Rotazione, credibile: number): EsitoLettura => ({
  righe: [],
  rotazione,
  tentativi: [
    { rotazione: 180, credibile: 3 },
    { rotazione, credibile },
  ],
  ms: 1,
  avvio: null,
});

describe('verso di una copertina coricata', () => {
  it('è quello in cui si legge il testo, se ce n’è abbastanza', async () => {
    expect(await versoLetto(copertina, { leggi: async () => esito(90, 60) })).toBe(90);
    expect(await versoLetto(copertina, { leggi: async () => esito(270, 60) })).toBe(270);
    // Un libro più largo che alto, fotografato dritto.
    expect(await versoLetto(copertina, { leggi: async () => esito(0, 60) })).toBe(0);
    expect(await versoLetto(copertina, { leggi: async () => esito(90, 8) })).toBeNull();
  });

  it('non si sa se il motore si rompe o ci mette troppo, e allora la lettura si ferma', async () => {
    const rotto = vi.fn().mockRejectedValue(new Error('rotto'));
    expect(await versoLetto(copertina, { leggi: rotto })).toBeNull();
    let segnale: AbortSignal | undefined;
    const lento = (_: Blob, opzioni: { segnale?: AbortSignal | undefined } = {}) => {
      segnale = opzioni.segnale;
      return new Promise<EsitoLettura>(() => {});
    };
    expect(await versoLetto(copertina, { leggi: lento }, 5)).toBeNull();
    expect(segnale?.aborted).toBe(true);
  });
});
