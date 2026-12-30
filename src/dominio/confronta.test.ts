import { describe, expect, it } from 'vitest';
import {
  CERTEZZA_SUFFICIENTE,
  type Classe,
  cercaUguali,
  confronta,
  inOrdine,
  possibiliDoppioni,
} from './confronta';
import { type CampiLibro, copiaLibro, creaLibro, modificaLibro } from './crea';
import { casuale } from './improntaFinta';
import type { Libro } from './schemi';

type Campi = Partial<CampiLibro> & Pick<Libro, 'titolo'>;
const libro = (campi: Campi, di: string | null = 'anna') => creaLibro(campi, di);

// Tutti inventati. Ogni riga dice in che cosa il secondo libro è diverso dal primo.
const FARO: Campi = {
  titolo: 'Il faro di carta',
  autori: ['Anna Verdi'],
  editore: 'Edizioni del Molo',
  collana: 'Le lanterne',
  annoEdizione: 1994,
};
const NEVE: Campi = {
  titolo: 'Quello che resta della neve',
  autori: ['Umberto Cadorin'],
  editore: 'Carta Bianca',
  annoEdizione: 2019,
};
const STEPPA: Campi = {
  titolo: 'Il giardino d’inverno',
  autori: ['Fëdor Gončarevskij'],
  editore: 'Ponte Vecchio',
  annoEdizione: 1987,
  titoloOriginale: 'Zimnij sad',
};
const MAREE: Campi = { titolo: 'Le maree', autori: ['Ettore Salina'], editore: 'Molo' };

