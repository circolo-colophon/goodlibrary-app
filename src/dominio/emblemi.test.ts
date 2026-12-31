import { describe, expect, it } from 'vitest';
import { creaLettura, creaLibro } from './crea';
import {
  aCaso,
  coloreDi,
  conEmblema,
  descrivi,
  emblemaDi,
  iniziali,
  SIMBOLI,
  simboliLetti,
  TUTTI_GLI_SFONDI,
  TUTTI_I_COLORI,
  TUTTI_I_SIMBOLI,
} from './emblemi';
import { leggi, leggiJson, scriviJson } from './formato';
import type { Stato } from './schemi';

const anna = (altro: object = {}) =>
  leggi('utenti', { schema: 1, login: 'anna', nome: 'Anna', ...altro });
const VOLPE = { simbolo: 'volpe', colore: 'mare', sfondo: 'raggi' } as const;

describe('l’emblema nel profilo', () => {
  it('chi non ha scelto ha le iniziali, sul colore del suo login, e il file non cambia', () => {
    expect(emblemaDi(anna())).toEqual({ simbolo: null, colore: coloreDi('anna'), sfondo: 'unita' });
    expect(scriviJson('utenti', anna())).not.toContain('emblema');
  });

  it('si scrive e si rilegge', () => {
    const scritto = conEmblema(anna(), VOLPE);
    expect(emblemaDi(leggiJson('utenti', scriviJson('utenti', scritto)))).toEqual(VOLPE);
  });

  it.each([
    [
      { ...VOLPE, simbolo: 'drago' },
      { ...VOLPE, simbolo: null },
    ],
    [
      { ...VOLPE, simbolo: 'constructor' },
      { ...VOLPE, simbolo: null },
    ],
    [
      { ...VOLPE, colore: 'fucsia' },
      { simbolo: null, colore: coloreDi('anna'), sfondo: 'raggi' },
    ],
    [
      { ...VOLPE, sfondo: 7 },
      { simbolo: null, colore: 'mare', sfondo: 'unita' },
    ],
    ['volpe', { simbolo: null, colore: coloreDi('anna'), sfondo: 'unita' }],
    [null, { simbolo: null, colore: coloreDi('anna'), sfondo: 'unita' }],
    [[VOLPE], { simbolo: null, colore: coloreDi('anna'), sfondo: 'unita' }],
  ])('un valore sconosciuto non rompe il profilo: %j', (emblema, atteso) => {
    const profilo = anna({ emblema });
    expect(emblemaDi(profilo)).toEqual(atteso);
    // E resta scritto com'era, per la versione che lo conosce.
    expect(leggiJson('utenti', scriviJson('utenti', profilo)).emblema).toEqual(emblema);
  });

  it('cambiando il colore, un simbolo che qui non si conosce resta scritto', () => {
    const profilo = conEmblema(
      anna({ emblema: { ...VOLPE, simbolo: 'drago', cornice: 'tonda' } }),
      {
        colore: 'vino',
      },
    );
    expect(profilo.emblema).toEqual({
      ...VOLPE,
      simbolo: 'drago',
      cornice: 'tonda',
      colore: 'vino',
    });
  });

  it('scegliendo un simbolo lo si vede, anche se prima il colore era sconosciuto', () => {
    const profilo = conEmblema(anna({ emblema: { ...VOLPE, colore: 'fucsia' } }), {
      simbolo: 'gatto',
    });
    expect(emblemaDi(profilo).simbolo).toBe('gatto');
  });
});

it('il colore ricavato dal login è sempre lo stesso, e li usa tutti', () => {
  expect(coloreDi('anna')).toBe(coloreDi('anna'));
  const usati = new Set(Array.from({ length: 200 }, (_, i) => coloreDi(`persona-${i}`)));
  expect(usati.size).toBe(TUTTI_I_COLORI.length);
});

