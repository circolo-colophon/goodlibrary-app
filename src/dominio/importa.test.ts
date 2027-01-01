import { describe, expect, it } from 'vitest';
import { attivita } from './amici';
import { type CampiLibro, creaLettura, creaLibro, modificaLettura } from './crea';
import { leggiGoodreads } from './goodreads';
import { type Campi, esportazione } from './goodreadsFinto';
import { daScrivere, datePrecise, dividi, etichetteUsate, scaffaliIgnoti } from './importa';
import type { Lettura, Libro } from './schemi';

const mio = (titolo: string, autore: string | null, campi: Partial<CampiLibro> = {}) =>
  creaLibro({ titolo, autori: autore ? [autore] : [], ...campi }, 'anna');
const file = (...libri: Campi[]) => leggiGoodreads(esportazione(libri));
const dividiTitoli = (miei: Libro[], ...libri: Campi[]) => {
  const { nuovi, guardare, presenti } = dividi(file(...libri), miei);
  return {
    nuovi: nuovi.map(({ riga }) => riga.titolo),
    guardare: guardare.map(({ riga, simili }) => [
      riga.titolo,
      ...simili.map(({ libro, nelFile }) => (nelFile ? `file: ${libro.titolo}` : libro.titolo)),
    ]),
    presenti: presenti.map(({ riga, altraEdizione }) =>
      altraEdizione ? `${riga.titolo} *` : riga.titolo,
    ),
  };
};

describe('quali libri ho già', () => {
  const MIEI = [
    mio('La torre di sale', 'Fëdor Gončarevskij', { isbn: '978-88-00-00001-7' }),
    mio('Il faro di carta', 'Anna Verdi', { editore: 'Molo', annoEdizione: 1994 }),
    mio('Racconti', 'Nives Cadorin'),
    mio('Mare interno', 'Murata Haruko'),
  ];

  it('lo stesso titolo e autore, anche traslitterato o girato', () => {
    expect(
      dividiTitoli(
        MIEI,
        { Title: 'La torre di sale', Author: 'Fyodor Goncharevsky' },
        { Title: 'Mare interno', Author: 'Haruko Murata' },
        { Title: 'Il faro di carta', Author: 'Anna Verdi', 'Year Published': '2015' },
      ),
    ).toEqual({
      nuovi: [],
      guardare: [],
      presenti: ['La torre di sale', 'Mare interno', 'Il faro di carta *'],
    });
  });

  it('lo stesso ISBN, a 10 o 13 cifre, solo con lo stesso autore', () => {
    const titolo = 'La torre di sale e altre prose del mare';
    const gonc = { Title: titolo, Author: 'Fyodor Goncharevsky' };
    for (const isbn of [{ ISBN13: '9788800000017' }, { ISBN: '8800000019' }]) {
      expect(dividiTitoli(MIEI, { ...gonc, ...isbn }).presenti).toEqual([titolo]);
      expect(dividiTitoli(MIEI, { ...gonc, ...isbn, Author: 'Ada Moro' }).guardare).toEqual([
        [titolo, 'La torre di sale'],
      ]);
    }
    expect(dividiTitoli(MIEI, gonc).guardare).toEqual([[titolo, 'La torre di sale']]);
  });

  it('stesso autore e una parola importante: si chiede. Un articolo o un altro autore non bastano', () => {
    expect(
      dividiTitoli(
        MIEI,
        { Title: 'El Faro: edición de bolsillo', Author: 'Anna Verdi' },
        { Title: 'Il treno di notte', Author: 'Anna Verdi' },
        { Title: 'Il faro di notte', Author: 'Ada Moro' },
      ),
    ).toEqual({
      nuovi: ['Il treno di notte', 'Il faro di notte'],
      guardare: [['El Faro', 'Il faro di carta']],
      presenti: [],
    });
  });

  it('«racconti» conta solo se il titolo non ha altro', () => {
    const miei = [mio('Racconti', 'Nives Cadorin'), mio('Racconti del molo', 'Ada Moro')];
    expect(
      dividiTitoli(
        miei,
        { Title: 'Tutti i racconti', Author: 'Nives Cadorin' },
        { Title: 'Racconti di montagna', Author: 'Ada Moro' },
      ),
    ).toMatchObject({
      nuovi: ['Racconti di montagna'],
      guardare: [['Tutti i racconti', 'Racconti']],
    });
  });

  it('i doppioni dentro il file si chiedono, ma i volumi di una serie no', () => {
    expect(
      dividiTitoli(
        [],
        { Title: 'Vento', Author: 'Ada Moro', 'Year Published': '1990' },
        { Title: 'Vento', Author: 'Ada Moro', 'Year Published': '2020' },
        { Title: 'Lia Pardi e la grotta (Lia Pardi, #1)', Author: 'Bice Nardi' },
        { Title: 'Lia Pardi e il lago (Lia Pardi, #2)', Author: 'Bice Nardi' },
      ),
    ).toEqual({
      nuovi: ['Vento', 'Lia Pardi e la grotta', 'Lia Pardi e il lago'],
      guardare: [['Vento', 'file: Vento']],
      presenti: [],
    });
  });

  it('importando due volte lo stesso file il secondo giro non aggiunge nulla', () => {
    const libri: Campi[] = [
      { Title: 'Mare: diario (Onde, #3)', Author: 'Ada Moro', Publisher: 'Molo' },
      { Title: '???', Author: 'X' },
      { Title: 'Senza nome' },
      { Title: 'Atlante 2', Author: 'J.', 'Year Published': '1999' },
      { Title: '一', Author: '李' },
    ];
    const primo = dividi(file(...libri), []);
    expect(primo.nuovi).toHaveLength(5);
    const miei = primo.nuovi.map((voce) => daScrivere(voce, 'letto', 'anna').libro);
    expect(dividiTitoli(miei, ...libri)).toMatchObject({ nuovi: [], guardare: [] });
  });
});

