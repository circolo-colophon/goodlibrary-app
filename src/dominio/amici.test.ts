import { describe, expect, it } from 'vitest';
import { amiciDi, attivita } from './amici';
import { creaLettura, creaLibro, creaUtente, modificaLettura } from './crea';
import type { Lettura, Libro } from './schemi';

const libro = (titolo: string, da: string | null = 'anna') => creaLibro({ titolo }, da);
const [faro, mare, neve, sale] = ['Faro', 'Mare', 'Neve', 'Sale'].map((t) => libro(t)) as [
  Libro,
  Libro,
  Libro,
  Libro,
];
const diBea = libro('Treno', 'bea');
const LIBRI = [faro, mare, neve, sale, diBea];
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
  it('raccoglie i libri di ognuno e quelli in comune con me', () => {
    const letture = [
      lettura(faro, 'bea'),
      lettura(faro, 'bea', { stato: 'da-leggere' }),
      lettura(mare, 'carlo'),
      lettura(diBea, 'anna'),
    ];
    const utenti = [
      creaUtente('bea', 'Zoe'),
      creaUtente('anna'),
      creaUtente('dino', 'Dino', [neve.id]),
    ];
    const amici = amiciDi(LIBRI, letture, utenti, 'anna');
    expect(amici.map((a) => [a.nome, a.libri.map((l) => l.titolo), a.inComune])).toEqual([
      ['carlo', ['Mare'], 1],
      ['Dino', ['Neve'], 1],
      ['Zoe', ['Faro', 'Treno'], 2],
    ]);
  });

  it('non conta in comune un libro che non è mio', () => {
    const [bea] = amiciDi(LIBRI, [], [creaUtente('bea')], 'anna');
    expect(bea).toMatchObject({ libri: { length: 1 }, inComune: 0 });
  });

  it('da soli non ci sono amici, nemmeno se un libro l’ha inserito chi non c’è più', () => {
    expect(amiciDi(LIBRI, [lettura(faro, 'anna')], [creaUtente('anna')], 'anna')).toEqual([]);
  });
});

describe('attivita', () => {
  it('iniziato, finito e lasciato dalla più recente, senza le mie né i libri da leggere', () => {
    expect(
      inBreve([
        lettura(faro, 'bea', { inizio: '2026-02-01', fine: '2026-03-05' }),
        lettura(mare, 'carlo', { stato: 'abbandonato', fine: '2026-03' }),
        lettura(neve, 'bea', { stato: 'in-lettura', inizio: '2026-04-01' }),
        lettura(sale, 'bea', { stato: 'da-leggere' }),
        lettura(sale, 'anna', { fine: '2026-05-01' }),
        lettura(libro('Non più in libreria'), 'bea', { fine: '2026-05-01' }),
      ]),
    ).toEqual([
      'bea iniziato Neve 2026-04-01',
      'bea finito Faro 2026-03-05',
      'carlo abbandonato Mare 2026-03',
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
