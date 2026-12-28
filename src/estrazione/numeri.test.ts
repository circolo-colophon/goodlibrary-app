import { describe, expect, it } from 'vitest';
import { daRomano, leggiData, leggiOrdinale, leggiSequenza, soloData, soloNumeri } from './numeri';

const esatto = (numero: number) => ({ numero, esatto: true });

describe('ordinali', () => {
  it('in lettere, fino a oltre 50', () => {
    const casi: [string, number][] = [
      ['Prima', 1],
      ['DECIMA', 10],
      ['tredicesima', 13],
      ['ventesima', 20],
      ['ventunesima', 21],
      ['ventiduesima', 22],
      ['ventitreesima', 23],
      ['trentaquattresima', 34],
      ['trentacinquesima', 35],
      ['quarantaseiesima', 46],
      ['quarantasettesima', 47],
      ['quarantottesima', 48],
      ['quarantanovesima', 49],
      ['cinquantesima', 50],
    ];
    for (const [parola, numero] of casi) expect(leggiOrdinale(parola)).toEqual(esatto(numero));
  });

  it('in cifre arabe e romane', () => {
    for (const forma of ['5ª', '5a', '5^', '5°', '5', 'V', 'Vª']) {
      expect(leggiOrdinale(forma)).toEqual(esatto(5));
    }
    expect(leggiOrdinale('Ia')).toEqual(esatto(1));
    expect(daRomano('XLIX')).toBe(49);
    expect(daRomano('IIII')).toBeNull();
    expect(daRomano('')).toBeNull();
  });

  it('una parola sbagliata dall’OCR è segnata come incerta', () => {
    expect(leggiOrdinale('Tricesima')).toEqual({ numero: 13, esatto: false });
    expect(leggiOrdinale('nuova')).toBeNull();
    expect(leggiOrdinale('mediterranea')).toBeNull();
  });
});

describe('sequenze di tiratura', () => {
  const leggi = (testo: string) => leggiSequenza(soloNumeri(testo) ?? []);

  it('valgono i numeri più bassi, qualunque sia l’ordine', () => {
    const attesa = { numero: 5, numeroCerto: true, anno: 2021 };
    expect(leggi('5 6 7 8 9   2021 2022 2023')).toEqual(attesa);
    expect(leggi('9 8 7 6 5   2023 2022 2021')).toEqual(attesa);
    expect(leggi('2021 2022 2023   5 7 9 8 6')).toEqual(attesa);
  });

  it('corregge un numero letto male', () => {
    expect(leggi('9 10 II 12')).toMatchObject({ numero: 9, numeroCerto: true });
    expect(leggi('35 86 37 38 39 40')).toMatchObject({ numero: 35, numeroCerto: true });
    expect(leggi('3 9 10 11 12')).toMatchObject({ numero: 8, numeroCerto: false });
  });

  it('la serie che parte da zero non è una ristampa', () => {
    expect(leggi('0 1 2 3 4   2018 2019 2020')).toMatchObject({ numero: null, anno: 2018 });
  });

  it('rifiuta i numeri che non sono una serie', () => {
    expect(leggi('10 25 40')).toBeNull();
    expect(leggi('20121 1994')).toBeNull();
    expect(leggi('1994')).toBeNull();
    expect(soloNumeri('via Roma 12')).toBeNull();
  });
});

describe('date', () => {
  it('riconosce anno e mese', () => {
    expect(leggiData('Prima edizione: marzo 1987')).toMatchObject({ anno: 1987, conMese: true });
    expect(leggiData('nel 1987')).toMatchObject({ anno: 1987, conMese: false });
    expect(leggiData('ISBN 978-88-1987-000-0')).toBeNull();
    expect(leggiData('tel. 0219876543')).toBeNull();
  });

  it('distingue una riga di sola data', () => {
    expect(soloData('" ottobre 1959')?.anno).toBe(1959);
    expect(soloData('Padova, ottobre 1959')).toBeNull();
  });
});
