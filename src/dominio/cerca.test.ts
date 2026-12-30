import { describe, expect, it } from 'vitest';
import { cerca, testoDi, unErrore } from './cerca';
import { creaLettura, creaLibro } from './crea';
import { cercaVoci, componiLibreria, preparaRicerca } from './libreria';
import type { Lettura, Libro } from './schemi';

const libro = (campi: Partial<Libro> & { titolo: string }) => creaLibro(campi, 'anna');
const SALE = libro({
  titolo: 'L’età del sale',
  sottotitolo: 'Cronache di un’isola',
  autori: ['Šárka Dvořák'],
  traduttori: ['Livia Pontile'],
  curatori: ['Elio Cadorin'],
  editore: 'Edizioni del Molo',
  collana: 'Le bussole',
  titoloOriginale: 'Věk soli',
  generi: ['Fantascienza'],
});
const TUTTI = [
  SALE,
  libro({ titolo: 'Perché no?', autori: ['Łucja Nowak'] }),
  libro({ titolo: 'Il guardiano del faro', autori: ['J.R.R. Moretti'] }),
  libro({ titolo: 'Carte da gioco', autori: ['Ada D’Angelo'] }),
  libro({ titolo: 'Il 1984 di Bruno', autori: ['Bruno Bianchi'] }),
];
const trova = (cercato: string) => {
  const { voci, simili } = cerca(TUTTI, cercato, (l) => [testoDi(l)]);
  return { titoli: voci.map(({ titolo }) => titolo), simili };
};
const esatto = (...titoli: string[]) => ({ titoli, simili: false });
const simile = (...titoli: string[]) => ({ titoli, simili: true });

describe('cerca', () => {
  it('guarda in ogni campo', () => {
    for (const cercato of [
      'sale',
      'cronache',
      'dvorak',
      'pontile',
      'cadorin',
      'molo',
      'bussole',
      'vek soli',
      'fantascienza',
    ]) {
      expect(trova(cercato), cercato).toEqual(esatto(SALE.titolo));
    }
  });

  it('non bada ad accenti, maiuscole, apostrofi e punti', () => {
    for (const cercato of ['PERCHE', 'perché', 'lucja', 'Łucja', 'no?']) {
      expect(trova(cercato).titoli, cercato).toContain('Perché no?');
    }
    for (const cercato of ['l’età', "l'eta", 'leta', 'L ETÀ', 'un’isola', 'unisola']) {
      expect(trova(cercato), cercato).toEqual(esatto(SALE.titolo));
    }
    for (const cercato of ["d'angelo", 'dangelo', 'D’Angelo', 'angelo']) {
      expect(trova(cercato), cercato).toEqual(esatto('Carte da gioco'));
    }
    for (const cercato of ['jrr', 'J.R.R.', 'J. R. R. Moretti', 'j r r moretti']) {
      expect(trova(cercato), cercato).toEqual(esatto('Il guardiano del faro'));
    }
  });

  it('più parole in qualunque ordine, anche a metà e da campi diversi', () => {
    for (const cercato of ['sale dvorak', 'dvorak sale eta', 'molo  sal ', 'fantas livia']) {
      expect(trova(cercato), cercato).toEqual(esatto(SALE.titolo));
    }
    expect(trova('sale nowak')).toEqual(esatto());
  });

  it('un errore di battitura nelle parole lunghe, e lo dice', () => {
    for (const cercato of [
      'guardiamo', // sbagliata
      'guardano', // mancante
      'guarddiano', // di troppo
      'gaurdiano', // scambiate
      'huardiano', // la prima
      'guardiani', // l'ultima
      'guartia', // mentre si scrive
      'faro moretit',
    ]) {
      expect(trova(cercato), cercato).toEqual(simile('Il guardiano del faro'));
    }
    expect(trova('dvorka età')).toEqual(simile(SALE.titolo));
  });

  it('non di più: due errori, parole corte e numeri', () => {
    for (const cercato of ['guartiamo', 'sade', 'fari', '1985', 'nowk']) {
      expect(trova(cercato), cercato).toEqual(esatto());
    }
  });

  it('se la parola giusta c’è, quelle simili non compaiono', () => {
    const libri = [libro({ titolo: 'Carta' }), libro({ titolo: 'Carte' })];
    const { voci, simili } = cerca(libri, 'carta', (l) => [testoDi(l)]);
    expect([voci.map(({ titolo }) => titolo), simili]).toEqual([['Carta'], false]);
  });

  it('senza parole ci sono tutti', () => {
    for (const cercato of ['', '  ', '?!']) expect(trova(cercato).titoli).toHaveLength(5);
  });

  it('unErrore è una sola correzione, non due', () => {
    expect(unErrore('neve', 'neve')).toBe(true);
    expect(unErrore('levante', 'levantino')).toBe(true);
    expect(unErrore('silenzoi', 'silenzio')).toBe(true);
    expect(unErrore('slienzoi', 'silenzio')).toBe(false);
    expect(unErrore('silenziosi', 'silenzio')).toBe(false);
  });
});

