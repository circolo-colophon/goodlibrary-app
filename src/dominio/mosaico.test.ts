import { describe, expect, it } from 'vitest';
import { sorte } from './forme';
import { type DaDisporre, disponiMosaico, FORMATI, inFile, type Tessera } from './mosaico';

/** Copertine inventate, larghe tra 0,6 e 0,8 dell'altezza; una ogni tanto è quasi quadrata. */
const copertine = (quante: number, altezza = 600): DaDisporre[] =>
  Array.from({ length: quante }, (_, i) => ({
    id: `libro-${i}`,
    altezza,
    larghezza: Math.round(altezza * (i % 17 === 5 ? 0.95 : 0.6 + 0.2 * sorte(`r${i}`))),
  }));

/** Il posto che resta sotto il titolo, nei due formati. */
const AREE = Object.values(FORMATI).map(({ larghezza, altezza, sopra, sotto, lato }) => ({
  larghezza: larghezza - 2 * lato,
  altezza: altezza - sopra - sotto - 210,
}));
const QUANTI = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 20, 30, 45, 60, 100, 150, 250];
const CASI = QUANTI.flatMap((n) => AREE.map((area) => [n, area.altezza, area] as const));

const vicino = (a: number, b: number) => Math.abs(a - b) < 0.01;
const destra = (t: Tessera) => t.x + t.larghezza;
const sotto = (t: Tessera) => t.y + t.altezza;

/** Le tessere con lo stesso bordo in alto, senza la grande, da sinistra. */
function file([, ...altre]: Tessera[], grande: Tessera): Tessera[][] {
  const perY = new Map<string, Tessera[]>();
  for (const t of altre) {
    // Accanto alla grande una fila può cominciare alla stessa altezza di nessun'altra.
    const chiave = t.y.toFixed(2);
    perY.set(chiave, [...(perY.get(chiave) ?? []), t]);
  }
  return [...perY.values()]
    .map((fila) => fila.sort((a, b) => a.x - b.x))
    .sort((a, b) => (a[0]?.y ?? 0) - (b[0]?.y ?? 0))
    .filter((fila) => fila[0] !== grande);
}