type Riga = [caso: string, a: Campi, cambia: Partial<CampiLibro>];
const COPPIE: Record<Classe, Riga[]> = {
  'stessa-edizione': [
    ['identici', FARO, {}],
    ['maiuscole, accenti, apostrofi', STEPPA, { titolo: "IL GIARDINO D'INVERNO" }],
    ['OCR: rn e m', { ...NEVE, titolo: 'Le notti eterne' }, { titolo: 'Le notti eteme' }],
    ['OCR: zero, uno e cinque', FARO, { titolo: '1l far0 di carta', autori: ['Anna Verd1'] }],
    ['OCR: una lettera in una parola lunga', NEVE, { titolo: 'Quello che resta dclla neve' }],
    ['OCR: parole attaccate', FARO, { titolo: 'Il farodi carta' }],
    ['OCR: una lettera nel cognome', NEVE, { autori: ['Umberto Cadarin'] }],
    ['articolo che manca', FARO, { titolo: 'Faro di carta' }],
    ['sottotitolo da una parte sola', FARO, { sottotitolo: 'Storia di una guardiana' }],
    ['sottotitolo nel titolo', FARO, { titolo: 'Il faro di carta. Storia di una guardiana' }],
    [
      'sottotitolo in due posti diversi',
      { ...FARO, sottotitolo: 'Storia di una guardiana' },
      { titolo: 'Il faro di carta: storia di una guardiana', sottotitolo: null },
    ],
    [
      'sottotitolo generico',
      { ...FARO, sottotitolo: 'Romanzo' },
      { sottotitolo: 'Storia di una guardiana' },
    ],
    ['cognome prima', NEVE, { autori: ['Cadorin, Umberto'] }],
    ['cognome prima, senza virgola', NEVE, { autori: ['Cadorin Umberto'] }],
    ['iniziale puntata', NEVE, { autori: ['U. Cadorin'] }],
    ['iniziale dopo', NEVE, { autori: ['Cadorin U.'] }],
    ['solo il cognome', NEVE, { autori: ['Cadorin'] }],
    ['secondo nome', NEVE, { autori: ['Umberto Maria Cadorin'] }],
    ['un autore in più', FARO, { autori: ['Bruno Neri', 'Anna Verdi'] }],
    ['russo: inglese', STEPPA, { autori: ['Fyodor Goncharevsky'] }],
    ['russo: senza segni', STEPPA, { autori: ['Fedor Goncarevskij'] }],
    ['russo: francese, con il patronimico', STEPPA, { autori: ['Fedor M. Gontcharevski'] }],
    [
      'russo: ts, sh e kh',
      { ...STEPPA, autori: ['Michail Cvetušin'] },
      { autori: ['Mikhail Tsvetushin'] },
    ],
    ['russo: nome tradotto', { ...STEPPA, autori: ['Lev Čechin'] }, { autori: ['Leone Chekhin'] }],
    ['manca l’editore', FARO, { editore: null }],
    ['mancano collana e anno', FARO, { collana: null, annoEdizione: null }],
    [
      'da completare: solo titolo e autore',
      FARO,
      { editore: null, collana: null, annoEdizione: null, daCompletare: true },
    ],
    ['manca l’autore', NEVE, { autori: [] }],
    ['un’altra tiratura', { ...FARO, ristampa: 3, annoStampa: 1998 }, { ristampa: 9 }],
    [
      'l’editore chiama «edizione» la tiratura',
      { ...FARO, edizione: 'Terza edizione', annoStampa: 1996 },
      { edizione: 'XII edizione', annoStampa: 2004 },
    ],
    ['nome intero dell’editore', FARO, { editore: 'Molo Editore S.p.A.' }],
    ['collana con l’articolo', FARO, { collana: 'Lanterne' }],
    [
      'stesso ISBN, l’anno è quello di stampa',
      { ...FARO, isbn: '978-88-99999-01-8' },
      { isbn: '88-99999-01-X', annoEdizione: 1998 },
    ],
    [
      'stesso ISBN, titolo letto male',
      { ...FARO, isbn: '9788899999018' },
      { isbn: '9788899999018', titolo: 'Il fano di corta' },
    ],
    [
      'ISBN diverso: nessuna penalità',
      { ...FARO, isbn: '9788899999018' },
      { isbn: '9788899999117' },
    ],
    [
      'lo stesso volume, scritto in due modi',
      { ...MAREE, titolo: 'Le maree, vol. 2' },
      { titolo: 'Le maree', sottotitolo: 'Volume secondo' },
    ],
    [
      'antologia con il solo curatore',
      { titolo: 'Voci dal molo', curatori: ['Ada Moro'] },
      { curatori: ['A. Moro'] },
    ],
  ],
  'altra-edizione': [
    ['altro editore', FARO, { editore: 'Carta Bianca' }],
    ['altro anno', FARO, { annoEdizione: 2011 }],
    ['altra collana', FARO, { collana: 'Tascabili' }],
    ['tutto diverso', FARO, { editore: 'Ponte Vecchio', collana: 'I venti', annoEdizione: 2020 }],
    [
      'altro editore, e il resto non si sa',
      FARO,
      { editore: 'Ponte Vecchio', collana: null, annoEdizione: null },
    ],
    ['altro anno e autore puntato', NEVE, { annoEdizione: 2022, autori: ['U. Cadorin'] }],
    [
      'altra traduzione, altro titolo',
      STEPPA,
      { titolo: 'La serra', editore: 'Carta Bianca', annoEdizione: 2004 },
    ],
    [
      'altra traduzione, titolo originale scritto in un altro modo',
      STEPPA,
      { titolo: 'La serra', titoloOriginale: 'ZIMNIJ SAD', autori: ['Fyodor Goncharevsky'] },
    ],
    [
      'altra edizione con un sottotitolo',
      FARO,
      { sottotitolo: 'Con una nota dell’autrice', annoEdizione: 2015 },
    ],
    [
      'stesso ISBN ma cambia quasi tutto',
      { ...FARO, isbn: '9788899999018' },
      { isbn: '9788899999018', editore: 'Carta Bianca', annoEdizione: 2015 },
    ],
    [
      'lo stesso volume di un altro editore',
      { ...MAREE, titolo: 'Le maree II' },
      { titolo: 'Le maree, volume secondo', editore: 'Carta Bianca' },
    ],
  ],
  diverso: [
    ['altro autore', FARO, { autori: ['Bruno Neri'] }],
    ['stesso cognome, altro nome', FARO, { autori: ['Bruno Verdi'] }],
    ['stesso cognome, altra iniziale', FARO, { autori: ['B. Verdi'] }],
    ['solo il nome in comune', FARO, { autori: ['Anna Moro'] }],
    ['cognome simile', { ...FARO, autori: ['Anna Rosso'] }, { autori: ['Anna Rossi'] }],
    ['un’altra parola nel titolo', FARO, { titolo: 'Il faro di sale' }],
    [
      'una vocale nel titolo',
      { ...FARO, titolo: 'Il faro di sale' },
      { titolo: 'Il faro di sole' },
    ],
    [
      'maschile e femminile',
      { ...FARO, titolo: 'Il guardiano delle acque' },
      { titolo: 'La guardiana delle acque' },
    ],
    [
      'singolare e plurale',
      { ...FARO, titolo: 'La città sommersa' },
      { titolo: 'Le città sommerse' },
    ],
    ['titolo compreso nell’altro', FARO, { titolo: 'Il faro' }],
    ['una parola in più alla fine', NEVE, { titolo: 'Quello che resta della neve nera' }],
    ['una parola in meno', NEVE, { titolo: 'Quello che resta' }],
    ['numeri', { ...FARO, titolo: 'Undici stanze' }, { titolo: 'Dodici stanze' }],
    ['anni', { ...FARO, titolo: 'Estate 1984' }, { titolo: 'Estate 1985' }],
    [
      'volumi: vol. 1 e vol. 2',
      { ...MAREE, titolo: 'Le maree, vol. 1' },
      { titolo: 'Le maree, vol. 2' },
    ],
    ['volumi: I e II', { ...MAREE, titolo: 'Le maree I' }, { titolo: 'Le maree II' }],
    [
      'volumi: parte prima e parte seconda',
      { ...MAREE, sottotitolo: 'Parte prima' },
      { sottotitolo: 'Parte seconda' },
    ],
    ['volumi: uno solo lo dice', MAREE, { titolo: 'Le maree II' }],
    [
      'volumi: stesso ISBN del cofanetto',
      { ...MAREE, titolo: 'Le maree, tomo primo', isbn: '9788899999018' },
      { titolo: 'Le maree, tomo secondo', isbn: '9788899999018' },
    ],
    [
      'volumi: stesso titolo originale',
      { ...MAREE, titolo: 'Le maree I', titoloOriginale: 'Prilivy' },
      { titolo: 'Le maree II', titoloOriginale: 'Prilivy' },
    ],
    [
      'stessa opera in più parti, con sottotitoli diversi',
      { ...FARO, titolo: 'Storia del vento. Le origini' },
      { titolo: 'Storia del vento. La tempesta' },
    ],
    [
      'stesso ISBN, tutto il resto diverso',
      { ...FARO, isbn: '9788899999018' },
      { titolo: 'Vento di traverso', autori: ['Pia Zorzi'], isbn: '9788899999018' },
    ],
    [
      'stesso titolo originale, altro autore',
      STEPPA,
      { titolo: 'La serra', autori: ['Pia Zorzi'] },
    ],
    [
      'raccolte: il titolo originale non dice nulla',
      { ...STEPPA, titolo: 'Il cappotto e altri racconti', titoloOriginale: 'Rasskazy' },
      { titolo: 'La serra e altri racconti', titoloOriginale: 'Rasskazy' },
    ],
    ['senza autore e con un titolo qualunque', { ...FARO, titolo: 'Neve' }, { autori: [] }],
    ['stessa collana, stesso editore e anno', FARO, { titolo: 'Mare aperto' }],
  ],
};
const tutte = (Object.entries(COPPIE) as [Classe, Riga[]][]).flatMap(([attesa, righe]) =>
  righe.map(([caso, a, cambia]) => ({ attesa, caso, a: libro(a), b: libro({ ...a, ...cambia }) })),
);

