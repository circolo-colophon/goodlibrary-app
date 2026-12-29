import { describe, expect, it } from 'vitest';
import { nuovoIdLibro } from '../dominio/id';
import { indirizzoLibro, posizioneDaHash, ROTTE } from './rotte';

describe('posizioneDaHash', () => {
  it('senza percorso apre la libreria', () => {
    for (const hash of ['', '#', '#/']) expect(posizioneDaHash(hash).rotta).toBe('libri');
  });

  it('riconosce tutte le pagine, anche con la barra finale', () => {
    for (const rotta of ROTTE) {
      expect(posizioneDaHash(`#/${rotta}`)).toEqual({ rotta, libroId: null });
      expect(posizioneDaHash(`#/${rotta}/`).rotta).toBe(rotta);
    }
  });

  it('riconosce la scheda di un libro', () => {
    const id = nuovoIdLibro({ titolo: 'Il faro di carta' });
    expect(posizioneDaHash(indirizzoLibro(id))).toEqual({ rotta: 'libro', libroId: id });
  });

  it('non inventa pagine per indirizzi sconosciuti', () => {
    for (const hash of ['#/inesistente', '#/libri/qualcosa', '#/libri/../amici', '#/libro']) {
      expect(posizioneDaHash(hash)).toEqual({ rotta: null, libroId: null });
    }
  });
});
