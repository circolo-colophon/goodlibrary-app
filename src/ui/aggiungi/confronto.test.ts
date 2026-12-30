import { describe, expect, it } from 'vitest';
import { creaLibro } from '../../dominio/crea';
import { improntaDi, impronteDi } from '../../dominio/impronta';
import { casuale, copertinaInventata, rifotografata } from '../../dominio/improntaFinta';
import { type Letto, ritrova } from '../../dominio/ritrova';
import type { Libro } from '../../dominio/schemi';
import type { RigaIngresso } from '../../estrazione/tipi';
import { lettoDaCopertina } from './confronto';

// Tutti inventati: titoli simili, stesso autore, volumi di una serie, stessa collana.
const TITOLI: [titolo: string, autore: string, editore?: string][] = [
  ['Il faro di carta', 'Anna Verdi'],
  ['Il faro di sale', 'Anna Verdi'],
  ['Il faro', 'Anna Verdi'],
  ['La casa del faro', 'Anna Verdi'],
  ['Il faro di carta', 'Bruno Neri'],
  ['Quello che resta della neve', 'Nives Cadorin'],
  ['Quello che resta', 'Nives Cadorin'],
  ['La neve', 'Ada Moro'],
  ['La neve nera', 'Ada Moro'],
  ['Neve', 'Nives Cadorin'],
  ['Il ciclo del sale, volume primo', 'Ettore Salina'],
  ['Il ciclo del sale, volume secondo', 'Ettore Salina'],
  ['Il ciclo del sale, volume terzo', 'Ettore Salina'],
  ['Le maree I', 'Ettore Salina'],
  ['Le maree II', 'Ettore Salina'],
  ['Storia di un ponte', 'Ines Falco'],
  ['Storia di un ponte rosso', 'Ines Falco'],
  ['Storie di ponti', 'Ines Falco'],
  ['Il ponte', 'Ivo Falco'],
  ['Mare', 'Ivo Falco'],
  ['Mare aperto', 'Livia Pasini'],
  ['Il mare aperto di notte', 'Livia Pasini'],
  ['Notte', 'Livia Pasini'],
  ['La notte dei tamburi', 'Teo Barlassina'],
  ['La notte dei tarocchi', 'Teo Barlassina'],
  ['I tamburi della notte', 'Marta Ozieri'],
  ['Lettere da Trebisonda', 'Marta Ozieri'],
  ['Lettere a Trebisonda', 'Šárka Dvořák'],
  ['Le città sommerse', 'Šárka Dvořák'],
  ['La città sommersa', 'Teo Barlassina'],
  ['Anatomia di un inverno', 'Olmo Quadri'],
  ['Anatomia di un’estate', 'Olmo Quadri'],
  ['L’inverno', 'Olmo Quadri'],
  ['Undici stanze', 'Rosa Ghiberti'],
  ['Dodici stanze', 'Rosa Ghiberti'],
  ['Le stanze', 'Rosa Ghiberti'],
  ['Il guardiano delle acque', 'Dario Lunghi'],
  ['La guardiana delle acque', 'Dario Lunghi'],
  ['Acque', 'Dario Lunghi'],
  ['Manuale per attraversare il deserto', 'Gemma Orsi'],
  ['Il deserto', 'Gemma Orsi'],
  ['Attraversare', 'Pia Zorzi'],
  ['Vento di traverso', 'Pia Zorzi'],
  ['Trattato sul vento', 'Pia Zorzi'],
];
const LIBRI = TITOLI.map(([titolo, autore, editore = 'Edizioni del Molo']) =>
  creaLibro({ titolo, autori: [autore], editore }, 'anna'),
);

const SIMILI: Record<string, string> = { O: '0', I: 'l', E: 'F', A: 'Á', R: 'P', N: 'H', S: '5' };

/** Le righe lette da una copertina: autore, titolo a pezzi, editore; una lettera ogni tanto sbagliata. */
function leggi(titolo: string, autore: string, seme: number, errori = 0.06): RigaIngresso[] {
  const caso = casuale(seme);
  const sporca = (testo: string) =>
    [...testo.toUpperCase()].map((c) => (caso() < errori ? (SIMILI[c] ?? c) : c)).join('');
  const righe: string[] = [];
  for (const parola of titolo.split(' ')) {
    const ultima = righe.at(-1);
    if (ultima && `${ultima} ${parola}`.length <= 14) righe[righe.length - 1] += ` ${parola}`;
    else righe.push(parola);
  }
  const riga = (testo: string, y: number, altezza: number): RigaIngresso => ({
    testo,
    confidenza: 0.96,
    box: { x: 0.2, y, w: Math.min(0.75, testo.length * altezza * 0.8), h: altezza },
  });
  return [
    riga(sporca(autore), 0.1, 0.032),
    ...righe.map((testo, i) => riga(sporca(testo), 0.24 + i * 0.075, 0.058)),
    riga('Edizioni del Molo', 0.92, 0.016),
  ];
}