describe('due libri a confronto', () => {
  it('almeno 60 coppie, e nessun libro diverso passa per lo stesso', () => {
    expect(tutte.length).toBeGreaterThanOrEqual(60);
    const esiti = tutte.map((c) => ({ ...c, avuta: confronta(c.a, c.b).classe }));
    const sbagliate = esiti.filter((c) => c.avuta !== c.attesa);
    const elenco = sbagliate.map((c) => `${c.attesa} -> ${c.avuta}: ${c.caso}`);
    console.info(`Confronto: ${esiti.length - sbagliate.length} coppie giuste su ${esiti.length}`);
    expect(sbagliate.filter((c) => c.attesa === 'diverso')).toEqual([]);
    expect(elenco).toEqual([]);
  });

  it('non conta chi viene prima', () => {
    for (const { a, b, caso } of tutte) expect(confronta(b, a), caso).toEqual(confronta(a, b));
  });

  it('un campo che manca abbassa la certezza, non la somiglianza', () => {
    const intero = libro(FARO);
    const veloce = libro({ titolo: FARO.titolo, autori: ['Anna Verdi'] });
    const uguale = confronta(intero, libro(FARO));
    const incerto = confronta(intero, veloce);
    expect(incerto.punti).toBe(uguale.punti);
    expect(uguale.certezza).toBeGreaterThan(CERTEZZA_SUFFICIENTE);
    expect(incerto.certezza).toBeLessThan(CERTEZZA_SUFFICIENTE);
  });

  it('una copia resta legata al primo libro anche se corretta, ma non se è un altro volume', () => {
    const primo = libro(FARO, 'bea');
    const copia = modificaLibro(copiaLibro(primo, false, 'anna'), { titolo: 'Altro' }, 'anna');
    const seconda = copiaLibro(copia, false, 'carlo');
    expect([copia.copiaDi, seconda.copiaDi]).toEqual([primo.id, primo.id]);
    expect(confronta(primo, copia).classe).toBe('stessa-edizione');
    // Le due copie si riconoscono anche se il primo non c'è più.
    const altra = modificaLibro(seconda, { titolo: 'Diverso' }, 'carlo');
    expect(confronta(copia, altra).classe).toBe('stessa-edizione');
    expect(modificaLibro(copia, { copiaDi: null }, 'anna').copiaDi).toBe(primo.id);

    const uno = libro({ titolo: 'Le maree I' }, 'bea');
    const due = modificaLibro(copiaLibro(uno, false, 'anna'), { titolo: 'Le maree II' }, 'anna');
    expect(confronta(uno, due).classe).toBe('diverso');
  });
});

