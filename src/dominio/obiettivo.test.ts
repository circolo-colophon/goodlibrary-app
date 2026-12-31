import { describe, expect, it } from 'vitest';
import { leggi, scriviJson } from './formato';
import {
  aChePunto,
  anniConObiettivo,
  annoDaFissare,
  conObiettivo,
  fondiObiettivi,
  obiettivoDi,
  obiettivoScritto,
} from './obiettivo';

const con = (obiettivi?: unknown) =>
  leggi('utenti', {
    schema: 1,
    login: 'anna',
    nome: 'Anna',
    ...(obiettivi !== undefined && { obiettivi }),
  });

describe('leggere e scrivere', () => {
  it('un numero per ogni anno; tolto l’ultimo, il profilo torna com’era', () => {
    const due = conObiettivo(conObiettivo(con(), 2026, 24), 2027, 12);
    expect(due.obiettivi).toEqual({ '2026': 24, '2027': 12 });
    expect(anniConObiettivo(due)).toEqual([2026, 2027]);
    const uno = conObiettivo(due, 2026, null);
    expect([obiettivoDi(uno, 2026), obiettivoDi(uno, 2027)]).toEqual([null, 12]);
    expect(scriviJson('utenti', conObiettivo(uno, 2027, null))).toBe(scriviJson('utenti', con()));
  });

  it.each([0, 366, 2.5, -1, Number.NaN])('%s non si può scrivere', (quanti) => {
    expect(() => conObiettivo(con(), 2027, quanti)).toThrow('da 1 a 365');
  });

  it.each([24, 'molti', null, true, [24], { '2027': 'molti' }, { '2027': 400 }, { '2027': null }])(
    'un valore strano (%j) non rende illeggibile il profilo, e non conta',
    (strano) => {
      const utente = con(strano);
      expect(utente.nome).toBe('Anna');
      expect(obiettivoDi(utente, 2027)).toBeNull();
      expect(anniConObiettivo(utente)).toEqual([]);
      expect(JSON.parse(scriviJson('utenti', utente)).obiettivi).toEqual(strano);
      expect(obiettivoDi(conObiettivo(utente, 2027, 10), 2027)).toBe(10);
    },
  );

  it('cambiando un anno si conserva ciò che degli altri non si sa leggere', () => {
    const utente = con({ '2025': { libri: 3 }, prossimo: 5, '2026': 24 });
    expect(conObiettivo(utente, 2026, 30).obiettivi).toEqual({
      '2025': { libri: 3 },
      prossimo: 5,
      '2026': 30,
    });
    expect(anniConObiettivo(utente)).toEqual([2026]);
  });

  it('ciò che si scrive nella casella', () => {
    expect(['1', ' 24 ', '365', '007'].map(obiettivoScritto)).toEqual([1, 24, 365, 7]);
    for (const no of ['', '0', '366', '2,5', '-3', 'dieci', '1e2']) {
      expect(obiettivoScritto(no), no).toBeNull();
    }
  });
});

it.each([
  ['2026-01-01', 2026],
  ['2026-12-14', 2026],
  ['2026-12-15', 2027],
  ['2026-12-31', 2027],
  ['2027-01-01', 2027],
])('il %s si fissa l’obiettivo del %i', (oggi, anno) => {
  expect(annoDaFissare(oggi)).toBe(anno);
});

describe('fusione', () => {
  const casi: [nome: string, base: unknown, locale: unknown, remoto: unknown, esito: unknown][] = [
    ['anni diversi: entrambi', undefined, { 2026: 24 }, { 2027: 12 }, { 2026: 24, 2027: 12 }],
    ['cambiato solo altrove', { 2026: 24 }, { 2026: 24 }, { 2026: 30 }, { 2026: 30 }],
    ['cambiato solo qui', { 2026: 24 }, { 2026: 30 }, { 2026: 24 }, { 2026: 30 }],
    ['lo stesso anno: resta quello di qui', { 2026: 1 }, { 2026: 2 }, { 2026: 3 }, { 2026: 2 }],
    ['tolto altrove', { 2026: 24 }, { 2026: 24 }, undefined, undefined],
    [
      'tolto qui, un altro anno altrove',
      { 2026: 24 },
      undefined,
      { 2026: 24, 2027: 9 },
      { 2027: 9 },
    ],
    ['tolto qui, cambiato altrove: vale qui', { 2026: 24 }, undefined, { 2026: 30 }, undefined],
    ['un formato sconosciuto altrove, qui niente di nuovo', { 2026: 1 }, { 2026: 1 }, 'x', 'x'],
    ['un formato sconosciuto altrove, qui un cambio', { 2026: 1 }, { 2026: 2 }, 'x', { 2026: 2 }],
  ];
  it.each(casi)('%s', (_, base, locale, remoto, esito) => {
    expect(fondiObiettivi(base, locale, remoto)).toEqual(esito);
  });
});

it('a che punto si è, senza giudizi', () => {
  expect(
    [
      [0, 24],
      [7, 24],
      [0, 1],
      [24, 24],
      [1, 1],
      [26, 24],
    ].map(([letti = 0, obiettivo = 0]) => aChePunto(letti, obiettivo)),
  ).toEqual([
    '0 di 24 libri',
    '7 di 24 libri',
    '0 di 1 libro',
    'Obiettivo raggiunto: 24 libri',
    'Obiettivo raggiunto: 1 libro',
    '26 libri, 2 più dell’obiettivo',
  ]);
});
