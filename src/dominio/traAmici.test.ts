import { expect, it } from 'vitest';
import { creaLibro } from './crea';
import type { Libro } from './schemi';
import { cercaTraAmici, type TraAmici } from './traAmici';

const libro = (di: string, titolo: string, campi: Partial<Libro> = {}) =>
  creaLibro({ titolo, autori: ['Ada Moro'], ...campi }, di);
const chi = ({ libri }: TraAmici) =>
  libri.map(({ libro, copie }) => [libro.titolo, ...copie.map((c) => c.libro.creatoDa)]);

const LIBRI = [
  libro('bea', 'Il faro di carta', { editore: 'Molo', annoEdizione: 1994 }),
  libro('carlo', 'IL FARO DI CARTA', { editore: 'Molo', annoEdizione: 1994 }),
  libro('dora', 'Il faro di carta', { editore: 'Carta Bianca', annoEdizione: 2020 }),
  libro('bea', 'Neve', { autori: ['Livia Faro'] }),
  libro('carlo', 'Isola', { collana: 'I fari' }),
];

it('un libro che hanno in tanti compare una volta, con tutti i nomi', () => {
  const trovati = cercaTraAmici(LIBRI).cerca('faro carta', 30);
  expect(trovati).toMatchObject({ altri: false, simili: false });
  expect(trovati.libri).toHaveLength(1);
  const copie = trovati.libri[0]?.copie ?? [];
  expect(new Set(copie.map((c) => c.libro.creatoDa))).toEqual(new Set(['bea', 'carlo', 'dora']));
  // Rispetto a quella mostrata per prima, quante sono di un'altra edizione.
  expect(copie[0]?.altraEdizione).toBe(false);
  expect(copie.some((c) => c.altraEdizione)).toBe(true);
});

it('prima titolo e autore, poi il resto; e si ferma a quanti se ne chiedono', () => {
  const { cerca } = cercaTraAmici(LIBRI);
  expect(chi(cerca('far', 30)).map(([titolo]) => titolo)).toEqual([
    expect.stringMatching(/^il faro di carta$/i),
    'Neve',
    'Isola',
  ]);
  expect(cerca('far', 2)).toMatchObject({ altri: true });
  expect(cerca('far', 2).libri).toHaveLength(2);
  expect(cerca('far', 3)).toMatchObject({ altri: false });
});

it('tollera un errore, e con una lettera sola non cerca', () => {
  const { cerca } = cercaTraAmici(LIBRI);
  expect(cerca('isloa', 30)).toMatchObject({ simili: true });
  expect(chi(cerca('isloa', 30))).toEqual([['Isola', 'carlo']]);
  for (const cercato of ['', ' ', 'i', 'a b', '?!']) {
    expect(cerca(cercato, 30).libri, cercato).toEqual([]);
  }
});

it('con 2.000 libri di amici risponde in meno di 100 ms', () => {
  let seme = 11;
  const pesca = (da: string[]) => {
    seme = (seme * 48_271) % 2_147_483_647;
    return da[seme % da.length] ?? '';
  };
  const parole = 'faro sale inverno giardino silenzio orologio bugiardi montagna attesa'.split(' ');
  const cognomi = Array.from({ length: 300 }, (_, i) => `${pesca(parole)}${pesca(parole)}${i}`);
  const tanti = Array.from({ length: 2000 }, (_, i) =>
    libro(['bea', 'carlo', 'dora'][i % 3] ?? '', `Il ${pesca(parole)} ${pesca(parole)}`, {
      autori: [`Ada ${pesca(cognomi)}`],
      editore: pesca(['Molo', 'Carta Bianca']),
    }),
  );
  let inizio = performance.now();
  const { prepara, cerca } = cercaTraAmici(tanti);
  prepara();
  const preparazione = performance.now() - inizio;
  let peggiore = 0;
  // Come scrivendo una lettera alla volta, e poi con un errore.
  for (const cercato of ['fa', 'si', 'sil', 'sile', 'silen', 'silemzio', 'mo ad']) {
    inizio = performance.now();
    cerca(cercato, 30);
    peggiore = Math.max(peggiore, performance.now() - inizio);
  }
  console.info(
    `«Chi ce l'ha?» tra 2.000 libri: ${preparazione.toFixed(1)} ms per prepararsi, poi al massimo ${peggiore.toFixed(1)}`,
  );
  // Su GitHub le macchine sono più lente, e non sempre uguali: il limite si allarga solo lì.
  const limite = 100 * Number(import.meta.env.VITE_LENTEZZA ?? 1);
  // Succede aprendo la ricerca, non scrivendo.
  expect(preparazione).toBeLessThan(5 * limite);
  expect(peggiore).toBeLessThan(limite);
}, 30_000);
