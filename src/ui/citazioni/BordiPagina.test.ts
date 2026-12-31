import { expect, it } from 'vitest';
import { spostaLato } from './BordiPagina';

const BORDI = { sinistra: [0.2, 0.25, 0.3], destra: [0.8, 0.85, 0.9] };
const vicini = (valori: number[]) => valori.map((valore) => expect.closeTo(valore));

it('la presa di mezzo sposta tutto il lato, quelle in fondo lo inclinano', () => {
  expect(spostaLato(BORDI, 'sinistra', 'mezzo', 0.1)).toEqual({
    ...BORDI,
    sinistra: vicini([0.3, 0.35, 0.4]),
  });
  expect(spostaLato(BORDI, 'destra', 'alto', -0.1).destra).toEqual(vicini([0.7, 0.8, 0.9]));
  expect(spostaLato(BORDI, 'destra', 'basso', -0.1).destra).toEqual(vicini([0.8, 0.8, 0.8]));
});

it('un lato non scavalca l’altro e non esce dalla foto', () => {
  expect(spostaLato(BORDI, 'sinistra', 'mezzo', 0.9).sinistra).toEqual(vicini([0.7, 0.75, 0.8]));
  expect(spostaLato(BORDI, 'destra', 'mezzo', 0.9).destra).toEqual([1, 1, 1]);
});
