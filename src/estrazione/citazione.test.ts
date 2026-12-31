import { describe, expect, it } from 'vitest';
import type { RigaOcr } from '../ocr/motore';
import {
  type Contorno,
  componi,
  fotoPocoLeggibile,
  leggiPagina,
  paginaLeggibile,
  sceltaLeggibile,
} from './citazione';

// Una pagina inventata, come la restituisce il motore.

const riga = (
  testo: string,
  y: number,
  campi: Partial<RigaOcr> & { x?: number; w?: number } = {},
) => {
  const { x = 0.1, w = 0.8, ...altro } = campi;
  return { testo, confidenza: 0.99, box: { x, y, w, h: 0.02 }, altezza: 0.02, ...altro };
};

const PAGINA: RigaOcr[] = [
  riga('48', 0.03, { x: 0.1, w: 0.04 }),
  riga('Il faro di carta', 0.03, { x: 0.4, w: 0.2 }),
  riga('La lanterna girava piano, e a ogni giro la stanza di car-', 0.1),
  riga('ta tornava bianca. Ada contò fino a sette, poi si fermò.', 0.13),
  riga('Era tardi.', 0.16, { w: 0.15 }),
  riga('– Non è il mare che fa rumore, – disse il custode, – è la', 0.19, { x: 0.14, w: 0.76 }),
  riga('casa che gli risponde.', 0.22, { w: 0.3 }),
  riga('Nessuno gli credette, ma quella notte tutti lasciarono', 0.25, { x: 0.14, w: 0.76 }),
  riga('la finestra aperta.', 0.28, { w: 0.3 }),
];

const testi = (ocr: RigaOcr[]) => leggiPagina(ocr).righe.map(({ testo }) => testo);

describe('leggere una pagina', () => {
  it('toglie il numero e la testatina, e tiene il numero da parte', () => {
    const { righe, pagina } = leggiPagina(PAGINA);
    expect(pagina).toBe(48);
    expect(righe).toHaveLength(7);
    expect(righe[0]?.testo).toMatch(/^La lanterna/);
  });

  it('il numero può stare in fondo, o attaccato alla testatina, o mancare', () => {
    const corpo = PAGINA.slice(2);
    expect(leggiPagina([...corpo, riga('49', 0.95, { x: 0.48, w: 0.04 })]).pagina).toBe(49);
    const attaccato = leggiPagina([riga('Il faro di carta 151', 0.03, { x: 0.3 }), ...corpo]);
    expect([attaccato.pagina, attaccato.righe.length]).toEqual([151, 7]);
    expect(leggiPagina(corpo).pagina).toBeNull();
  });

  it('un numero dentro il testo non è il numero di pagina', () => {
    const corpo = PAGINA.slice(2);
    const { pagina, righe } = leggiPagina([riga('Era il 1994', 0.07), ...corpo]);
    expect([pagina, righe.length]).toEqual([null, 8]);
  });

  it('riunisce i pezzi della stessa riga, in ordine', () => {
    const spezzata = [
      riga('poi si voltò', 0.131, { x: 0.55, w: 0.35 }),
      riga('Rimase un momento ferma,', 0.13, { w: 0.4 }),
      riga('verso la porta, e uscì senza dire una parola a nessuno', 0.16),
      riga('di quelli che stavano intorno al tavolo ad aspettarla.', 0.19),
    ];
    expect(testi(spezzata)[0]).toBe('Rimase un momento ferma, poi si voltò');
  });

  it('dove il motore ha lasciato due spazi c’era una lineetta', () => {
    expect(testi([riga('disse  e  uscì', 0.1), ...PAGINA.slice(3)])[0]).toBe('disse – e – uscì');
  });

  it('scarta le ombre lette come righe', () => {
    const ombra = { ...riga('IIIIIIII', 0.3), box: { x: 0.95, y: 0.2, w: 0.02, h: 0.6 } };
    const incerta = riga('wq zz', 0.35, { confidenza: 0.4 });
    expect(testi([...PAGINA, ombra, incerta])).toHaveLength(7);
  });
});

