import { describe, expect, it } from 'vitest';
import {
  ALTA,
  improntaDaTesto,
  improntaDi,
  improntaInTesto,
  impronteDi,
  LARGA,
  somiglianzaImpronte,
} from './impronta';
import { copertinaInventata, rifotografata } from './improntaFinta';

const una = copertinaInventata(1);

describe('impronta di una copertina', () => {
  it('la stessa foto somiglia del tutto a sé stessa', () => {
    expect(somiglianzaImpronte(impronteDi(una, true), improntaDi(una))).toBeGreaterThan(0.97);
  });

  it('regge luce, colore della lampada, piccole rotazioni e ritagli diversi', () => {
    const prove = {
      buia: { luce: [0.5, 0.5, 0.5] },
      calda: { luce: [1.1, 1, 0.8] },
      ruotata: { gradi: 3 },
      stretta: { scala: 0.95, dx: 0.02 },
      insieme: { gradi: -2, scala: 1.04, luce: [0.7, 0.65, 0.55] },
    } as const;
    for (const [nome, come] of Object.entries(prove)) {
      const simile = somiglianzaImpronte(
        impronteDi(rifotografata(una, come), true),
        improntaDi(una),
      );
      expect(simile, nome).toBeGreaterThan(0.6);
    }
  });

  it('trova il libro anche in mezzo al tavolo, se i bordi non si sono visti', () => {
    const lontana = rifotografata(una, { scala: 1.25, gradi: 3 });
    const con = (ritagliata: boolean) =>
      somiglianzaImpronte(impronteDi(lontana, ritagliata), improntaDi(una));
    expect(con(false)).toBeGreaterThan(con(true));
    expect(con(false)).toBeGreaterThan(0.6);
  });

  it('tra molte copertine, quella rifotografata somiglia di più alla sua', () => {
    const tutte = Array.from({ length: 30 }, (_, i) => copertinaInventata(i + 50));
    const impronte = tutte.map(improntaDi);
    const altre: number[] = [];
    for (const [i, copertina] of tutte.entries()) {
      const foto = impronteDi(rifotografata(copertina, { gradi: 2, luce: [0.8, 0.8, 0.7] }), true);
      const simili = impronte.map((impronta) => somiglianzaImpronte(foto, impronta));
      expect(simili.indexOf(Math.max(...simili))).toBe(i);
      altre.push(...simili.filter((_, j) => j !== i));
    }
    expect(altre.toSorted((a, b) => a - b)[altre.length >> 1]).toBeLessThan(0.4);
  });

  it('una copertina tutta uguale non somiglia a un’altra tutta uguale', () => {
    const piatta = (v: number) => ({
      dati: new Uint8ClampedArray(LARGA * ALTA * 4).fill(v),
      larghezza: LARGA,
      altezza: ALTA,
    });
    expect(somiglianzaImpronte(impronteDi(piatta(200), true), improntaDi(piatta(90)))).toBeLessThan(
      0.1,
    );
  });

  it('si conserva come testo, e un testo di un’altra versione si scarta', () => {
    const impronta = improntaDi(una);
    expect(improntaDaTesto(improntaInTesto(impronta))).toEqual(impronta);
    expect(improntaDaTesto('AAAA')).toBeNull();
    expect(improntaDaTesto('non è base64!')).toBeNull();
  });
});
