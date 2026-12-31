import { describe, expect, it } from 'vitest';
import { creaCitazione, creaLettura, creaLibro, creaUtente } from './crea';
import { leggi, scriviJson } from './formato';
import { analizzaPercorso, leggiFile, percorsoCopertina, percorsoDi } from './percorsi';

const libro = creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, null);
const lettura = creaLettura({ libroId: libro.id, utente: 'anna', stato: 'in-lettura' });
const citazione = creaCitazione({ libroId: libro.id, utente: 'anna', testo: 'Sì.', pagina: 3 });

const MALEVOLI = [
  '../segreto-000000',
  '..',
  'verdi/faro-000000',
  'verdi\\faro-000000',
  'Verdi-faro-000000',
  'verdi-faro-000000\n',
  'verdi.faro-000000',
  'verdi--faro-000000',
  '-verdi-000000',
  'verdi%2ffaro-000000',
  'perché-000000',
  '',
  `${'a'.repeat(200)}-000000`,
];

const LOGIN_MALEVOLI = ['..', 'a/b', 'a.b', 'Anna', '-anna', '', 'a'.repeat(40)];

describe('id malevoli', () => {
  it('sono rifiutati nei dati', () => {
    for (const id of MALEVOLI) {
      expect(() => leggi('libri', { ...libro, id }), id).toThrow();
      expect(() => leggi('letture', { ...lettura, id }), id).toThrow();
      expect(() => leggi('letture', { ...lettura, libroId: id }), id).toThrow();
      expect(() => leggi('citazioni', { ...citazione, id }), id).toThrow();
      expect(() => leggi('citazioni', { ...citazione, libroId: id }), id).toThrow();
    }
    for (const login of LOGIN_MALEVOLI) {
      expect(() => leggi('letture', { ...lettura, utente: login }), login).toThrow();
      expect(() => leggi('citazioni', { ...citazione, utente: login }), login).toThrow();
      expect(() => leggi('utenti', { schema: 1, login, nome: 'A' }), login).toThrow();
    }
  });

  it('sono rifiutati nei percorsi', () => {
    for (const id of MALEVOLI) {
      expect(() => percorsoCopertina(id), id).toThrow();
      expect(() => percorsoDi('libri', { ...libro, id }), id).toThrow();
      expect(analizzaPercorso(`libri/${id}.json`), id).toBeNull();
      expect(analizzaPercorso(`letture/anna/${id}.json`), id).toBeNull();
      expect(analizzaPercorso(`citazioni/anna/${id}.json`), id).toBeNull();
    }
    for (const login of LOGIN_MALEVOLI) {
      expect(analizzaPercorso(`letture/${login}/${lettura.id}.json`), login).toBeNull();
      expect(analizzaPercorso(`utenti/${login}.json`), login).toBeNull();
    }
    const altri = ['README.md', 'libri', '/libri/a-000000.json', 'libri/a-000000.jpg'];
    for (const percorso of [...altri, 'altro/a-000000.json', 'libri/a-000000.json/x']) {
      expect(analizzaPercorso(percorso), percorso).toBeNull();
    }
  });
});

it('percorsi e contenuto si corrispondono', () => {
  expect(percorsoDi('libri', libro)).toBe(`libri/${libro.id}.json`);
  expect(percorsoDi('letture', lettura)).toBe(`letture/anna/${lettura.id}.json`);
  expect(percorsoDi('citazioni', citazione)).toBe(`citazioni/anna/${citazione.id}.json`);
  expect(percorsoDi('utenti', creaUtente('Anna'))).toBe('utenti/anna.json');
  expect(analizzaPercorso(percorsoDi('letture', lettura))).toEqual({
    tipo: 'letture',
    utente: 'anna',
    id: lettura.id,
  });
  expect(analizzaPercorso(percorsoCopertina(libro.id))).toEqual({
    tipo: 'copertine',
    id: libro.id,
  });

  const testo = scriviJson('letture', lettura);
  expect(leggiFile('letture', percorsoDi('letture', lettura), testo)).toEqual(lettura);
  // Una lettura di Anna messa nella cartella di Bruno.
  expect(() => leggiFile('letture', `letture/bruno/${lettura.id}.json`, testo)).toThrow();
});