describe.each(CASI)('%i libri in un’area alta %i', (n, _, area) => {
  const date = copertine(n);
  const mosaico = disponiMosaico(date, area);
  const { spazio } = mosaico;
  const tessere = [...mosaico.tessere].sort((a, b) =>
    a.id === 'libro-0' ? -1 : b.id === 'libro-0' ? 1 : 0,
  );
  const grande = tessere[0] as Tessera;

  it('ci sono tutti, interi, senza deformarli né ingrandirli', () => {
    expect(tessere.map(({ id }) => id).sort()).toEqual(date.map(({ id }) => id).sort());
    for (const t of tessere) {
      const vera = date.find(({ id }) => id === t.id) as DaDisporre;
      expect(t.larghezza / t.altezza).toBeCloseTo(vera.larghezza / vera.altezza, 6);
      expect(t.altezza).toBeLessThanOrEqual(vera.altezza + 0.01);
      expect(t.x).toBeGreaterThanOrEqual(-0.01);
      expect(t.y).toBeGreaterThanOrEqual(-0.01);
      expect(destra(t)).toBeLessThanOrEqual(mosaico.larghezza + 0.01);
      expect(sotto(t)).toBeLessThanOrEqual(mosaico.altezza + 0.01);
    }
    expect(mosaico.larghezza).toBeLessThanOrEqual(area.larghezza);
    expect(mosaico.altezza).toBeLessThanOrEqual(area.altezza + 0.01);
  });

  it('nessuno è sopra un altro, e lo spazio non è mai meno di quello giusto', () => {
    for (const [i, a] of tessere.entries()) {
      for (const b of tessere.slice(i + 1)) {
        const orizzontale = Math.max(b.x - destra(a), a.x - destra(b));
        const verticale = Math.max(b.y - sotto(a), a.y - sotto(b));
        expect(Math.max(orizzontale, verticale)).toBeGreaterThanOrEqual(spazio - 0.01);
      }
    }
  });

  it('la preferita è la più grande, di molto', () => {
    for (const t of tessere.slice(1)) {
      expect(t.larghezza * t.altezza).toBeLessThan(grande.larghezza * grande.altezza * 0.62);
    }
  });

  if (n > 2) {
    it('file piene da un bordo all’altro, a distanze uguali; solo l’ultima può essere al centro', () => {
      const tutte = file(tessere, grande);
      tutte.forEach((fila, i) => {
        const accanto = (fila[0]?.y ?? 0) < sotto(grande);
        const inizio = accanto ? destra(grande) + spazio : 0;
        for (const [k, t] of fila.slice(1).entries()) {
          expect(vicino(t.x - destra(fila[k] as Tessera), spazio)).toBe(true);
        }
        const [prima, ultima] = [fila[0] as Tessera, fila.at(-1) as Tessera];
        const [vuotoPrima, vuotoDopo] = [prima.x - inizio, mosaico.larghezza - destra(ultima)];
        expect(vuotoPrima).toBeCloseTo(vuotoDopo, 4);
        if (i < tutte.length - 1) expect(vuotoPrima).toBeCloseTo(0, 4);
        const seguente = tutte[i + 1]?.[0];
        if (seguente) expect(seguente.y - sotto(prima)).toBeCloseTo(spazio, 4);
      });
      // Le file accanto finiscono dove finisce la grande.
      const accanto = tutte.filter((fila) => (fila[0]?.y ?? 0) < sotto(grande));
      expect(sotto(accanto.at(-1)?.[0] as Tessera)).toBeCloseTo(sotto(grande), 4);
    });

    it('le piccole sono alte quasi uguali', () => {
      const altezze = tessere.slice(1).map(({ altezza }) => altezza);
      expect(Math.max(...altezze) / Math.min(...altezze)).toBeLessThan(1.45);
    });
  }

  if (n >= 12) {
    it('occupa quasi tutta l’area', () => {
      const coperto = tessere.reduce((somma, t) => somma + t.larghezza * t.altezza, 0);
      expect(coperto / (area.larghezza * area.altezza)).toBeGreaterThan(0.55);
    });
  }
});

describe('casi difficili', () => {
  const area = AREE[0] as (typeof AREE)[number];

  it('nessun libro', () => {
    expect(disponiMosaico([], area).tessere).toEqual([]);
  });

  it('una copertina molto piccola non rimpicciolisce le altre', () => {
    const date = copertine(12);
    const normale = disponiMosaico(date, area);
    const conPiccola = disponiMosaico(
      date.map((una, i) => (i === 4 ? { ...una, larghezza: 66, altezza: 100 } : una)),
      area,
    );
    expect(conPiccola.larghezza * conPiccola.altezza).toBeGreaterThan(
      normale.larghezza * normale.altezza * 0.8,
    );
  });

  it('libri coricati o molto stretti restano interi', () => {
    const date = copertine(20).map((una, i) =>
      i % 5 === 3 ? { ...una, larghezza: i % 2 ? 900 : 200 } : una,
    );
    const { tessere, altezza, larghezza } = disponiMosaico(date, area);
    expect(tessere).toHaveLength(20);
    expect(larghezza).toBeLessThanOrEqual(area.larghezza);
    expect(altezza).toBeLessThanOrEqual(area.altezza + 0.01);
  });

  it('la stessa scelta dà sempre lo stesso mosaico', () => {
    expect(disponiMosaico(copertine(30), area)).toEqual(disponiMosaico(copertine(30), area));
  });

  it('una fila non resta mai vuota', () => {
    const voci = [3, 0.1, 0.1, 0.1].map((rapporto) => ({ rapporto }));
    for (const quante of [1, 2, 3, 4]) {
      const divise = inFile(voci, quante);
      expect(divise).toHaveLength(quante);
      expect(divise.every((fila) => fila.length > 0)).toBe(true);
      expect(divise.flat()).toEqual(voci);
    }
  });
});
