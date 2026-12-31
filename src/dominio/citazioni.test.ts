import { describe, expect, it } from 'vitest';
import { cercaCitate, citateDa, paginaScritta, perPagina } from './citazioni';
import { creaCitazione, creaLibro } from './crea';

const libro = (titolo: string, login = 'anna') =>
  creaLibro({ titolo, autori: ['Ada Moro'] }, login);
const faro = libro('Il faro di carta');
const neve = libro('Quello che resta della neve');
const cita = (libroId: string, testo: string, pagina: number | null, utente = 'anna') =>
  creaCitazione({ libroId, utente, testo, pagina }, new Date(Date.UTC(2026, 0, ++giorno)));
let giorno = 0;

const luce = cita(faro.id, 'La lanterna girava piano.', 48);
const mare = cita(neve.id, 'Non è il mare che fa rumore.', null);
const casa = cita(faro.id, 'La casa gli risponde.', 12);
const sua = cita(faro.id, 'Una citazione di un’altra persona.', 1, 'bea');

describe('citazioni', () => {
  it('nella scheda vanno in ordine di pagina, e senza numero in fondo', () => {
    const senza = cita(faro.id, 'Senza numero.', null);
    expect(perPagina([luce, senza, mare, casa])).toEqual([casa, luce, mare, senza]);
  });

  it('tutte insieme vanno dall’ultima, e solo quelle dei libri che si hanno ancora', () => {
    const tutte = [luce, mare, casa, sua];
    const testi = (libri: (typeof faro)[]) =>
      citateDa(libri, tutte, 'anna').map(({ citazione }) => citazione.testo);
    expect(testi([faro, neve])).toEqual([casa.testo, mare.testo, luce.testo]);
    expect(testi([neve])).toEqual([mare.testo]);
  });

  it('si cercano nel testo e nel libro, con un errore di battitura se serve', () => {
    const citate = citateDa([faro, neve], [luce, mare, casa], 'anna');
    const trova = (cercato: string) => cercaCitate(citate, cercato);
    expect(trova('RUMORE').voci.map(({ citazione }) => citazione)).toEqual([mare]);
    expect(trova('faro carta').voci).toHaveLength(2);
    expect(trova('lantrna')).toMatchObject({ simili: true, voci: [{ citazione: luce }] });
    expect(trova('bicicletta').voci).toEqual([]);
  });

  it('la pagina si scrive in cifre o si lascia vuota', () => {
    expect([' 128 ', '', '0', 'xii', '12-13', '123456'].map(paginaScritta)).toEqual([
      128,
      null,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});
