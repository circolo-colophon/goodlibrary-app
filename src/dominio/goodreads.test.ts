import { describe, expect, it } from 'vitest';
import {
  inTesto,
  LIBRI_MASSIMI,
  leggiGoodreads,
  PESO_MASSIMO,
  scaffaleNoto,
  testoSemplice,
} from './goodreads';
import { type Campi, esportazione } from './goodreadsFinto';

const leggi = (...libri: Campi[]) => leggiGoodreads(esportazione(libri));
const una = (campi: Campi) => {
  const [riga] = leggi({ Title: 'Il faro di carta', Author: 'Anna Verdi', ...campi }).righe;
  if (!riga) throw new Error('nessuna riga');
  return riga;
};

describe('le colonne di Goodreads', () => {
  it('un libro completo', () => {
    expect(
      una({
        Title: 'Il faro di carta: Storia di una guardiana (Le lanterne, #2)',
        Author: 'Anna    Verdi',
        'Additional Authors': 'Ada Moro, Nives Cadorin',
        ISBN: '8800000019',
        ISBN13: '9788800000017',
        'My Rating': '4',
        Publisher: 'Edizioni del Molo ',
        'Number of Pages': '320',
        'Year Published': '1994',
        'Original Publication Year': '1901',
        'Date Read': '2025/06/01',
        Bookshelves: 'da-rileggere, mare',
      }),
    ).toEqual({
      codice: '1000',
      titolo: 'Il faro di carta',
      sottotitolo: 'Storia di una guardiana',
      autore: 'Anna Verdi',
      altro: 'Serie: Le lanterne, #2',
      editore: 'Edizioni del Molo',
      annoEdizione: 1994,
      pagine: 320,
      isbn: '9788800000017',
      scaffale: 'read',
      etichette: ['da-rileggere', 'mare'],
      voto: 4,
      abbassato: false,
      fine: '2025-06-01',
      recensione: '',
      spoiler: false,
    });
  });

  it.each([
    ['Mare', 'Mare', null, null],
    ['Vento (quasi) forte', 'Vento (quasi) forte', null, null],
    ['Vento (quasi)', 'Vento (quasi)', null, null],
    ['Ore 3:10', 'Ore 3:10', null, null],
    ['Atlante : mappe : rotte', 'Atlante', 'mappe : rotte', null],
    ['Neve (I monti #1-3)', 'Neve', null, 'Serie: I monti #1-3'],
    ['(Solo serie, #1)', '(Solo serie, #1)', null, null],
  ])('titolo «%s»', (scritto, titolo, sottotitolo, altro) => {
    expect(una({ Title: scritto })).toMatchObject({ titolo, sottotitolo, altro });
  });

  it.each([
    ['0', null, false],
    ['', null, false],
    ['5.0', 5, false],
    ['3.5', 3.5, false],
    ['4.75', 4.5, true],
    ['2,25', 2, true],
    ['0.25', 0.5, true],
    ['7', null, false],
    ['bello', null, false],
  ])('voto «%s»', (scritto, voto, abbassato) => {
    expect(una({ 'My Rating': scritto })).toMatchObject({ voto, abbassato });
  });

  it('un ISBN vuoto o rovinato da un foglio di calcolo non c’è; a 10 cifre vale', () => {
    expect(una({}).isbn).toBeNull();
    expect(una({ ISBN13: '9,7888E+12' }).isbn).toBeNull();
    expect(una({ ISBN13: '9,7888E+12', ISBN: '880000001x' }).isbn).toBe('880000001X');
  });

  it('senza la data di fine resta vuota: quella di aggiunta non si usa mai', () => {
    expect(una({ 'Date Added': '2024/05/06' }).fine).toBeNull();
    expect(una({ 'Date Read': '2024/02/31' }).fine).toBeNull();
  });

  it('gli scaffali principali non diventano etichette, nemmeno quelli inventati', () => {
    const { righe } = leggi(
      { Title: 'A uno', Bookshelves: 'to-read, mare', 'Exclusive Shelf': 'to-read' },
      { Title: 'B due', Bookshelves: 'dnf, in-prestito', 'Exclusive Shelf': 'dnf' },
      { Title: 'C tre', Bookshelves: 'in-prestito', 'Exclusive Shelf': 'in-prestito' },
    );
    expect(righe.map(({ etichette }) => etichette)).toEqual([['mare'], [], []]);
  });

  it.each([
    ['read', 'letto'],
    ['currently-reading', 'in-lettura'],
    ['to-read', 'desiderato'],
    ['did-not-finish', 'abbandonato'],
    ["didn't finish", 'abbandonato'],
    ['DNF', 'abbandonato'],
    ['non-finiti', 'abbandonato'],
    ['lasciati-a-metà', 'abbandonato'],
    ['in-prestito', null],
    ['', null],
  ])('scaffale «%s»', (nome, dove) => expect(scaffaleNoto(nome)).toBe(dove));

  it('conta le note private, ma non ne porta via il testo', () => {
    const file = leggi({ Title: 'Mare', 'Private Notes': 'non dirlo' }, { Title: 'Neve' });
    expect(file.note).toBe(1);
    expect(JSON.stringify(file)).not.toContain('non dirlo');
  });
});