it.each([
  ['Anna', 'A'],
  ['anna verdi', 'AV'],
  ['Anna Maria De Dardi', 'AD'],
  ['Łucja (casa)', 'ŁC'],
  ['Èlia', 'È'],
  ['Marco 2', 'M2'],
  ['🙂', 'X'],
])('le iniziali di «%s» sono %s', (nome, attese) => {
  expect(iniziali(nome, 'xavier')).toBe(attese);
});

describe('le opere lette', () => {
  const letto = (titolo: string, autori: string[], stato: Stato = 'letto', utente = 'anna') => {
    const libro = creaLibro({ titolo, autori }, utente);
    return { libro, lettura: creaLettura({ libroId: libro.id, utente, stato }) };
  };
  const simboli = (...voci: ReturnType<typeof letto>[]) =>
    [
      ...simboliLetti(
        voci.map(({ libro }) => libro),
        voci.map(({ lettura }) => lettura),
        'anna',
      ),
    ].sort();

  it.each([
    ['Moby Dick, o la balena', 'Herman Melville', ['balena']],
    ['MOBY-DICK', 'Melville, Herman', ['balena']],
    ['Odissea', 'Omero', ['cane', 'nave']],
    ['Don Chisciotte della Mancia', 'Miguel de Cervantes Saavedra', ['cavallo', 'mulino']],
    ['Inferno', 'Dante Alighieri', ['monte']],
    ['Alice nel Paese delle Meraviglie', 'Lewis Carroll', ['coniglio', 'orologio']],
    ['I racconti di Pietroburgo', 'Nikolaj Vasil’evič Gogol’', ['cappotto']],
    ['La metamorfosi e altri racconti', 'Franz Kafka', ['scarabeo']],
    ['Il giardino dei ciliegi', 'Anton Čechov', ['ciliegie']],
    ['Favole', 'Jean de La Fontaine', ['gufo']],
    ['Favole', 'Esopo', ['tartaruga', 'volpe']],
    ['Le avventure di Pinocchio', 'Carlo Collodi', ['burattino']],
    ['Se una notte d’inverno un viaggiatore', 'Italo Calvino', ['libro']],
  ])('%s, di %s', (titolo, autore, attesi) => {
    expect(simboli(letto(titolo, [autore]))).toEqual(attesi);
  });

  it('non basta il titolo, né l’autore, né averlo solo iniziato, né che l’abbia letto un altro', () => {
    expect(
      simboli(
        letto('Inferno', ['Dario Bianchi']),
        letto('Le metamorfosi', ['Ovidio']),
        letto('Il corvo e altre poesie', ['Ada Poesio']),
        letto('Le città invisibili', ['Italo Calvino']),
        letto('Favole', []),
        letto('Moby Dick', ['Herman Melville'], 'in-lettura'),
        letto('Amleto', ['William Shakespeare'], 'letto', 'bea'),
      ),
    ).toEqual([]);
  });

  it('ogni opera ha un titolo e un autore già pronti per il confronto', () => {
    for (const { autori, titoli, racconto, nome } of Object.values(SIMBOLI)) {
      expect(autori.length * titoli.length, nome).toBeGreaterThan(0);
      for (const parte of [...autori, ...titoli]) expect(parte).toMatch(/^[a-z0-9]+( [a-z0-9]+)*$/);
      expect(racconto).toMatch(/\.$/);
    }
  });
});

it('a caso cambia sempre il simbolo, e usa solo ciò che c’è negli elenchi', () => {
  for (const caso of [0, 0.3, 0.999]) {
    const nuovo = aCaso(VOLPE, () => caso);
    expect(nuovo.simbolo).not.toBe('volpe');
    expect(TUTTI_I_SIMBOLI).toContain(nuovo.simbolo);
    expect(TUTTI_I_COLORI).toContain(nuovo.colore);
    expect(TUTTI_GLI_SFONDI).toContain(nuovo.sfondo);
  }
  expect(descrivi(VOLPE)).toBe('Volpe, colore Mare, sfondo Raggi');
});
