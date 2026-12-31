import { describe, expect, it } from 'vitest';
import { creaLibro, modificaLibro } from './crea';
import { impedimento, leggiNumeri, numeroScritto } from './numeriPagina';

const OGGI = new Date('2027-01-10T10:00:00Z');
const libro = creaLibro({ titolo: 'Il faro' }, 'anna', new Date('2027-01-01T10:00:00Z'));
const voce = {
  id: libro.id,
  titolo: 'Il faro',
  modificatoIl: libro.modificatoIl,
  pagine: 120,
  sicuro: true,
  alternative: [],
  nota: null,
};
const file = {
  formato: 'goodlibrary-numeri-di-pagina',
  versione: 1,
  di: 'anna',
  copiaDel: '2027-01-09T10:00:00.000Z',
  libri: [voce],
};
const prova = (dati: unknown) => () => leggiNumeri(JSON.stringify(dati), 'anna', OGGI);

describe('leggiNumeri', () => {
  it('legge un file giusto', () => {
    expect(prova(file)().libri).toEqual([voce]);
  });

  it('rifiuta un file sbagliato', () => {
    const sbagliato = 'non è un file di numeri di pagina';
    expect(() => leggiNumeri('ciao', 'anna', OGGI)).toThrow(sbagliato);
    expect(prova(null)).toThrow(sbagliato);
    expect(prova({ ...file, formato: 'altro' })).toThrow(sbagliato);
    expect(prova({ ...file, libri: [voce, voce] })).toThrow(sbagliato);
    for (const pagine of [0, -3, 1.5, '120', 100_000, null]) {
      expect(prova({ ...file, libri: [{ ...voce, pagine }] })).toThrow(sbagliato);
    }
  });

  it('rifiuta quello di un’altra persona, vecchio, o di una versione futura', () => {
    expect(prova({ ...file, di: 'bea' })).toThrow('di un’altra persona');
    expect(() => leggiNumeri(JSON.stringify(file), null, OGGI)).toThrow('di un’altra persona');
    expect(prova({ ...file, copiaDel: '2026-12-01T10:00:00.000Z' })).toThrow('più di 30 giorni');
    expect(prova({ formato: file.formato, versione: 2 })).toThrow('aggiorna l’app');
  });
});

describe('impedimento', () => {
  it('lascia scrivere solo in un libro mio, com’era nella copia e senza numero', () => {
    const cambia = (campi: object) => modificaLibro(libro, campi, 'anna', OGGI);
    expect(impedimento(libro, voce, 'anna')).toBeNull();
    expect(impedimento(null, voce, 'anna')).toBe('assente');
    expect(impedimento({ ...libro, creatoDa: 'bea' }, voce, 'anna')).toBe('assente');
    expect(impedimento(cambia({ titolo: 'Il faro nuovo' }), voce, 'anna')).toBe('cambiato');
    expect(impedimento(cambia({ pagine: 7 }), voce, 'anna')).toBe('pieno');
  });
});

it('numeroScritto accetta solo numeri interi, da 1 a 99999', () => {
  expect(['120', ' 7 ', '99999'].map(numeroScritto)).toEqual([120, 7, 99_999]);
  expect(['', '0', '-1', '1,5', '1e3', '100000', 'XII'].map(numeroScritto)).toEqual(
    Array(7).fill(null),
  );
});
