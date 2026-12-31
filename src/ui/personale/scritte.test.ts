import { describe, expect, it } from 'vitest';
import { disponiNome, lungoIlCerchio } from './scritte';

/** Ogni lettera è larga metà della sua altezza. */
const misura = (testo: string) => testo.length * 0.5;
const largo = ({ righe, corpo }: { righe: string[]; corpo: number }) =>
  Math.max(...righe.map(misura)) * corpo;

describe('il nome su un ex libris', () => {
  it('se è corto sta su una riga, grande', () => {
    expect(disponiNome('Anna', 230, 40, misura)).toEqual({ righe: ['Anna'], corpo: 40 });
  });

  it('se è lungo va su due righe, divise dove vengono più grandi', () => {
    const lungo = disponiNome('Maria Giovanna Bellinzona Ventimiglia', 230, 40, misura);
    expect(lungo.righe).toEqual(['Maria Giovanna', 'Bellinzona Ventimiglia']);
    expect(lungo.corpo).toBeGreaterThan(18);
  });

  it('non esce mai dal suo posto, nemmeno una parola sola o un nome vuoto', () => {
    for (const nome of [
      '',
      'A',
      'Wolfeschlegelsteinhausenbergerdorffwelch',
      'A B',
      ' Anna  Verdi ',
    ]) {
      const nomi = disponiNome(nome, 230, 40, misura);
      expect(largo(nomi), nome).toBeLessThanOrEqual(230.001);
      expect(nomi.corpo).toBeLessThanOrEqual(40);
      expect(nomi.righe.join(' ')).toBe(nome.trim().replace(/\s+/g, ' '));
    }
  });
});

describe('le lettere lungo il cerchio', () => {
  const cerchio = { raggio: 121, ampiezza: 140, massimo: 28 };

  it('sono centrate, in ordine, e in basso girano al contrario', () => {
    const sopra = lungoIlCerchio('Bea', { ...cerchio, inBasso: false }, misura);
    const sotto = lungoIlCerchio('Bea', { ...cerchio, inBasso: true }, misura);
    expect(sopra.lettere.map(({ lettera }) => lettera)).toEqual(['B', 'e', 'a']);
    const gradi = sopra.lettere.map((l) => l.gradi);
    expect(gradi[1]).toBeCloseTo(0);
    expect(gradi[0]).toBeCloseTo(-(gradi[2] ?? 0));
    expect(gradi[0]).toBeLessThan(0);
    expect(sotto.lettere[0]?.gradi).toBeCloseTo(-(gradi[0] ?? 0));
  });

  it('un nome lungo si rimpicciolisce e resta nella sua parte', () => {
    const { lettere, corpo } = lungoIlCerchio(
      'x'.repeat(40),
      { ...cerchio, inBasso: true },
      misura,
    );
    expect(corpo).toBeGreaterThan(9);
    expect(Math.max(...lettere.map(({ gradi }) => Math.abs(gradi)))).toBeLessThan(70);
  });
});
