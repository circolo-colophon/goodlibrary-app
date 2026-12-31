import { describe, expect, it } from 'vitest';
import { amiciDi, attivita } from './amici';
import {
  copiaLibro,
  creaLettura,
  creaLibro,
  creaUtente,
  modificaLettura,
  modificaLibro,
} from './crea';
import type { Lettura, Libro } from './schemi';

const libro = (titolo: string, da: string | null = 'anna') => creaLibro({ titolo }, da);
const [faro, mare, neve, sale] = ['Faro', 'Mare', 'Neve', 'Sale'].map((t) => libro(t, 'bea')) as [
  Libro,
  Libro,
  Libro,
  Libro,
];
const vento = libro('Vento', 'carlo');
const mio = libro('Mio');
const LIBRI = [faro, mare, neve, sale, vento, mio];
const lettura = (
  di: Libro,
  utente: string,
  campi: Partial<Lettura> = {},
  quando = '2026-06-01T12:00:00Z',
) => creaLettura({ libroId: di.id, utente, stato: 'letto', ...campi }, new Date(quando));
const inBreve = (letture: Lettura[]) =>
  attivita(LIBRI, letture, 'anna').map(
    (a) => `${a.lettura.utente} ${a.fatto} ${a.libro.titolo} ${a.data}`,
  );

describe('amiciDi', () => {
  it('ognuno ha solo i suoi libri; in comune quelli che ho anch’io', () => {
    const copia = copiaLibro(faro, false, 'anna');
    const rinominata = modificaLibro(copiaLibro(vento, false, 'anna'), { titolo: 'Altro' }, 'anna');
    const libri = [...LIBRI, copia, rinominata, libro('mare!', 'dino')];
    const utenti = [creaUtente('bea', 'Zoe'), creaUtente('anna'), creaUtente('dino', 'Dino')];
    const amici = amiciDi(libri, [lettura(mio, 'anna')], utenti, 'anna');
    expect(amici.map((a) => [a.nome, a.libri.map((l) => l.titolo), a.inComune])).toEqual([
      ['carlo', ['Vento'], 1],
      ['Dino', ['mare!'], 0],
      ['Zoe', ['Faro', 'Mare', 'Neve', 'Sale'], 1],
    ]);
    // Visto da un altro: la mia libreria è una come le altre.
    const daBea = amiciDi(libri, [], utenti, 'bea');
    expect(daBea.find((a) => a.login === 'anna')?.libri).toEqual([mio, copia, rinominata]);
  });

  it('chi un libro lo desidera soltanto non ce l’ha, nemmeno se sono io', () => {
    const voluto = { stato: 'da-leggere', desiderato: true } as const;
    const [mioFaro, mioMare, mioSale] = [faro, mare, sale].map((l) => copiaLibro(l, false, 'anna'));
    if (!mioFaro || !mioMare || !mioSale) throw new Error('copie');
    const letture = [lettura(mioFaro, 'anna', voluto), lettura(mare, 'bea', voluto)];
    const libri = [faro, mare, sale, mioFaro, mioMare, mioSale];
    expect(amiciDi(libri, letture, [], 'anna')).toMatchObject([
      { libri: [faro, mare, sale], posseduti: [faro, sale], inComune: 1 },
    ]);
    // Un desiderio non è un'attività: non si è cominciato nulla.
    expect(inBreve([lettura(mare, 'bea', voluto)])).toEqual([]);
  });

  it('dei libri in comune dice quanti sono in un’altra edizione', () => {
    const di = (login: string, titolo: string, editore: string | null) =>
      creaLibro({ titolo, autori: ['Ada Moro'], editore }, login);
    const libri = [
      di('anna', 'Il vento', 'Molo'),
      di('anna', 'La neve', 'Molo'),
      di('anna', 'La neve', 'Carta Bianca'),
      di('bea', 'Il vento', 'Carta Bianca'),
      di('bea', 'La neve', 'Carta Bianca'),
      di('bea', 'Il sale', null),
    ];
    const [bea] = amiciDi(libri, [], [creaUtente('bea')], 'anna');
    expect(bea).toMatchObject({ inComune: 2, altreEdizioni: 1 });
  });

  it('chi non ha ancora libri c’è lo stesso, io no', () => {
    const utenti = [creaUtente('anna'), creaUtente('bea')];
    expect(amiciDi([mio], [], utenti, 'anna')).toMatchObject([{ login: 'bea', libri: [] }]);
    expect(amiciDi([mio], [], [creaUtente('anna')], 'anna')).toEqual([]);
  });
});

describe('attivita', () => {
  it('iniziato, finito e lasciato dalla più recente, senza le mie né i libri da leggere', () => {
    expect(
      inBreve([
        lettura(faro, 'bea', { inizio: '2026-02-01', fine: '2026-03-05' }),
        lettura(vento, 'carlo', { stato: 'abbandonato', fine: '2026-03' }),
        lettura(neve, 'bea', { stato: 'in-lettura', inizio: '2026-04-01' }),
        lettura(sale, 'bea', { stato: 'da-leggere' }),
        lettura(mio, 'anna', { fine: '2026-05-01' }),
        // Il libro non è suo: una lettura così non dovrebbe esistere.
        lettura(vento, 'bea', { fine: '2026-05-01' }),
        lettura(libro('Non più in libreria', 'bea'), 'bea', { fine: '2026-05-01' }),
      ]),
    ).toEqual([
      'bea iniziato Neve 2026-04-01',
      'bea finito Faro 2026-03-05',
      'carlo abbandonato Vento 2026-03',
      'bea iniziato Faro 2026-02-01',
    ]);
  });

  it('un libro letto anni fa non passa davanti; senza data vale il giorno in cui è comparso', () => {
    expect(
      inBreve([
        lettura(faro, 'bea', { fine: '2008' }, '2026-12-01T12:00:00Z'),
        lettura(mare, 'bea', {}, '2026-11-01T12:00:00Z'),
        lettura(neve, 'bea', { fine: '2026-10-01' }),
      ]),
    ).toEqual(['bea finito Mare null', 'bea finito Neve 2026-10-01', 'bea finito Faro 2008']);
  });

  it('una recensione scritta dopo è una notizia a parte, lo stesso giorno no', () => {
    const finita = lettura(faro, 'bea', { fine: '2026-03-05' });
    const scrive = (quando: string) =>
      modificaLettura(finita, { recensione: 'Bello.' }, new Date(quando));
    const [subito, dopo] = [scrive('2026-03-05T12:00:00Z'), scrive('2026-07-01T12:00:00Z')];
    const con = (l: Lettura) => attivita(LIBRI, [l], 'anna').map((a) => [a.fatto, a.conRecensione]);
    expect(con(subito)).toEqual([['finito', true]]);
    expect(con(dopo)).toEqual([
      ['recensito', true],
      ['finito', false],
    ]);
    // Le recensioni di prima non dicono quando sono state scritte.
    expect(con({ ...dopo, recensitoIl: null })).toEqual([['finito', true]]);
    // Correggere la data o il testo non la fa sembrare nuova.
    const corretta = modificaLettura(dopo, { recensione: 'Bello!', voto: 4 }, new Date());
    expect(corretta.recensitoIl).toBe(dopo.recensitoIl);
    expect(modificaLettura(dopo, { recensione: ' ' }).recensitoIl).toBeNull();
  });
});