describe('cercaVoci', () => {
  const lettura = (campi: Partial<Lettura>, utente = 'anna') =>
    creaLettura({ libroId: SALE.id, utente, stato: 'letto', ...campi });
  const voci = componiLibreria(
    TUTTI,
    [
      lettura({ etichette: ['Vacanze'], recensione: 'Una noia mortale.' }),
      lettura({ etichette: ['da rileggere'] }),
      lettura({ etichette: ['segretissimo'], recensione: 'Capolavoro' }, 'bea'),
    ],
    'anna',
  );
  const quanti = (cercato: string, recensioni = false) =>
    cercaVoci(voci, cercato, recensioni).voci.length;

  it('trova le etichette di ogni lettura, ma solo di chi ha la libreria', () => {
    expect(quanti('vacanze')).toBe(1);
    expect(quanti('rileggere sale')).toBe(1);
    expect(quanti('segretissimo')).toBe(0);
  });

  it('nelle recensioni solo se lo si chiede', () => {
    expect(quanti('noia')).toBe(0);
    expect(quanti('noia', true)).toBe(1);
    expect(quanti('dvorak noia', true)).toBe(1);
    expect(quanti('capolavoro', true)).toBe(0);
  });
});

it('con 2.000 libri risponde in meno di 100 ms', () => {
  let seme = 7;
  const pesca = (da: string[]) => {
    seme = (seme * 48_271) % 2_147_483_647;
    return da[seme % da.length] ?? '';
  };
  const parole = 'faro sale inverno giardino silenzio orologio bugiardi montagna attesa età'.split(
    ' ',
  );
  const cognomi = Array.from({ length: 300 }, (_, i) => `${pesca(parole)}${pesca(parole)}${i}`);
  const libri = Array.from({ length: 2000 }, () =>
    libro({
      titolo: `L’${pesca(parole)} ${pesca(parole)} ${pesca(parole)}`,
      sottotitolo: `Storia di ${pesca(parole)} e ${pesca(parole)}`,
      autori: [`Šárka ${pesca(cognomi)}`],
      traduttori: [`Łucja ${pesca(cognomi)}`],
      editore: 'Edizioni del Molo',
      collana: 'Le bussole',
      titoloOriginale: `${pesca(parole)} ${pesca(parole)}`,
      generi: ['Romanzo', 'Fantascienza'],
    }),
  );
  const recensione = 'Una lunga attesa, raccontata con calma. '.repeat(25);
  const voci = componiLibreria(
    libri,
    libri.map(({ id }) => creaLettura({ libroId: id, utente: 'anna', stato: 'letto', recensione })),
    'anna',
  );
  const misura = (cercato: string, recensioni: boolean) => {
    const inizio = performance.now();
    cercaVoci(voci, cercato, recensioni);
    return performance.now() - inizio;
  };
  const inizio = performance.now();
  preparaRicerca(voci);
  const preparazione = performance.now() - inizio;
  const tempi = {
    prima: misura('silenzio', false),
    poi: misura('silenzio inverno', false),
    // Il caso peggiore: nessuna corrispondenza esatta, quindi si guarda ogni parola.
    errori: misura('silemzio invermo giatdino', false),
    recensioni: misura('silemzio raccomtata', true),
  };
  console.info(
    `Ricerca scritta tra 2.000 libri: preparazione ${preparazione.toFixed(1)} ms, ${Object.entries(
      tempi,
    )
      .map(([nome, ms]) => `${nome} ${ms.toFixed(1)} ms`)
      .join(', ')}`,
  );
  // Su GitHub le macchine sono più lente, e non sempre uguali: il limite si allarga solo lì.
  const limite = 100 * Number(import.meta.env.VITE_LENTEZZA ?? 1);
  // Succede aprendo la ricerca, non scrivendo.
  expect(preparazione).toBeLessThan(5 * limite);
  for (const ms of Object.values(tempi)) expect(ms).toBeLessThan(limite);
}, 30_000);
