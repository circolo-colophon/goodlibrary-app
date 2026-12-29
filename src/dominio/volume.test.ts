import { expect, it } from 'vitest';
import { volumeDi } from './volume';

it('riconosce il volume scritto in ogni modo', () => {
  for (const [testo, numero] of [
    ['Il ciclo del sale, vol. 1', 1],
    ['Volume secondo', 2],
    ['Il ciclo del sale. Parte terza', 3],
    ['Primo volume', 1],
    ['TOMO IV', 4],
    ['Libro 12', 12],
  ] as const) {
    expect(volumeDi(testo), testo).toBe(numero);
  }
  expect(volumeDi('Il ciclo del sale II', true)).toBe(2);
  expect(volumeDi('Il ciclo del sale 3', true)).toBe(3);
});

it('non scambia per volumi gli altri numeri e le altre parole', () => {
  for (const testo of ['1984', 'La parte del faro', 'Il libro di sale', 'Vent’anni dopo', '']) {
    expect(volumeDi(testo, true), testo).toBeNull();
  }
  expect(volumeDi('Il ciclo del sale II')).toBeNull();
});
