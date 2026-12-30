import { describe, expect, it } from 'vitest';
import { nuovoIdLibro } from '../dominio/id';
import { indirizzoAmico, indirizzoLibro, posizioneDaHash, ROTTE } from './rotte';

describe('posizioneDaHash', () => {
  it('senza percorso apre la libreria', () => {
    for (const hash of ['', '#', '#/']) expect(posizioneDaHash(hash).rotta).toBe('libri');
  });

  it('riconosce tutte le pagine, anche con la barra finale', () => {
    for (const rotta of ROTTE) {
      expect(posizioneDaHash(`#/${rotta}`)).toEqual({ rotta, libroId: null, utente: null });
      expect(posizioneDaHash(`#/${rotta}/`).rotta).toBe(rotta);
    }
  });

  it('nel sito pubblicato le pagine di prova non esistono', () => {
    const pubblicate = ROTTE.filter((rotta) => posizioneDaHash(`#/${rotta}`, false).rotta);
    expect(ROTTE.filter((rotta) => !pubblicate.includes(rotta))).toEqual([
      'prova-sync',
      'prova-libreria',
    ]);
  });

  it('riconosce la scheda di un libro', () => {
    const id = nuovoIdLibro({ titolo: 'Il faro di carta' });
    expect(posizioneDaHash(indirizzoLibro(id))).toEqual({
      rotta: 'libro',
      libroId: id,
      utente: null,
    });
  });

  it('riconosce la pagina per completare un libro, e solo quella', () => {
    const id = nuovoIdLibro({ titolo: 'Il faro di carta' });
    expect(posizioneDaHash(`${indirizzoLibro(id)}/completa`)).toMatchObject({
      rotta: 'completa',
      libroId: id,
    });
    for (const dopo of ['/altro', '/completa/ancora', '//']) {
      expect(posizioneDaHash(`${indirizzoLibro(id)}${dopo}x`).rotta).toBeNull();
    }
  });

  it('riconosce la pagina di un amico', () => {
    expect(posizioneDaHash(indirizzoAmico('bea-2'))).toEqual({
      rotta: 'amico',
      libroId: null,
      utente: 'bea-2',
    });
  });

  it('non inventa pagine per indirizzi sconosciuti', () => {
    for (const hash of [
      '#/inesistente',
      '#/libri/qualcosa',
      '#/libri/../amici',
      '#/libro',
      '#/amico',
      '#/amici/a b',
    ]) {
      expect(posizioneDaHash(hash)).toEqual({ rotta: null, libroId: null, utente: null });
    }
  });
});
