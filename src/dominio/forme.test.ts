import { describe, expect, it } from 'vitest';
import { CARTONCINI, cartoncinoDi, corpoCartoncino, disponi, dorsoDi, ingombro } from './forme';

const libro = (id: string, pagine: number | null = null, titolo = 'Il faro di carta') => ({
  id,
  titolo,
  pagine,
});
const ID = Array.from({ length: 700 }, (_, i) => `verdi-il-faro-di-carta-${i}-abc123`);

describe('dorsoDi', () => {
  it('le misure restano nei limiti e non cambiano mai per lo stesso libro', () => {
    for (const id of ID) {
      const dorso = dorsoDi(libro(id));
      expect(dorso.larghezza * 16).toBeGreaterThanOrEqual(32);
      expect(dorso.larghezza * 16).toBeLessThanOrEqual(74);
      expect(dorso.altezza * 16).toBeGreaterThanOrEqual(178);
      expect(dorso.altezza * 16).toBeLessThanOrEqual(206);
      expect(dorsoDi(libro(id))).toEqual(dorso);
    }
    // Valori fissati: cambiarli cambierebbe l'aspetto delle librerie di tutti.
    const { larghezza, altezza } = dorsoDi(libro('verdi-il-faro-di-carta-1994-abc123'));
    expect({ larghezza, altezza }).toMatchInlineSnapshot(`
      {
        "altezza": 11.5,
        "larghezza": 3.625,
      }
    `);
  });

  it('più pagine, dorso più spesso, entro i limiti', () => {
    const spessori = [1, 80, 230, 530, 755, 980, 3000].map(
      (p) => dorsoDi(libro('x', p)).larghezza * 16,
    );
    expect(spessori).toEqual([32, 32, 42, 62, 77, 92, 92]);
  });

  it('le pagine cambiano solo lo spessore, non l’altezza', () => {
    for (const id of ID.slice(0, 60)) {
      const { altezza } = dorsoDi(libro(id));
      for (const pagine of [40, 500, 2000]) {
        expect(dorsoDi(libro(id, pagine)).altezza).toBe(altezza);
      }
    }
  });

  it('un titolo corto resta intero, nel corpo più grande', () => {
    expect(dorsoDi(libro('x', 100))).toMatchObject({ righe: ['Il faro di carta'], corpo: 18 / 16 });
  });

  it('un titolo lungo si rimpicciolisce, va a capo e solo alla fine si accorcia', () => {
    const lungo = 'Storia vera e verosimile di un faro costruito interamente con la carta';
    const spesso = dorsoDi(libro('x', 900, lungo));
    expect(spesso.righe.join(' ')).toBe(lungo);
    const sottile = dorsoDi(libro('x', 100, lungo));
    expect(sottile.corpo).toBe(14 / 16);
    expect(sottile.righe.join(' ')).toMatch(/^Storia vera e .*…$/);
  });

  it('le righe stanno sempre nel dorso, anche con una parola interminabile', () => {
    for (const titolo of ['a'.repeat(200), 'Un po’ di tutto '.repeat(20), 'M', '罪と罰']) {
      for (const [i, id] of ID.slice(0, 60).entries()) {
        // Metà senza pagine, metà con spessori diversi fino al più largo.
        const pagine = i % 2 ? i * 20 : null;
        const { righe, corpo, larghezza, altezza } = dorsoDi(libro(id, pagine, titolo));
        expect(righe.length * corpo * 1.02).toBeLessThanOrEqual(larghezza);
        for (const riga of righe) {
          expect(ingombro(riga, 'condensato') * corpo).toBeLessThanOrEqual(altezza - 38 / 16);
        }
      }
    }
  });
});

it('i cartoncini si distribuiscono in modo abbastanza uguale', () => {
  const conti = new Array(CARTONCINI).fill(0);
  for (const id of ID) conti[cartoncinoDi(id)]++;
  for (const conto of conti) expect(conto).toBeGreaterThan(60);
});

it('il titolo del cartoncino si riduce per la parola più lunga e per i titoli lunghi', () => {
  expect(corpoCartoncino('1984', 11, 80)).toBe(11);
  const lunga = 'Precipitevolissimevolmente';
  const corpo = corpoCartoncino(lunga, 11, 80);
  expect(corpo).toBeLessThan(11);
  expect(corpo * ingombro(lunga, 'grottesco')).toBeLessThanOrEqual(80.001);
  expect(corpoCartoncino('Una storia molto lunga '.repeat(8), 11, 80)).toBeLessThan(8);
});

describe('disponi', () => {
  it('riempie una mensola per volta senza perdere né spostare libri', () => {
    expect(disponi([40, 40, 40, 40], 90, 2)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(disponi([], 90, 2)).toEqual([]);
    const larghezze = ID.map((id) => dorsoDi(libro(id)).larghezza);
    const mensole = disponi(larghezze, 20, 0.125);
    expect(mensole.flat()).toEqual(larghezze.map((_, i) => i));
    for (const mensola of mensole) {
      const somma = mensola.reduce((t, i) => t + (larghezze[i] ?? 0) + 0.125, 0);
      expect(somma).toBeLessThanOrEqual(20);
    }
  });

  it('un dorso più largo della mensola sta comunque da solo', () => {
    expect(disponi([50, 50], 40, 2)).toEqual([[0], [1]]);
  });
});
