import { describe, expect, it } from 'vitest';
import { copiaLibro, creaLibro, modificaLibro } from './crea';
import { daDecidere, separa, unisciLibri } from './unisci';

const tieni = creaLibro(
  {
    titolo: 'IL FARO DI CARTA',
    autori: ['Anna Verdi'],
    editore: 'Molo',
    annoEdizione: 1994,
    generi: ['romanzo'],
    daCompletare: true,
  },
  'anna',
  new Date('2026-01-01T00:00:00Z'),
);
const togli = creaLibro(
  {
    titolo: 'Il faro di carta',
    autori: ['Anna Verdi'],
    editore: 'Edizioni del Molo',
    annoEdizione: 1994,
    collana: 'Le lanterne',
    generi: ['mare', 'romanzo'],
    copertina: true,
    copertinaDritta: true,
  },
  'anna',
  new Date('2026-02-01T00:00:00Z'),
);

describe('unire due doppioni', () => {
  it('chiede solo dove dicono cose diverse', () => {
    expect(daDecidere(tieni, togli)).toEqual({
      diversi: ['editore'],
      aggiunti: ['collana'],
      copertina: false,
    });
    expect(() => unisciLibri(tieni, togli, {}, 'anna')).toThrow('Manca la scelta');
    const conFoto = { ...tieni, copertina: true };
    expect(daDecidere(conFoto, togli).copertina).toBe(true);
    expect(() => unisciLibri(conFoto, togli, { editore: 'tieni' }, 'anna')).toThrow('copertina');
  });

  it('prende il meglio di tutti e due e ricorda chi ha assorbito', () => {
    const unito = unisciLibri(tieni, togli, { editore: 'togli' }, 'anna');
    expect(unito).toMatchObject({
      id: tieni.id,
      creatoIl: tieni.creatoIl,
      titolo: 'Il faro di carta',
      editore: 'Edizioni del Molo',
      collana: 'Le lanterne',
      generi: ['romanzo', 'mare'],
      copertina: true,
      copertinaDa: 'anna',
      copertinaDritta: true,
      daCompletare: false,
      uniti: [togli.id],
    });
  });

  it('tiene anche le origini del libro che sparisce, e le unioni di prima', () => {
    const diBea = creaLibro({ titolo: 'Il faro di carta' }, 'bea');
    const copia = modificaLibro(
      copiaLibro(diBea, false, 'anna'),
      { uniti: [togli.id], distintoDa: [tieni.id, diBea.id] },
      'anna',
    );
    const unito = unisciLibri(tieni, copia, {}, 'anna');
    expect(unito.uniti).toEqual([copia.id, diBea.id, togli.id].sort());
    expect(unito.distintoDa).toEqual([diBea.id]);
  });

  it('annullando torna com’era, tranne ciò che si è cambiato dopo', () => {
    const dopo = unisciLibri(tieni, togli, { editore: 'togli' }, 'anna');
    const senzaData = ({ modificatoIl: _, ...resto }: typeof dopo) => resto;
    expect(senzaData(separa(dopo, tieni, dopo, true, 'anna'))).toEqual(senzaData(tieni));
    const corretto = modificaLibro(dopo, { editore: 'Altri', pagine: 120 }, 'anna');
    expect(separa(corretto, tieni, dopo, false, 'anna')).toMatchObject({
      titolo: 'IL FARO DI CARTA',
      editore: 'Altri',
      pagine: 120,
      collana: null,
      copertina: true,
      uniti: [],
    });
  });
});
