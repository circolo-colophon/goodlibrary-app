import { describe, expect, it } from 'vitest';
import { conGeneri, GENERI, genereSimile, generiDaProporre, haGenere, nuovoGenere } from './generi';

const libro = (autore: string, ...generi: string[]) => ({ autori: [autore], generi });
const NUOVO = libro('Ada Moro');

describe('generiDaProporre', () => {
  it('senza altri libri è l’elenco comune', () => {
    expect(generiDaProporre([], NUOVO)).toEqual([...GENERI]);
  });

  it('prima quelli dello stesso autore, poi i più usati, poi gli altri', () => {
    const libri = [
      libro('Bruno Bianchi', 'Storia'),
      libro('Bruno Bianchi', 'Storia', 'Viaggi'),
      libro('Bruno Bianchi', 'Storia', 'Viaggi', 'Gotico'),
      libro('ADA MORO', 'Teatro'),
      libro('Ada Moro', 'Poesia', 'Teatro'),
    ];
    const proposti = generiDaProporre(libri, NUOVO);
    expect(proposti.slice(0, 6)).toEqual([
      'Teatro',
      'Poesia',
      'Storia',
      'Viaggi',
      'Gotico',
      'Romanzo',
    ]);
    expect(proposti).toHaveLength(GENERI.length + 1);
  });

  it('un genere inventato c’è finché un libro lo usa', () => {
    expect(generiDaProporre([libro('B', 'Gotico')], NUOVO)).toContain('Gotico');
    expect(generiDaProporre([libro('B')], NUOVO)).not.toContain('Gotico');
  });

  it('due grafie sono un pulsante solo, con il nome comune o quello più usato', () => {
    const libri = [libro('B', 'romanzo', 'gotico'), libro('B', 'Gotico'), libro('B', 'gotico')];
    const proposti = generiDaProporre(libri, NUOVO);
    expect(proposti.filter((g) => /^(romanzo|gotico)$/i.test(g))).toEqual(['gotico', 'Romanzo']);
  });

  it('quelli che il libro ha già vengono per primi, nel loro ordine', () => {
    const mio = libro('Ada Moro', 'Gotico', 'viaggi');
    expect(generiDaProporre([libro('Ada Moro', 'Teatro')], mio).slice(0, 3)).toEqual([
      'Gotico',
      'Viaggi',
      'Teatro',
    ]);
  });
});

describe('genereSimile', () => {
  const NOTI = [...GENERI, 'Noir nordico'];
  it.each([
    ['ROMANZO', 'Romanzo'],
    [' giallo e  Thriller', 'Giallo e thriller'],
  ])('«%s» è già «%s»', (scritto, nome) => {
    expect(genereSimile(scritto, NOTI)).toEqual({ nome, uguale: true });
  });

  it.each([
    ['gialli', 'Giallo e thriller'],
    ['Libri gialli', 'Giallo e thriller'],
    ['thriller', 'Giallo e thriller'],
    ['racconto', 'Racconti'],
    ['romanzi', 'Romanzo'],
    ['Romanzi storici', 'Romanzo storico'],
    ['storie', 'Storia'],
    ['diario', 'Lettere e diari'],
    ['autobiografia', 'Biografie e memorie'],
    ['Saggi', 'Saggistica'],
    ['fantascenza', 'Fantascienza'],
    ['noir nordici', 'Noir nordico'],
  ])('«%s» fa proporre «%s»', (scritto, nome) => {
    expect(genereSimile(scritto, NOTI)).toEqual({ nome, uguale: false });
  });

  it.each(['Gotico', 'Romanzo rosa', 'Storia della musica', 'Arte', 'Cucina', 'e', '!'])(
    '«%s» è nuovo',
    (scritto) => {
      expect(genereSimile(scritto, NOTI)).toBeNull();
    },
  );
});

it('conGeneri mette e toglie solo ciò che si è toccato, senza doppioni', () => {
  const suoi = ['romanzo', 'Mare'];
  expect(conGeneri(suoi, [['Romanzo', true]])).toBe(suoi);
  expect(
    conGeneri(suoi, [
      ['Romanzo', false],
      ['Storia', true],
      ['Teatro', false],
    ]),
  ).toEqual(['Mare', 'Storia']);
  expect(haGenere(suoi, 'MARE')).toBe(true);
});

it('un genere nuovo comincia con la maiuscola, e non ha virgole', () => {
  expect(nuovoGenere('  gotico   rurale ')).toEqual({ nome: 'Gotico rurale' });
  expect(nuovoGenere('arte, musica')).toHaveProperty('errore');
  expect(nuovoGenere(' … ')).toHaveProperty('errore');
});