describe('le recensioni', () => {
  it.each([
    ['Bello.<br/><br/>Da <b>rileggere</b>.', 'Bello.\n\nDa rileggere.'],
    ['<p>Uno</p><p>Due</p>', 'Uno\n\nDue'],
    ['Uno\r\nDue', 'Uno\nDue'],
    ['1 &lt; 2 &amp;amp; perch&#233; <3', '1 < 2 &amp; perché <3'],
    ['<a href="https://esempio.it">qui</a>', 'qui'],
    ['&lt;script&gt;alert(1)&lt;/script&gt;', '<script>alert(1)</script>'],
    ['&#0;&#x110000;&boh;', '&boh;'],
  ])('%s', (html, testo) => expect(testoSemplice(html)).toBe(testo));

  it('lo spoiler si rispetta, dalla colonna o dal testo', () => {
    expect(una({ 'My Review': 'Muore.', Spoiler: 'true' }).spoiler).toBe(true);
    expect(una({ 'My Review': '<spoiler>Muore.</spoiler>' })).toMatchObject({
      recensione: 'Muore.',
      spoiler: true,
    });
    expect(una({ 'My Review': 'Bello.' }).spoiler).toBe(false);
    expect(una({ Spoiler: 'true' }).spoiler).toBe(false);
  });
});

describe('file difficili', () => {
  it('virgolette, virgole e a capo dentro i testi', () => {
    const { righe, illeggibili } = leggi(
      { Title: 'Il "faro", di carta', 'My Review': 'Uno,\n2000,due\n"tre"' },
      { Title: 'Mare' },
    );
    expect(righe.map(({ titolo }) => titolo)).toEqual(['Il "faro", di carta', 'Mare']);
    expect(righe[0]?.recensione).toBe('Uno,\n2000,due\n"tre"');
    expect(illeggibili).toEqual([]);
  });

  it('le colonne si cercano per nome: in un altro ordine, con altre in più, in fondo Windows', () => {
    const colonne = ['Exclusive Shelf', 'Average Rating', 'Author', 'Title', 'Book Id'];
    const testo = esportazione([{ Title: 'Mare', Author: 'Ada Moro' }], colonne);
    for (const uno of [testo, `\uFEFF${testo.replaceAll('\n', '\r\n')}`]) {
      expect(leggiGoodreads(uno).righe).toMatchObject([{ titolo: 'Mare', autore: 'Ada Moro' }]);
    }
  });

  it('una riga incompleta si salta e si dice quale; le altre restano', () => {
    const [testa, a, b, c] = esportazione([{ Title: 'A' }, { Title: 'B' }, { Title: 'C' }]).split(
      '\n',
    );
    const file = leggiGoodreads([testa, a, '77,Tronca,Ada', b, 'boh', '', c].join('\n'));
    expect(file.righe.map(({ titolo }) => titolo)).toEqual(['A', 'B', 'C']);
    expect(file.illeggibili).toEqual([
      { riga: 3, titolo: 'Tronca' },
      { riga: 5, titolo: null },
    ]);
  });

  it('virgolette mai chiuse non portano via i libri dopo', () => {
    const [testa, a, b, c] = esportazione([
      { Title: 'A' },
      { Title: 'B, due' },
      { Title: 'C, tre' },
    ]).split('\n') as [string, string, string, string];
    const rotta = b.replace('B, due"', 'B, due');
    for (const righe of [
      [testa, a, rotta, c],
      [testa, a, c, rotta],
    ]) {
      const file = leggiGoodreads(righe.join('\n'));
      expect(file.righe.map(({ titolo }) => titolo)).toEqual(['A', 'C, tre']);
      expect(file.illeggibili).toHaveLength(1);
    }
  });

  it('senza titolo, o con un testo smisurato, non si importa', () => {
    const file = leggi(
      { Title: ' ' },
      { Title: 'Mare', 'My Review': 'a'.repeat(100_001) },
      { Title: 'x'.repeat(5_001) },
      { Title: 'Neve' },
    );
    expect(file.righe.map(({ titolo }) => titolo)).toEqual(['Neve']);
    expect(file.illeggibili.map(({ riga }) => riga)).toEqual([2, 3, 4]);
  });

  it('lo stesso libro scritto due volte vale una volta', () => {
    const file = leggi({ 'Book Id': '5', Title: 'Mare' }, { 'Book Id': '5', Title: 'Mare' });
    expect(file).toMatchObject({ ripetute: 1, righe: [{ titolo: 'Mare' }] });
  });

  it.each([
    ['vuoto', ''],
    ['un altro testo', 'ciao'],
    ['un altro sito', 'Title,Authors,ISBN/UID,Read Status\nMare,Ada Moro,,read\n'],
    ['una pagina', '<!DOCTYPE html><title>Goodreads</title>'],
    ['virgolette aperte', '"Book Id,Title'],
  ])('rifiuta un file che non è di Goodreads: %s', (_, testo) => {
    expect(() => leggiGoodreads(testo)).toThrow(/non è il file di Goodreads.*Non è cambiato nulla/);
  });

  it('dice se non c’è nessun libro, se sono troppi o se pesa troppo', () => {
    expect(() => leggi()).toThrow('nessun libro');
    const tanti = Array.from({ length: LIBRI_MASSIMI + 1 }, (_, i) => ({ Title: `Libro ${i}` }));
    expect(() => leggi(...tanti)).toThrow('troppi');
    expect(() => inTesto(new Uint8Array(PESO_MASSIMO + 1))).toThrow('troppo grande');
  });

  it('gli accenti si leggono anche se il file è stato risalvato alla vecchia maniera', () => {
    expect(inTesto(new TextEncoder().encode('perché Łucja'))).toBe('perché Łucja');
    expect(inTesto(new Uint8Array([0x70, 0x65, 0x72, 0x63, 0x68, 0xe9]))).toBe('perché');
  });
});