describe('che cosa si scrive', () => {
  const unica = (campi: Campi, miei: Libro[] = []) => {
    const [voce] = dividi(file({ Title: 'Mare', Author: 'Ada Moro', ...campi }), miei).nuovi;
    if (!voce) throw new Error('niente');
    return voce;
  };

  it('il nome dell’autore è quello dei miei libri, ma non di chi ha un cognome solo simile', () => {
    const miei = [
      mio('Uno', 'Fëdor Gončarevskij'),
      mio('Due', 'Fëdor Gončarevskij'),
      mio('Tre', 'F. Gončarevskij'),
      mio('Quattro', 'Hans Andersen'),
    ];
    expect(unica({ Author: 'Fyodor  Goncharevsky' }, miei).libro.autori).toEqual([
      'Fëdor Gončarevskij',
    ]);
    expect(unica({ Author: 'Hans Anderson' }, miei).libro.autori).toEqual(['Hans Anderson']);
  });

  it('libro e lettura, con le mie etichette', () => {
    const campi = {
      'My Rating': '4.75',
      'My Review': 'Bello.',
      'Date Read': '2025/06/01',
      Bookshelves: 'da-rileggere, mare',
    };
    const mie = [
      creaLettura({
        libroId: 'moro-mare-abcdef',
        utente: 'anna',
        stato: 'letto',
        etichette: ['da rileggere'],
      }),
    ];
    const { libro, lettura } = daScrivere(unica(campi), 'letto', 'anna', etichetteUsate(mie));
    expect(libro).toMatchObject({ titolo: 'Mare', creatoDa: 'anna', daCompletare: true });
    expect(lettura).toMatchObject({
      libroId: libro.id,
      stato: 'letto',
      fine: '2025-06-01',
      inizio: null,
      voto: 4.5,
      recensione: 'Bello.',
      recensitoIl: null,
      etichette: ['da rileggere', 'mare'],
      importata: true,
    });
  });

  it('un desiderio non è da completare, e solo ciò che è finito o lasciato ha una fine', () => {
    const voce = unica({ 'Date Read': '2025/06/01' });
    const esiti = (['desiderato', 'in-lettura', 'da-leggere', 'abbandonato'] as const).map(
      (dove) => {
        const { libro, lettura } = daScrivere(voce, dove, 'anna');
        return [lettura.stato, lettura.desiderato ?? false, libro.daCompletare, lettura.fine];
      },
    );
    expect(esiti).toEqual([
      ['da-leggere', true, false, null],
      ['in-lettura', false, true, null],
      ['da-leggere', false, true, null],
      ['abbandonato', false, true, '2025-06-01'],
    ]);
  });

  it('di uno scaffale sconosciuto si dice quanti libri ha', () => {
    const { nuovi } = dividi(
      file(
        { Title: 'Uno', 'Exclusive Shelf': 'in-prestito' },
        { Title: 'Due', 'Exclusive Shelf': 'in-prestito' },
        { Title: 'Tre' },
      ),
      [],
    );
    expect([...scaffaliIgnoti(nuovi)]).toEqual([['in-prestito', 2]]);
  });

  it('tra le attività degli amici ci va solo ciò che ha una data', () => {
    const fatti = (campi: Campi, dove: 'letto' | 'in-lettura') => {
      const { libro, lettura } = daScrivere(unica(campi), dove, 'bea');
      return [libro, lettura] as const;
    };
    const notizie = ([libro, lettura]: readonly [Libro, Lettura]) =>
      attivita([libro], [lettura], 'anna').map(({ fatto, data }) => [fatto, data]);
    const recensione = { 'My Review': 'Bello.' };
    expect(notizie(fatti(recensione, 'letto'))).toEqual([]);
    expect(notizie(fatti({}, 'in-lettura'))).toEqual([]);
    expect(notizie(fatti({ ...recensione, 'Date Read': '2025/06/01' }, 'letto'))).toEqual([
      ['finito', '2025-06-01'],
    ]);
    // Da qui in poi è una lettura come le altre.
    const [libro, lettura] = fatti({}, 'in-lettura');
    const finita = modificaLettura(lettura, { stato: 'letto', fine: '2026-02-03' });
    expect(notizie([libro, finita])).toEqual([['finito', '2026-02-03']]);
  });
});