describe('cercare tra molti', () => {
  it('trova ciò che troverebbe guardando ogni coppia', () => {
    const libri = tutte.flatMap(({ a, b }) => [a, b]);
    const cerca = cercaUguali(libri);
    for (const uno of libri) {
      const attesi = libri.filter((l) => l !== uno && confronta(uno, l).classe !== 'diverso');
      const trovati = cerca(uno).map((u) => u.libro);
      expect(new Set(trovati), uno.titolo).toEqual(new Set(attesi));
    }
  });

  it('i doppioni sono coppie, dalla più vecchia, senza le altre edizioni né quelle già escluse', () => {
    const quando = (giorno: number) => new Date(Date.UTC(2026, 0, giorno));
    const primo = creaLibro(FARO, 'anna', quando(1));
    const doppio = creaLibro(
      { titolo: 'IL FARO DI CARTA', autori: ['A. Verdi'] },
      'anna',
      quando(2),
    );
    const altra = creaLibro({ ...FARO, annoEdizione: 2020, editore: 'Altri' }, 'anna', quando(3));
    const neve = creaLibro(NEVE, 'anna', quando(4));
    expect(possibiliDoppioni([neve, altra, doppio, primo])).toContainEqual([primo, doppio]);
    const diverso = modificaLibro(doppio, { distintoDa: [primo.id, altra.id] }, 'anna');
    expect(possibiliDoppioni([neve, altra, diverso, primo])).toEqual([]);
    // Vale anche per il libro in cui il primo è stato unito.
    const unito = modificaLibro(neve, { ...FARO, uniti: [primo.id] }, 'anna');
    expect(possibiliDoppioni([diverso, unito])).toEqual([]);
    expect(inOrdine(neve, altra)).toEqual([altra, neve]);
  });

  it('con 2.000 libri miei e 2.000 di un amico resta veloce', () => {
    const caso = casuale(7);
    const parole = tutte.flatMap(({ a }) => a.titolo.split(' '));
    const pesca = (da: string[]) => da[Math.floor(caso() * da.length)] ?? '';
    const cognomi = Array.from({ length: 300 }, (_, i) => `${pesca(parole)}${pesca(parole)}${i}`);
    const tanti = (di: string) =>
      Array.from({ length: 2000 }, () =>
        libro(
          {
            titolo: `${pesca(parole)} ${pesca(parole)} ${pesca(parole)}`,
            autori: [`${pesca(['Anna', 'Bruno', 'Carla', 'Dino'])} ${pesca(cognomi)}`],
            editore: pesca(['Molo', 'Carta Bianca', 'Ponte Vecchio']),
          },
          di,
        ),
      );
    const [miei, suoi] = [tanti('anna'), tanti('bea')];
    let inizio = performance.now();
    const doppi = possibiliDoppioni(miei).length;
    const doppioni = performance.now() - inizio;
    inizio = performance.now();
    const cerca = cercaUguali(miei);
    const comuni = suoi.filter((l) => cerca(l).length).length;
    const comune = performance.now() - inizio;
    console.info(
      `2.000 libri: ${doppi} doppioni in ${doppioni.toFixed(0)} ms, ${comuni} in comune in ${comune.toFixed(0)} ms`,
    );
    // Le macchine di GitHub vanno anche tre volte più piano di un computer: il limite si allarga solo lì.
    expect(comune).toBeLessThan(1000 * Number(import.meta.env.VITE_LENTEZZA ?? 1));
  }, 30_000);
});
