import { describe, expect, it } from 'vitest';
import {
  anniConLibri,
  annoDaProporre,
  cambiaRicordo,
  daProporre,
  libriDellAnno,
  NESSUN_RICORDO,
  pagineDi,
  preferitoDi,
  type RicordoAnno,
  ricordoDi,
  SCHEMA_RICORDO,
  senzaData,
} from './anno';
import { creaLettura, creaLibro } from './crea';
import { fraGiorni } from './date';
import { lettureFinite } from './diario';
import type { Lettura, Libro } from './schemi';

const IO = 'anna';
const libro = (titolo: string, pagine: number | null = 100) =>
  creaLibro({ titolo, autori: ['Ada Moro'], pagine }, IO);
const letto = (di: Libro, fine: string | null, voto: number | null = null, altro = {}): Lettura =>
  creaLettura({ libroId: di.id, utente: IO, stato: 'letto', fine, voto, ...altro });
const [FARO, NEVE, SALE] = [libro('Il faro'), libro('La neve'), libro('Il sale')];
const di = (letture: Lettura[], anno = 2026) =>
  libriDellAnno(lettureFinite([FARO, NEVE, SALE], letture, IO), anno);
const titoli = (libri: { libro: Libro }[]) => libri.map((uno) => uno.libro.titolo);

describe('i libri di un anno', () => {
  it('solo i finiti in quell’anno, dal più recente; un riletto una volta sola', () => {
    const libri = di([
      letto(FARO, '2026-03-01', 4),
      letto(FARO, '2026-11-01'),
      letto(NEVE, '2026'),
      letto(SALE, '2025-12-31'),
    ]);
    expect(titoli(libri)).toEqual(['Il faro', 'La neve']);
    // Il voto è dell'ultima lettura che ne ha uno, in quell'anno.
    expect(libri[0]?.voto).toBe(4);
  });

  it('un voto di un altro anno non conta', () => {
    expect(di([letto(FARO, '2020-01-01', 5), letto(FARO, '2026-01-01')])[0]?.voto).toBeNull();
  });

  it('niente abbandonati, desideri e letture di altri', () => {
    expect(
      di([
        letto(FARO, '2026-01-01', 1, { stato: 'abbandonato' }),
        letto(NEVE, null, null, { stato: 'da-leggere', desiderato: true }),
        letto(SALE, '2026-01-01', 5, { utente: 'bea' }),
      ]),
    ).toEqual([]);
  });

  it('gli anni con libri, e le letture di cui non si sa l’anno', () => {
    const finite = lettureFinite(
      [FARO, NEVE, SALE],
      [letto(FARO, '2024'), letto(NEVE, '2026-02'), letto(NEVE, '2026-03'), letto(SALE, null)],
      IO,
    );
    expect(anniConLibri(finite)).toEqual([2026, 2024]);
    expect(titoli(senzaData(finite))).toEqual(['Il sale']);
  });
});

describe('il preferito', () => {
  const libri = di([
    letto(FARO, '2026-01-01', 4.5),
    letto(NEVE, '2026-05-01', 4.5),
    letto(SALE, '2026-09-01', 2),
  ]);

  it('il voto più alto e, a parità, il finito più di recente', () => {
    expect(preferitoDi(libri, null)?.libro).toBe(NEVE);
  });

  it('quello scelto vince su tutti, finché c’è', () => {
    expect(preferitoDi(libri, SALE.id)?.libro).toBe(SALE);
    expect(preferitoDi(libri, 'nascosto')?.libro).toBe(NEVE);
  });

  it('senza nessun voto è l’ultimo finito, e si può scegliere lo stesso', () => {
    const senza = di([letto(FARO, '2026-01-01'), letto(NEVE, '2026-05-01')]);
    expect(preferitoDi(senza, null)?.libro).toBe(NEVE);
    expect(preferitoDi(senza, FARO.id)?.libro).toBe(FARO);
    expect(preferitoDi([], null)).toBeNull();
  });
});