const cerca = (letto: Letto, libri: Libro[], foto: Int8Array[] | null = null) =>
  ritrova(letto, foto, libri, 'anna', (l) => {
    const i = LIBRI.indexOf(l);
    return i < 0 ? null : (IMPRONTE[i] ?? null);
  });
const IMPRONTE = LIBRI.map((_, i) => improntaDi(copertinaInventata(i + 10)));
const NULLA: Letto = { titolo: '', autori: [], righe: [], sicuro: false };

describe('ritrovare un libro dal testo della copertina', () => {
  it('non propone mai per primo un libro diverso, anche con gli errori dell’OCR', () => {
    expect(LIBRI.length).toBeGreaterThanOrEqual(40);
    const [sbagliati, persi]: [string[], string[]] = [[], []];
    for (const [i, libro] of LIBRI.entries()) {
      for (const seme of [1, 2, 3]) {
        const righe = leggi(libro.titolo, libro.autori[0] ?? '', i * 10 + seme);
        const primo = cerca(lettoDaCopertina(righe), LIBRI)[0]?.libro;
        if (primo !== libro) {
          const letto = righe.map((r) => r.testo).join(' / ');
          (primo ? sbagliati : persi).push(`${letto} -> ${primo?.titolo}, ${primo?.autori}`);
        }
      }
    }
    expect(sbagliati).toEqual([]);
    // Si perde solo qualche titolo di una parola corta, letta male: lì aiuta l'immagine.
    expect(persi.length, persi.join('; ')).toBeLessThanOrEqual((LIBRI.length * 3) / 20);
  });

  it('non propone nulla quando il libro non c’è', () => {
    const falsi: string[] = [];
    for (const [i, libro] of LIBRI.entries()) {
      const righe = leggi(libro.titolo, libro.autori[0] ?? '', i, 0);
      const trovati = cerca(
        lettoDaCopertina(righe),
        LIBRI.filter((l) => l !== libro),
      );
      if (trovati.length) falsi.push(`${libro.titolo} -> ${trovati.map((t) => t.libro.titolo)}`);
    }
    // Al massimo un falso allarme ogni venti libri nuovi.
    expect(falsi.length, falsi.join('; ')).toBeLessThanOrEqual(LIBRI.length / 20);
  });

  it('due volumi di una serie non sono mai lo stesso libro', () => {
    for (const [nuovo, altro] of [
      ['Il ciclo del sale, volume primo', 'Il ciclo del sale, volume secondo'],
      ['Le maree I', 'Le maree II'],
    ]) {
      const libro = LIBRI.find((l) => l.titolo === altro) as Libro;
      const letto = { titolo: nuovo ?? '', autori: libro.autori, righe: [], sicuro: true };
      expect(cerca(letto, [libro])).toEqual([]);
      expect(cerca({ ...letto, titolo: libro.titolo }, [libro])).toHaveLength(1);
    }
  });

  it('se si è scelta un’altra riga come titolo, basta che quello giusto sia in copertina', () => {
    const [libro] = LIBRI as [Libro];
    const righe = ['ANNA VERDI', 'IL FARO', 'DI CARTA', 'Romanzo vincitore del Premio Boa'];
    const letto = { titolo: righe[3] ?? '', autori: ['Anna Verdi'], righe, sicuro: true };
    expect(cerca(letto, LIBRI)[0]?.libro).toBe(libro);
  });

  it('chi scrive a mano trova il libro anche senza dire l’autore', () => {
    const letto = { ...NULLA, titolo: 'le citta sommerse', sicuro: true };
    expect(cerca(letto, LIBRI)[0]?.libro.titolo).toBe('Le città sommerse');
    expect(cerca({ ...letto, autori: ['Bruno Neri'] }, LIBRI)).toEqual([]);
  });
});

