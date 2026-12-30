import { describe, expect, it } from 'vitest';
import { creaLettura, creaLibro } from './crea';
import {
  ancoraValidi,
  conFiltri,
  daFiltrare,
  type Filtri,
  NESSUN_FILTRO,
  opzioni,
  quantiAttivi,
} from './filtri';
import { componiLibreria } from './libreria';
import type { Lettura, Libro } from './schemi';

const libro = (titolo: string, campi: Partial<Libro> = {}) =>
  creaLibro({ titolo, ...campi }, 'anna');
const lettura = (di: Libro, campi: Partial<Lettura>) =>
  creaLettura({ libroId: di.id, utente: 'anna', stato: 'letto', ...campi });

const faro = libro('Faro', { generi: ['Giallo', 'Mare'] });
const neve = libro('Neve', { generi: ['giallo'], daCompletare: true });
const sale = libro('Sale', { generi: ['Saggio'] });
const nudo = libro('Nudo');
const voci = componiLibreria(
  [faro, neve, sale, nudo],
  [
    lettura(faro, { fine: '2019-05', voto: 3, etichette: ['Vacanze'] }),
    lettura(faro, { fine: '2025-01-02', voto: 4.5 }),
    lettura(neve, { fine: '2025', voto: 5, etichette: ['vacanze', 'in prestito'] }),
    // Lasciato a metà: non è un libro letto in quell'anno.
    lettura(sale, { stato: 'abbandonato', fine: '2024', voto: 2 }),
  ],
  'anna',
);
const con = (filtri: Partial<Filtri>) =>
  conFiltri(voci, { ...NESSUN_FILTRO, ...filtri }).map((voce) => voce.libro.titolo);

describe('filtri', () => {
  it('propone solo ciò che c’è, una volta sola', () => {
    expect(opzioni(voci)).toEqual({
      voti: [5, 4.5, 2],
      anni: ['2025', '2019'],
      generi: [
        { valore: 'giallo', nome: 'Giallo' },
        { valore: 'mare', nome: 'Mare' },
        { valore: 'saggio', nome: 'Saggio' },
      ],
      etichette: [
        { valore: 'in prestito', nome: 'in prestito' },
        { valore: 'vacanze', nome: 'Vacanze' },
      ],
      daCompletare: true,
    });
    const altro = componiLibreria([libro('Altro', { generi: ['giallo'] }), neve, faro], [], null);
    expect(opzioni(altro).generi[0]).toEqual({ valore: 'giallo', nome: 'giallo' });
    expect(daFiltrare(opzioni(voci))).toBe(true);
    expect(daFiltrare(opzioni(voci.slice(3)))).toBe(false);
  });

  it('ognuno da solo', () => {
    expect(con({})).toHaveLength(4);
    expect(con({ voto: 4.5 })).toEqual(['Faro', 'Neve']);
    expect(con({ voto: 5 })).toEqual(['Neve']);
    expect(con({ anno: '2019' })).toEqual(['Faro']);
    expect(con({ anno: '2025' })).toEqual(['Faro', 'Neve']);
    expect(con({ genere: 'giallo' })).toEqual(['Faro', 'Neve']);
    expect(con({ etichetta: 'vacanze' })).toEqual(['Faro', 'Neve']);
    expect(con({ daCompletare: true })).toEqual(['Neve']);
  });

  it('insieme devono valere tutti', () => {
    expect(con({ genere: 'giallo', voto: 5 })).toEqual(['Neve']);
    expect(con({ anno: '2019', genere: 'mare', etichetta: 'vacanze' })).toEqual(['Faro']);
    expect(con({ anno: '2019', daCompletare: true })).toEqual([]);
    expect(quantiAttivi({ ...NESSUN_FILTRO, voto: 5, daCompletare: true })).toBe(2);
  });

  it('ciò che non c’è più si toglie, il resto rimane', () => {
    const scelti = { voto: 5, anno: '2025', genere: 'mare', etichetta: null, daCompletare: true };
    expect(ancoraValidi(scelti, opzioni(voci))).toEqual(scelti);
    expect(ancoraValidi(scelti, opzioni(voci.slice(0, 1)))).toEqual({
      ...NESSUN_FILTRO,
      anno: '2025',
      genere: 'mare',
    });
  });
});