describe('comporre il testo', () => {
  const { righe } = leggiPagina(PAGINA);

  it('riunisce le parole spezzate e rispetta i capoversi', () => {
    expect(componi(righe)).toEqual({
      testo:
        'La lanterna girava piano, e a ogni giro la stanza di carta tornava bianca. Ada contò fino a sette, poi si fermò. Era tardi.\n' +
        '– Non è il mare che fa rumore, – disse il custode, – è la casa che gli risponde.\n' +
        'Nessuno gli credette, ma quella notte tutti lasciarono la finestra aperta.',
      dubbi: [],
    });
  });

  it('una riga sola, scelta in mezzo a un capoverso, è una riga sola', () => {
    expect(componi(righe.slice(1, 2)).testo).toMatch(/^ta tornava bianca/);
  });

  it('un trattino vero prima di una maiuscola o di un capoverso resta', () => {
    const due = leggiPagina([riga('nella collana Nord-', 0.1), riga('Sud di quegli anni', 0.13)]);
    expect(componi(due.righe).testo).toBe('nella collana Nord- Sud di quegli anni');
  });

  it('segnala le righe poco sicure e le parole strane, senza correggerle', () => {
    const letta = leggiPagina([
      riga('Una riga incerta che il motore ha letto a fatica', 0.1, { confidenza: 0.95 }),
      riga('Poi una par0la strana in una riga che pareva sicura', 0.13),
      riga('Infine perché città più là: nulla da guardare qui', 0.16),
    ]);
    const { testo, dubbi } = componi(letta.righe);
    expect(dubbi).toEqual(['Una riga incerta che il motore ha letto a fatica', 'par0la']);
    expect(testo).toContain('par0la');
    for (const dubbio of dubbi) expect(testo).toContain(dubbio);
  });

  it('una parola spezzata e dubbia si segnala intera', () => {
    const letta = leggiPagina([riga('girava attorno alla lan-', 0.1), riga('tèrna spenta', 0.13)]);
    expect(componi(letta.righe).dubbi).toEqual(['lantèrna']);
  });
});

describe('dire quando una pagina non si legge', () => {
  it('una pagina letta bene passa, anche con qualche riga incerta', () => {
    expect(paginaLeggibile(leggiPagina(PAGINA))).toBe(true);
    const una = PAGINA.map((r, i) => (i === 4 ? { ...r, confidenza: 0.8 } : r));
    expect(paginaLeggibile(leggiPagina(una))).toBe(true);
  });

  it('troppe righe lette male, o quasi nessun testo, no', () => {
    const male = PAGINA.map((r, i) => (i % 3 === 2 ? { ...r, confidenza: 0.8 } : r));
    expect(paginaLeggibile(leggiPagina(male))).toBe(false);
    expect(paginaLeggibile(leggiPagina([]))).toBe(false);
    expect(paginaLeggibile(leggiPagina([riga('Era tardi.', 0.1)]))).toBe(false);
  });

  it('nemmeno un testo sicuro ma senza una parola comune', () => {
    const pezzi = Array.from({ length: 12 }, (_, i) =>
      riga('rtava ntern bia nca giro stanz lumi fanal', 0.1 + i * 0.03),
    );
    expect(paginaLeggibile(leggiPagina(pezzi))).toBe(false);
  });

  it('delle sole righe scelte si accetta qualche dubbio, non che siano quasi tutte illeggibili', () => {
    const [a, b] = leggiPagina(PAGINA).righe;
    if (!a || !b) throw new Error('mancano le righe');
    expect(sceltaLeggibile([a])).toBe(true);
    expect(sceltaLeggibile([a, { ...b, confidenza: 0.7 }])).toBe(false);
    expect(sceltaLeggibile([])).toBe(false);
  });
});

