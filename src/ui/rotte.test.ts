import { describe, expect, it } from 'vitest';
import { ROTTE, rottaDaHash } from './rotte';

describe('rottaDaHash', () => {
  it('senza percorso apre la libreria', () => {
    for (const hash of ['', '#', '#/']) expect(rottaDaHash(hash)).toBe('libri');
  });

  it('riconosce tutte le pagine, anche con la barra finale', () => {
    for (const rotta of ROTTE) {
      expect(rottaDaHash(`#/${rotta}`)).toBe(rotta);
      expect(rottaDaHash(`#/${rotta}/`)).toBe(rotta);
    }
  });

  it('non inventa pagine per indirizzi sconosciuti', () => {
    expect(rottaDaHash('#/inesistente')).toBeNull();
    expect(rottaDaHash('#/libri/qualcosa')).toBeNull();
  });
});
