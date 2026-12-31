import { describe, expect, it } from 'vitest';
import { creaLettura, creaLibro } from './crea';
import {
  cercaVoci,
  componiLibreria,
  conta,
  dallaPiuRecente,
  desiderati,
  destinazioneDi,
  filtra,
  inCorso,
  type Ordine,
  ordina,
} from './libreria';
import type { Lettura, Libro } from './schemi';

const giorno = (n: number) => new Date(Date.UTC(2026, 0, n, 12));
const libro = (titolo: string, autore = '', n = 1, altro: Partial<Libro> = {}) =>
  creaLibro({ titolo, autori: autore ? [autore] : [], ...altro }, 'anna', giorno(n));
const lettura = (di: Libro, campi: Partial<Lettura>, n = 1, utente = 'anna') =>
  creaLettura({ libroId: di.id, utente, stato: 'letto', ...campi }, giorno(n));
const titoli = (voci: { libro: Libro }[]) => voci.map((v) => v.libro.titolo);

describe('componiLibreria', () => {
  const faro = libro('Il faro di carta', 'Anna Verdi');

  it('conta solo le letture di chi guarda', () => {
    const sua = lettura(faro, { voto: 5 }, 1, 'bruno');
    expect(componiLibreria([faro], [sua], 'anna')).toMatchObject([
      { lettura: null, letto: false, voto: null },
    ]);
    expect(componiLibreria([faro], [sua], null)).toMatchObject([{ lettura: null }]);
  });

  it('vale la lettura in corso, altrimenti l’ultima; una rilettura resta un libro letto', () => {
    const prima = lettura(faro, { voto: 4 }, 1);
    const rilettura = lettura(faro, { stato: 'in-lettura' }, 2);
    const ultima = lettura(faro, { stato: 'abbandonato' }, 3);
    expect(componiLibreria([faro], [ultima, prima, rilettura], 'anna')).toMatchObject([
      { lettura: { id: rilettura.id }, letto: true, voto: 4 },
    ]);
    expect(componiLibreria([faro], [prima, ultima], 'anna')).toMatchObject([
      { lettura: { id: ultima.id }, letto: true },
    ]);
  });
});

describe('dallaPiuRecente', () => {
  it('conta quando si è letto, non quando lo si è scritto', () => {
    const faro = libro('Il faro di carta');
    const finite = (['2019', '2019-05', null, '2008-01-02'] as const).map((fine, i) =>
      lettura(faro, { fine }, i + 1),
    );
    const progetto = lettura(faro, { stato: 'da-leggere' }, 5);
    const inCorsoOra = lettura(faro, { stato: 'in-lettura' }, 6);
    const [soloAnno, conMese, senzaData, vecchia] = finite;
    expect(dallaPiuRecente([...finite, progetto, inCorsoOra])).toEqual([
      inCorsoOra,
      progetto,
      conMese,
      soloAnno,
      vecchia,
      senzaData,
    ]);
    // Aggiungere dopo una lettura vecchia non cambia quella che conta in libreria.
    const [recente, aggiuntaDopo] = [
      lettura(faro, { fine: '2025', voto: 5 }, 1),
      lettura(faro, { fine: '2001', voto: 2 }, 9),
    ];
    expect(componiLibreria([faro], [recente, aggiuntaDopo], 'anna')).toMatchObject([
      { lettura: { id: recente.id }, voto: 5 },
    ]);
  });
});

describe('filtra e conta', () => {
  const [a, b, c] = [
    libro('L’età del sale', 'Šárka Dvořák', 1, { editore: 'Edizioni del Molo' }),
    libro('Perché no?', 'Łucja Nowak'),
    libro('Senza lettura', 'Bruno Bianchi'),
  ];
  const voci = componiLibreria(
    [a, b, c],
    [lettura(a, {}), lettura(b, { stato: 'da-leggere' })],
    'anna',
  );

  it('per stato', () => {
    expect(conta(voci)).toEqual({
      tutti: 3,
      'in-lettura': 0,
      'da-leggere': 1,
      letto: 1,
      abbandonato: 0,
      desiderato: 0,
    });
    expect(titoli(filtra(voci, 'letto'))).toEqual(['L’età del sale']);
    expect(filtra(voci, 'tutti')).toHaveLength(3);
  });

  it('insieme alla ricerca', () => {
    expect(titoli(cercaVoci(filtra(voci, 'letto'), 'dvorak').voci)).toEqual(['L’età del sale']);
    expect(cercaVoci(filtra(voci, 'letto'), 'nowak').voci).toEqual([]);
  });
});