describe('parole della pagina accanto', () => {
  /** Quindici righe piene, da 0,1 a 0,9 del ritaglio. */
  const piena = Array.from({ length: 15 }, (_, i) =>
    riga(
      i % 2 ? 'e la sera il vento girava intorno al' : 'faro di carta, che non cadeva mai.',
      0.1 + i * 0.03,
    ),
  );
  const contorno = (campi: Partial<Contorno> = {}): Contorno => ({
    lati: () => [0.05, 0.95],
    dubbie: [],
    incerti: false,
    ...campi,
  });
  const sospette = (ocr: RigaOcr[], campi?: Partial<Contorno>) =>
    leggiPagina(ocr, contorno(campi)).righe.flatMap(({ sospetta }, i) => (sospetta ? [i] : []));

  it('una pagina tagliata bene non ha righe sospette, nemmeno i capoversi e le righe corte', () => {
    expect(sospette(piena)).toEqual([]);
    expect(sospette(PAGINA)).toEqual([]);
  });

  it('dove il taglio è incerto si segnalano le righe, e solo quelle', () => {
    expect(sospette(piena, { dubbie: [0.17, 0.2] })).toEqual([2, 3]);
    expect(sospette(piena, { incerti: true })).toHaveLength(15);
  });

  it('una riga che tocca il taglio, che sporge o con un vuoto vicino al lato', () => {
    const con = (i: number, ...nuove: RigaOcr[]) => piena.toSpliced(i, 1, ...nuove);
    const y = 0.1 + 4 * 0.03;
    expect(sospette(con(4, riga('ma', y, { x: 0.052, w: 0.848 })))).toEqual([4]);
    expect(sospette(con(4, riga('no e la sera', y, { x: 0.06, w: 0.84 })))).toEqual([4]);
    const staccata = [riga('se', y, { x: 0.1, w: 0.03 }), riga('la sera', y, { x: 0.2, w: 0.7 })];
    expect(sospette(con(4, ...staccata))).toEqual([4]);
  });

  it('se sono tante non ci si fida più di nessuna', () => {
    const meta = piena.map((r, i) => (i < 5 ? { ...r, box: { ...r.box, x: 0.05, w: 0.85 } } : r));
    expect(sospette(meta)).toHaveLength(15);
  });

  it('una riga sospetta si segnala intera, anche se finisce con una parola spezzata', () => {
    const { righe } = leggiPagina(PAGINA, contorno({ dubbie: [0.11] }));
    const { testo, dubbi } = componi(righe.slice(0, 2));
    expect(dubbi).toEqual(['La lanterna girava piano, e a ogni giro la stanza di car']);
    expect(testo).toContain(dubbi[0]);
  });
});

it('a inizio riga una lineetta attaccata alla parola è di un dialogo', () => {
  expect(testi([riga('-Era tardi, disse.', 0.1)])).toEqual(['- Era tardi, disse.']);
});

it('un segno letto male sotto la pagina non è il suo numero', () => {
  const pagina = [...PAGINA.slice(2), riga('49', 0.8), { ...riga('2', 0.95), confidenza: 0.55 }];
  expect(leggiPagina(pagina).pagina).toBe(49);
});

describe('una foto venuta male', () => {
  /** Venti righe, di cui poco sicure quelle indicate. */
  const pagina = (incerte: number[], testo = 'e la sera il vento girava intorno') =>
    leggiPagina(
      Array.from({ length: 20 }, (_, i) => ({
        ...riga(testo, 0.1 + i * 0.03),
        confidenza: incerte.includes(i) ? 0.95 : 0.99,
      })),
    ).righe;
  const male = (righe: ReturnType<typeof pagina>, da: number, a: number) =>
    fotoPocoLeggibile(righe.slice(da, a), righe);

  it('lo è se più di metà delle righe scelte è poco sicura, e sono almeno quattro', () => {
    const righe = pagina([2, 3, 4, 5]);
    expect(male(righe, 2, 9)).toBe(true);
    expect(male(righe, 2, 10)).toBe(false);
    expect(male(righe, 2, 5)).toBe(false);
  });

  it('per poche righe conta anche il resto della pagina', () => {
    const righe = pagina([1, 2, 4, 6, 8, 10, 12]);
    expect(male(righe, 1, 2)).toBe(true);
    expect(male(righe, 1, 3)).toBe(true);
    expect(male(righe, 13, 16)).toBe(false);
  });

  it('non lo è per i nomi stranieri, che si segnalano anche se letti bene', () => {
    const righe = pagina([], 'e la sera Zòrimov girava intorno');
    expect(componi(righe).dubbi).not.toEqual([]);
    expect(male(righe, 0, 20)).toBe(false);
  });
});