describe('date più precise', () => {
  const faro = mio('Il faro di carta', 'Anna Verdi');
  const finita = (fine: string | null, altro: Partial<Lettura> = {}) =>
    creaLettura({ libroId: faro.id, utente: 'anna', stato: 'letto', fine, ...altro });
  const esito = (letture: Lettura[], campi: Campi = {}) => {
    const righe = file({
      Title: 'Il faro di carta',
      Author: 'Anna Verdi',
      'Date Read': '2025/06/10',
      ...campi,
    });
    const { precise, diverse } = datePrecise(dividi(righe, [faro]).presenti, letture);
    return {
      precise: precise.map(({ lettura, fine }) => [lettura.fine, fine]),
      diverse: diverse.map(({ mia, sua }) => [mia, sua]),
    };
  };
  const NULLA = { precise: [], diverse: [] };

  it('si propone il giorno se l’app ha solo lo stesso anno, o lo stesso mese', () => {
    expect(esito([finita('2025')])).toEqual({ precise: [['2025', '2025-06-10']], diverse: [] });
    expect(esito([finita('2025-06')]).precise).toEqual([['2025-06', '2025-06-10']]);
    expect(esito([finita('2019'), finita('2025')]).precise).toEqual([['2025', '2025-06-10']]);
  });

  it('se gli anni non coincidono si mostrano tutti e due', () => {
    expect(esito([finita('2026')])).toEqual({ precise: [], diverse: [['2026', '2025-06-10']] });
  });

  it('non c’è nulla da dire se l’app sa già il giorno, se non c’è una data o se non torna', () => {
    expect(esito([finita('2025-06-10')])).toEqual(NULLA);
    expect(esito([finita('2025-03-01')])).toEqual(NULLA);
    expect(esito([finita('2025-06-10'), finita('2025')])).toEqual(NULLA);
    expect(esito([finita(null)])).toEqual(NULLA);
    expect(esito([])).toEqual(NULLA);
    expect(esito([finita('2025', { inizio: '2025-08' })])).toEqual(NULLA);
    expect(esito([finita('2025')], { 'Date Read': '' })).toEqual(NULLA);
    expect(esito([finita('2025')], { 'Exclusive Shelf': 'to-read' })).toEqual(NULLA);
  });
});