describe('lista dei desideri', () => {
  const [mare, sale, neve] = [libro('Mare'), libro('Sale'), libro('Neve')];
  const suo = creaLibro({ titolo: 'Vento' }, 'bea', giorno(1));
  const voluto = { stato: 'da-leggere', desiderato: true } as const;

  it('non si confonde con i libri da leggere', () => {
    const voci = componiLibreria(
      [mare, sale],
      [lettura(mare, voluto), lettura(sale, { stato: 'da-leggere' })],
      'anna',
    );
    expect(conta(voci)).toMatchObject({ tutti: 2, desiderato: 1, 'da-leggere': 1 });
    expect(titoli(filtra(voci, 'desiderato'))).toEqual(['Mare']);
    expect(titoli(filtra(voci, 'da-leggere'))).toEqual(['Sale']);
  });

  it('il segno rimasto su un libro letto non conta: lo può lasciare una versione di prima', () => {
    const letto = lettura(mare, { ...voluto, stato: 'letto', voto: 4 });
    expect(destinazioneDi(letto)).toBe('letto');
    expect(desiderati([mare], [letto])).toEqual(new Set());
  });

  it('di chi non lo ha si dice il desiderio, ma basta un’altra lettura per averlo', () => {
    const letture = [
      lettura(mare, voluto),
      lettura(sale, voluto, 5),
      lettura(sale, {}, 1),
      lettura(suo, voluto, 1, 'bea'),
    ];
    expect(desiderati([mare, sale, neve, suo], letture)).toEqual(new Set([mare.id, suo.id]));
    expect(componiLibreria([sale], letture, 'anna')).toMatchObject([
      { lettura: { stato: 'letto' }, letto: true },
    ]);
  });
});

describe('ordina', () => {
  const ordinati = (libri: Libro[], ordine: Ordine, letture: Lettura[] = []) =>
    titoli(ordina(componiLibreria(libri, letture, 'anna'), ordine));

  it('per cognome, con le particelle maiuscole; chi non ha autore va in fondo', () => {
    const libri = [
      libro('senza'),
      libro('1', 'Zeno Alberti'),
      libro('5', 'Ada De Carlo'),
      libro('2', 'Luisa van Beek'),
      libro('3', 'Čedomir Černý'),
      libro('4', 'Dardi, Elio'),
    ];
    expect(ordinati(libri, 'autore')).toEqual(['1', '2', '3', '4', '5', 'senza']);
  });

  it('per titolo, con i numeri in ordine di valore', () => {
    const libri = ['Étude', 'Volume 10', 'Volume 9', 'elica', 'Faro'].map((t) => libro(t));
    expect(ordinati(libri, 'titolo')).toEqual(['elica', 'Étude', 'Faro', 'Volume 9', 'Volume 10']);
  });

  it('per data di aggiunta, dal più recente', () => {
    expect(ordinati([libro('a', '', 1), libro('b', '', 3), libro('c', '', 2)], 'aggiunta')).toEqual(
      ['b', 'c', 'a'],
    );
  });

  it('per data di lettura e voto, con chi non ce l’ha in fondo', () => {
    const [a, b, c, d] = [libro('a'), libro('b'), libro('c'), libro('d')];
    const letture = [
      lettura(a, { fine: '2026', voto: 3.5 }),
      lettura(b, { fine: '2026-03-01', voto: 5 }),
      lettura(c, { stato: 'in-lettura', inizio: '2026-12-01' }),
    ];
    expect(ordinati([a, b, c, d], 'lettura', letture)).toEqual(['c', 'b', 'a', 'd']);
    expect(ordinati([d, c, b, a], 'voto', letture)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('inCorso mette per primo il libro cominciato dopo', () => {
    const [a, b, c] = [libro('a'), libro('b'), libro('c')];
    const letture = [
      lettura(a, { stato: 'in-lettura' }),
      lettura(b, { stato: 'in-lettura', inizio: '2026-01-02' }),
      lettura(c, { stato: 'in-lettura', inizio: '2026-01-09' }),
    ];
    expect(titoli(inCorso(componiLibreria([a, b, c], letture, 'anna')))).toEqual(['c', 'b', 'a']);
  });
});
