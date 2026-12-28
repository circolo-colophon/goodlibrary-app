import { describe, expect, it } from 'vitest';
import { gira, INTERO, LATO_MINIMO, type Riquadro, spostaAngolo, zone } from './riquadro';

const vicino = (a: Riquadro | undefined, b: Riquadro) => {
  for (const k of ['x', 'y', 'w', 'h'] as const) expect(a?.[k]).toBeCloseTo(b[k], 6);
};

describe('spostaAngolo', () => {
  it('muove un angolo e lascia fermo quello opposto', () => {
    vicino(spostaAngolo(INTERO, 'alto-sinistra', 0.2, 0.1), { x: 0.2, y: 0.1, w: 0.8, h: 0.9 });
    vicino(spostaAngolo(INTERO, 'basso-destra', -0.2, -0.1), { x: 0, y: 0, w: 0.8, h: 0.9 });
    vicino(spostaAngolo(INTERO, 'alto-destra', -0.2, 0.1), { x: 0, y: 0.1, w: 0.8, h: 0.9 });
  });

  it('non esce dalla foto e non si ribalta', () => {
    vicino(spostaAngolo(INTERO, 'basso-destra', 5, 5), INTERO);
    const minimo = spostaAngolo(INTERO, 'alto-sinistra', 5, 5);
    vicino(minimo, { x: 1 - LATO_MINIMO, y: 1 - LATO_MINIMO, w: LATO_MINIMO, h: LATO_MINIMO });
  });
});

describe('gira', () => {
  it('quattro volte riporta al punto di partenza', () => {
    const r = { x: 0.1, y: 0.2, w: 0.3, h: 0.05 };
    vicino(gira(r), { x: 0.75, y: 0.1, w: 0.05, h: 0.3 });
    vicino(gira(gira(gira(gira(r)))), r);
  });
});

describe('zone', () => {
  const riga = (y: number, x = 0.2, w = 0.5) => ({ x, y, w, h: 0.02 });

  it('unisce le righe vicine e comprende tutto il loro testo', () => {
    const [zona, ...altre] = zone([riga(0.33, 0.1), riga(0.3)]);
    expect(altre).toEqual([]);
    expect(zona?.x).toBeLessThan(0.1);
    expect(zona?.y).toBeLessThan(0.3);
    expect((zona?.x ?? 0) + (zona?.w ?? 0)).toBeGreaterThan(0.7);
    expect((zona?.y ?? 0) + (zona?.h ?? 0)).toBeGreaterThan(0.35);
  });

  it('separa quelle lontane e resta dentro la foto', () => {
    const due = zone([riga(0, 0, 1), riga(0.9)]);
    expect(due).toHaveLength(2);
    expect(due[0]).toMatchObject({ x: 0, y: 0, w: 1 });
    expect(zone([])).toEqual([]);
  });
});
