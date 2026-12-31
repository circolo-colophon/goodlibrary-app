import { describe, expect, it } from 'vitest';
import { creaLettura, creaLibro } from './crea';
import {
  anniDaGuardare,
  contaPerAnno,
  type Finita,
  lettureFinite,
  perAnnoEMese,
  primeParole,
  statistiche,
} from './diario';
import type { Lettura, Libro } from './schemi';

const libro = (titolo: string, campi: Partial<Libro> = {}) =>
  creaLibro({ titolo, ...campi }, 'anna');
let n = 0;
const lettura = (di: Libro, campi: Partial<Lettura> = {}, utente = 'anna') =>
  creaLettura(
    { libroId: di.id, utente, stato: 'letto', ...campi },
    new Date(Date.UTC(2026, 0, 1) + 60_000 * n++),
  );
const inBreve = (finite: Finita[]) =>
  finite.map((f) => `${f.libro.titolo} ${f.lettura.fine}${f.rilettura ? ' di nuovo' : ''}`);

const faro = libro('Faro', { autori: ['Anna Verdi'], editore: 'Il Pontile', pagine: 300 });
const mare = libro('Mare', { autori: ['Šárka Dvořák', 'Anna Verdi'], editore: 'Il pontile' });
const neve = libro('Neve', { autori: ['Ada Moro'], pagine: 1200, generi: ['Romanzo'] });
const sale = libro('Sale', { generi: ['romanzo', 'Viaggi'] });
const LIBRI = [faro, mare, neve, sale];
const LETTURE = [
  lettura(faro, { fine: '2024-05-03', voto: 4 }),
  lettura(faro, { fine: '2026-03-10', voto: 5 }), // rilettura
  lettura(faro, { stato: 'in-lettura', inizio: '2026-12-01' }),
  lettura(mare, { fine: '2026', voto: 2.5 }),
  lettura(neve, { fine: '2026-03' }),
  lettura(neve, { stato: 'abbandonato', fine: '2026-02-01', voto: 1 }),
  lettura(sale, { fine: null }),
  lettura(sale, { stato: 'da-leggere' }),
  lettura(mare, { fine: '2026-04-01', voto: 3 }, 'bea'),
  lettura(libro('Non più in libreria'), { fine: '2026-04-01' }),
];
const finite = lettureFinite(LIBRI, LETTURE, 'anna');
const del = (anno: string) => finite.filter((f) => f.lettura.fine?.startsWith(anno));

describe('lettureFinite', () => {
  it('solo le mie finite, dalla più recente, con le date parziali dopo quelle precise', () => {
    expect(inBreve(finite)).toEqual([
      'Faro 2026-03-10 di nuovo',
      'Neve 2026-03',
      'Mare 2026',
      'Faro 2024-05-03',
      'Sale null',
    ]);
    expect(lettureFinite(LIBRI, LETTURE, null)).toEqual([]);
  });

  it('una lettura precedente abbandonata non rende la successiva una rilettura', () => {
    const letture = [
      lettura(mare, { stato: 'abbandonato', fine: '2020' }),
      lettura(mare, { fine: '2021' }),
    ];
    expect(inBreve(lettureFinite(LIBRI, letture, 'anna'))).toEqual(['Mare 2021']);
  });
});

it('perAnnoEMese mette in fondo all’anno chi non ha il mese, e a parte chi non ha data', () => {
  const gruppi = perAnnoEMese(finite).map(({ anno, mesi }) => [
    anno,
    mesi.map(({ mese, finite: sue }) => [mese, sue.length]),
  ]);
  expect(gruppi).toEqual([
    [
      2026,
      [
        [2, 2],
        [null, 1],
      ],
    ],
    [2024, [[4, 1]]],
    [null, [[null, 1]]],
  ]);
  expect([...contaPerAnno(finite)]).toEqual([
    [2026, 3],
    [2024, 1],
    [null, 1],
  ]);
});

it('anniDaGuardare: quello in corso c’è sempre, e gli altri una volta sola', () => {
  expect(anniDaGuardare([], 2027)).toEqual([2027]);
  expect(anniDaGuardare(finite, 2027)).toEqual([2027, 2026, 2024]);
  expect(anniDaGuardare(finite, 2026, [2025, 2026])).toEqual([2026, 2025, 2024]);
});

describe('statistiche', () => {
  it('una data parziale conta nell’anno e non in un mese; gli abbandonati mai', () => {
    const s = statistiche(del('2026'));
    expect(s).toMatchObject({ letti: 3, riletture: 1, senzaMese: 1, conVoto: 2, votoMedio: 3.75 });
    expect(s.mesi).toEqual([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(s).toMatchObject({ pagine: 1500, senzaPagine: 1 });
  });

  it('chi è più letto, unendo le grafie dello stesso nome', () => {
    const s = statistiche(finite);
    expect(s.autori).toEqual({
      primi: [
        { nome: 'Anna Verdi', quanti: 3 },
        { nome: 'Ada Moro', quanti: 1 },
        { nome: 'Šárka Dvořák', quanti: 1 },
      ],
      altri: 0,
    });
    expect(s.editori.primi).toEqual([{ nome: 'Il Pontile', quanti: 3 }]);
    expect(s.generi.primi[0]).toMatchObject({ quanti: 2 });
    const tanti = 'abcdefg'.split('').map((autore) => {
      const l = libro(autore, { autori: [autore] });
      return { libro: l, lettura: lettura(l), rilettura: false };
    });
    expect(statistiche(tanti).autori).toMatchObject({ primi: { length: 5 }, altri: 2 });
  });

  it('senza letture non inventa medie', () => {
    expect(statistiche([])).toMatchObject({ letti: 0, votoMedio: null, pagine: 0 });
  });
});

it('primeParole taglia tra le parole e toglie gli a capo', () => {
  expect(primeParole(' Bello.\n\nDavvero. ')).toBe('Bello. Davvero.');
  expect(primeParole('Il faro, la neve e il mare', 10)).toBe('Il faro…');
  expect(primeParole('🙂'.repeat(100), 11)).toMatch(/^🙂+…$/u);
});