describe('ritrovarlo dall’immagine', () => {
  const [libro] = LIBRI as [Libro];
  const foto = impronteDi(
    rifotografata(copertinaInventata(10), { gradi: 2, luce: [0.8, 0.75, 0.6] }),
    true,
  );

  it('basta da sola, se l’OCR ha letto un titolo completamente diverso', () => {
    const letto = lettoDaCopertina(
      leggi('Xqzw krt', 'Ghv Plmn', 1).map((r) => ({ ...r, confidenza: 0.6 })),
    );
    expect(cerca(letto, LIBRI)).toEqual([]);
    const trovati = cerca(letto, LIBRI, foto);
    expect(trovati[0]).toMatchObject({ libro, mio: true, altraGrafica: false });
    // Lo stesso se non ha letto proprio nulla.
    expect(cerca(NULLA, LIBRI, foto)[0]?.libro).toBe(libro);
  });

  it('non basta se titolo e autore si leggono bene e sono di un altro libro', () => {
    const letto = lettoDaCopertina(leggi('Vento di traverso', 'Pia Zorzi', 1, 0));
    expect(letto.sicuro).toBe(true);
    expect(cerca(letto, [libro], foto)).toEqual([]);
    expect(cerca({ ...letto, sicuro: false }, [libro], foto)).toHaveLength(1);
  });

  it('una copertina diversa con lo stesso titolo fa pensare a un’altra edizione', () => {
    const letto = lettoDaCopertina(leggi(libro.titolo, 'Anna Verdi', 1, 0));
    const altra = impronteDi(copertinaInventata(999), true);
    expect(cerca(letto, LIBRI, altra)[0]).toMatchObject({ libro, altraGrafica: true });
  });
});

describe('di chi sono i libri proposti', () => {
  const originale = creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, 'bea');
  const copia = (di: string): Libro => ({
    ...creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, di),
    copiaDi: originale.id,
  });
  const letto = { titolo: 'Il faro di carta', autori: ['Anna Verdi'], righe: [], sicuro: true };

  it('le copie dello stesso libro sono una proposta sola', () => {
    const trovati = cerca(letto, [originale, copia('carlo')]);
    expect(trovati).toHaveLength(1);
    expect(trovati[0]?.altri).toHaveLength(1);
    expect(trovati[0]?.mio).toBe(false);
  });

  it('se ce l’ho già, quelli degli amici non contano', () => {
    const mio = copia('anna');
    const trovati = cerca(letto, [originale, copia('carlo'), mio]);
    expect(trovati.map((t) => t.libro)).toEqual([mio]);
    expect(trovati[0]?.altri).toEqual([]);
  });

  it('al massimo tre', () => {
    const tanti = ['b', 'c', 'd', 'e'].map((di) =>
      creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, di),
    );
    expect(cerca(letto, tanti)).toHaveLength(3);
  });
});

it('con 2.000 libri impiega meno di 300 ms', () => {
  const caso = casuale(5);
  const parole = TITOLI.flatMap(([t]) => t.split(' '));
  const pesca = () => parole[Math.floor(caso() * parole.length)] ?? '';
  const tanti = Array.from({ length: 2000 }, (_, i) =>
    creaLibro(
      {
        titolo: `${pesca()} ${pesca()} ${pesca()} ${i}`,
        autori: [`${pesca()} ${pesca()}`],
        editore: 'Edizioni del Molo',
      },
      i % 2 ? 'anna' : 'bea',
    ),
  );
  const impronte = tanti.map((_, i) => IMPRONTE[i % IMPRONTE.length] ?? null);
  const di = new Map(tanti.map((l, i) => [l, impronte[i] ?? null]));
  // Senza bordi: è il caso con più impronte da confrontare.
  const foto = impronteDi(copertinaInventata(10), false);
  const letto = lettoDaCopertina(leggi('Manuale per attraversare il deserto', 'Gemma Orsi', 3));
  const inizio = performance.now();
  ritrova(letto, foto, tanti, 'anna', (l) => di.get(l) ?? null);
  const prima = performance.now() - inizio;
  const poi = performance.now();
  ritrova(letto, foto, tanti, 'anna', (l) => di.get(l) ?? null);
  const dopo = performance.now() - poi;
  ritrova(letto, null, tanti, 'anna', () => null);
  const testo = performance.now() - poi - dopo;
  console.info(
    `Ricerca tra 2.000 libri: ${prima.toFixed(0)} ms, poi ${dopo.toFixed(0)} (solo testo ${testo.toFixed(0)})`,
  );
  // Le macchine di GitHub vanno anche tre volte più piano di un computer: il limite si allarga solo lì.
  expect(prima).toBeLessThan(300 * Number(import.meta.env.VITE_LENTEZZA ?? 1));
}, 30_000);