it('le pagine si sommano solo se si sanno tutte', () => {
  const voce = (pagine: number | null) => ({ libro: libro('x', pagine), voto: null });
  expect(pagineDi([voce(100), voce(220)])).toBe(320);
  expect(pagineDi([voce(100), voce(null)])).toBeNull();
  expect(pagineDi([])).toBeNull();
});

describe('che cosa si è scelto', () => {
  it('si conserva per persona e per anno', () => {
    let ricordo = cambiaRicordo(null, IO, 2026, { preferito: 'a' });
    ricordo = cambiaRicordo(ricordo, IO, 2025, { mai: true });
    ricordo = cambiaRicordo(ricordo, IO, 2026, { nascosti: ['b'] });
    expect(ricordoDi(ricordo, IO, 2026)).toEqual({
      ...NESSUN_RICORDO,
      preferito: 'a',
      nascosti: ['b'],
    });
    expect(ricordoDi(ricordo, 'bea', 2026)).toBe(NESSUN_RICORDO);
    // Chi arriva dopo sullo stesso dispositivo ricomincia da capo.
    expect(cambiaRicordo(ricordo, 'bea', 2026, {}).anni).toEqual({ 2026: NESSUN_RICORDO });
    expect(SCHEMA_RICORDO.parse(JSON.parse(JSON.stringify(ricordo)))).toEqual(ricordo);
  });
});

describe('quando proporlo', () => {
  it.each([
    ['2026-12-14', null],
    ['2026-12-15', 2026],
    ['2026-12-31', 2026],
    ['2027-01-01', 2026],
    ['2027-01-15', 2026],
    ['2027-01-16', null],
    ['2027-07-01', null],
  ])('il %s: %s', (giorno, anno) => {
    expect(annoDaProporre(giorno)).toBe(anno);
  });

  const TRE = ['a', 'b', 'c'];
  const si = (oggi: string, parte: Partial<RicordoAnno> = {}, libri = TRE) =>
    daProporre(oggi, 2026, libri, { ...NESSUN_RICORDO, ...parte });

  it('con almeno 3 libri', () => {
    expect(si('2026-12-15')).toBe(true);
    expect(si('2026-12-15', {}, ['a', 'b'])).toBe(false);
  });

  it('«Più tardi» lo ripropone dopo qualche giorno, anche nell’anno nuovo', () => {
    const dopo = fraGiorni('2026-12-30', 3);
    expect(dopo).toBe('2027-01-02');
    expect(si('2026-12-31', { dopo })).toBe(false);
    expect(si('2027-01-01', { dopo })).toBe(false);
    expect(si('2027-01-02', { dopo })).toBe(true);
  });

  it('«Non quest’anno» lo chiude, e l’anno dopo ritorna', () => {
    const ricordo = cambiaRicordo(null, IO, 2026, { mai: true });
    expect(daProporre('2027-01-10', 2026, TRE, ricordoDi(ricordo, IO, 2026))).toBe(false);
    expect(daProporre('2027-12-15', 2027, TRE, ricordoDi(ricordo, IO, 2027))).toBe(true);
  });

  it('guardato in dicembre: in gennaio solo se ci sono altri libri, e una volta sola', () => {
    const visto = { il: '2026-12-20', libri: TRE };
    expect(si('2026-12-31', { visto }, [...TRE, 'd'])).toBe(false);
    expect(si('2027-01-01', { visto })).toBe(false);
    expect(si('2027-01-01', { visto }, [...TRE, 'd'])).toBe(true);
    // Un libro tolto non è una novità.
    expect(si('2027-01-01', { visto: { il: '2026-12-20', libri: [...TRE, 'd'] } })).toBe(false);
    const rivisto = { il: '2027-01-02', libri: [...TRE, 'd'] };
    expect(si('2027-01-03', { visto: rivisto }, [...TRE, 'd', 'e'])).toBe(false);
  });

  it('guardato prima di dicembre non conta', () => {
    expect(si('2026-12-15', { visto: { il: '2026-11-30', libri: TRE } })).toBe(true);
    expect(si('2026-12-15', { visto: { il: '2026-12-01', libri: TRE } })).toBe(false);
  });
});
