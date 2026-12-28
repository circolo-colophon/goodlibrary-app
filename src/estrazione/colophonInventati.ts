import type { Pagine, Precompilati, RigaIngresso } from './tipi';

// Libri, persone e piccoli editori di questo file non esistono. Le formule imitano quelle vere.

export interface Caso {
  nome: string;
  /** `italiano`: autore italiano, senza traduttore. `vecchio`: prima del 1990, senza ISBN. */
  tipo?: ('italiano' | 'vecchio' | 'piccolo')[];
  pagine: Pagine;
  /** Tutto ciò che va compilato: un campo che manca qui deve restare vuoto. */
  atteso: Precompilati;
  incerti?: (keyof Precompilati)[];
}

/** Righe centrate: testo, altezza sulla pagina, dimensione dei caratteri (in millesimi). */
export function pagina(...righe: [testo: string, y: number, corpo: number][]): RigaIngresso[] {
  return righe.map(([testo, y, corpo]) => {
    const maiuscole = !/\p{Ll}/u.test(testo);
    const w = Math.min(0.9, (testo.length * corpo) / 1000 / (maiuscole ? 1.3 : 1.8));
    const box = { x: 0.5 - w / 2, y: y / 1000, w, h: corpo / 1000 };
    return { testo, confidenza: 0.98, box };
  });
}

export const CASI: Caso[] = [
  {
    nome: 'Einaudi: © a due nomi e prima edizione in un’altra collana',
    tipo: ['italiano'],
    pagine: {
      copertina: pagina(
        ['MARTA GALVANI', 300, 30],
        ['LA CASA DEI VENTI', 350, 45],
        ['ET SCRITTORI', 850, 14],
      ),
      frontespizio: pagina(
        ['Marta Galvani', 220, 30],
        ['La casa dei venti', 270, 34],
        ['Einaudi', 850, 20],
      ),
      colophon: `© 1994 e 2008 Giulio Einaudi editore s.p.a., Torino
Prima edizione «I coralli» 1994
www.einaudi.it
ISBN 978-88-06-00001-1`,
    },
    atteso: {
      titolo: 'La casa dei venti',
      autori: ['Marta Galvani'],
      editore: 'Einaudi',
      collana: 'ET Scrittori',
      annoPrimaEdizione: 1994,
      isbn: '978-88-06-00001-1',
    },
  },
  {
    nome: 'Feltrinelli: tre edizioni, l’ultima è una tiratura',
    tipo: ['italiano'],
    pagine: {
      frontespizio: pagina(
        ['PIETRO ALBANESI', 200, 34],
        ['Il sale', 250, 40],
        ['e la cenere', 295, 40],
      ),
      copertina: pagina(
        ['PIETRO ALBANESI', 200, 40],
        ['Il sale', 250, 40],
        ['e la cenere', 295, 40],
        ['UNIVERSALE', 400, 16],
        ['ECONOMICA', 418, 16],
        ['FELTRINELLI', 436, 16],
      ),
      colophon: `© Giangiacomo Feltrinelli Editore Milano
Prima edizione ne "I Narratori" marzo 1998
Prima edizione nell'"Universale Economica" gennaio 2001
Settima edizione ottobre 2010
Stampa Tipografia Immaginaria S.p.A. - Lodi
ISBN 978-88-07-00002-7`,
    },
    atteso: {
      titolo: 'Il sale e la cenere',
      autori: ['Pietro Albanesi'],
      editore: 'Feltrinelli',
      collana: 'Universale Economica',
      annoEdizione: 2001,
      annoPrimaEdizione: 1998,
      edizione: 'Settima edizione',
      ristampa: 7,
      annoStampa: 2010,
      isbn: '978-88-07-00002-7',
    },
  },
  {
    nome: 'Mondadori: Oscar con sequenza di ristampe in ordine sparso',
    tipo: ['italiano'],
    pagine: {
      copertina: pagina(
        ['OSCAR', 100, 22],
        ['MODERNI', 125, 22],
        ['Lucia Ferrante', 300, 34],
        ['Tutte le stanze vuote', 350, 44],
        ['MONDADORI', 860, 14],
      ),
      frontespizio: pagina(['Lucia Ferrante', 200, 30], ['TUTTE LE STANZE VUOTE', 260, 36]),
      colophon: `© 2004 Arnoldo Mondadori Editore S.p.A., Milano
I edizione Scrittori italiani e stranieri marzo 2004
I edizione Oscar Moderni giugno 2016
ISBN 978-88-04-00003-7
Questo volume è stato stampato
presso Stabilimento Immaginario - Cles (TN)
Ristampe:
5 7 9 10 8 6
2019 2020 2021 2022`,
    },
    atteso: {
      titolo: 'Tutte le stanze vuote',
      autori: ['Lucia Ferrante'],
      editore: 'Mondadori',
      collana: 'Oscar Moderni',
      annoEdizione: 2016,
      annoPrimaEdizione: 2004,
      ristampa: 5,
      annoStampa: 2019,
      isbn: '978-88-04-00003-7',
    },
  },
  {
    nome: 'Adelphi: solo il © e la sequenza sotto "Edizione"',
    tipo: ['italiano'],
    pagine: {
      copertina: pagina(
        ['Gli Adelphi 712', 100, 30],
        ['Bruno Terzani', 600, 34],
        ['Il custode dei pozzi', 650, 44],
      ),
      frontespizio: pagina(
        ['Bruno Terzani', 160, 30],
        ['Il custode dei pozzi', 220, 40],
        ['ADELPHI EDIZIONI', 820, 18],
      ),
      colophon: pagina(
        ['© 2003 ADELPHI EDIZIONI S.P.A. MILANO', 700, 18],
        ['WWW.ADELPHI.IT', 725, 18],
        ['ISBN 978-88-459-0004-4', 750, 18],
        ['Anno', 780, 15],
        ['2024 2023 2022 2021', 805, 15],
        ['Edizione', 830, 15],
        ['6 7 8 9 10 11 12', 855, 15],
      ),
    },
    atteso: {
      titolo: 'Il custode dei pozzi',
      autori: ['Bruno Terzani'],
      editore: 'Adelphi',
      collana: 'Gli Adelphi',
      numeroCollana: '712',
      annoPrimaEdizione: 2003,
      edizione: '6',
      ristampa: 6,
      annoStampa: 2021,
      isbn: '978-88-459-0004-4',
    },
  },
  {
    nome: 'Sellerio: scheda di catalogo con collana e numero',
    tipo: ['italiano'],
    pagine: {
      frontespizio: pagina(
        ['Rosario Cusumano', 200, 28],
        ['Il notaio di Sferracavallo', 350, 34],
        ['Sellerio editore', 780, 24],
        ['Palermo', 805, 22],
      ),
      colophon: `2009 © Sellerio editore via Immaginaria 5 Palermo
e-mail: info@sellerio.it
www.sellerio.it
2015 Quarta edizione
Cusumano, Rosario <1951>
Il notaio di Sferracavallo / Rosario Cusumano. - Palermo : Sellerio, 2009.
(La memoria ; 1777)
EAN 978-88-389-0005-1
853.914 CDD-22`,
    },
    atteso: {
      titolo: 'Il notaio di Sferracavallo',
      autori: ['Rosario Cusumano'],
      editore: 'Sellerio',
      collana: 'La memoria',
      numeroCollana: '1777',
      annoEdizione: 2009,
      annoPrimaEdizione: 2009,
      edizione: 'Quarta edizione',
      ristampa: 4,
      annoStampa: 2015,
      isbn: '978-88-389-0005-1',
    },
  },
  {
    nome: 'Garzanti 1963: edizioni a distanza di mesi',
    tipo: ['italiano', 'vecchio'],
    pagine: {
      copertina: pagina(
        ['Ernesto Valdameri', 150, 34],
        ['Ragazzi del Naviglio', 220, 48],
        ['Garzanti', 880, 22],
      ),
      frontespizio: pagina(
        ['ERNESTO VALDAMERI', 180, 26],
        ['RAGAZZI DEL NAVIGLIO', 260, 36],
        ['romanzo', 310, 18],
        ['GARZANTI', 860, 20],
      ),
      colophon: `Prima edizione: maggio 1963
Seconda edizione: luglio 1963
Terza edizione: gennaio 1964
© Aldo Garzanti Editore, 1963
Printed in Italy`,
    },
    atteso: {
      titolo: 'Ragazzi del Naviglio',
      autori: ['Ernesto Valdameri'],
      editore: 'Garzanti',
      annoEdizione: 1963,
      annoPrimaEdizione: 1963,
      edizione: 'Terza edizione',
      ristampa: 3,
      annoStampa: 1964,
    },
  },
  {
    nome: 'Bompiani 1951: Copyright scritto per esteso e finito di stampare a parte',
    tipo: ['italiano', 'vecchio'],
    pagine: {
      frontespizio: pagina(
        ['CORRADO LISANDRI', 170, 24],
        ['UOMINI E NEBBIA', 260, 40],
        ['ROMANZO', 320, 16],
        ['VALENTINO BOMPIANI', 850, 18],
      ),
      colophon: `PROPRIETÀ LETTERARIA RISERVATA
Copyright 1951 by Casa Editrice Valentino Bompiani & C. - Milano`,
      finito: `Finito di stampare
il 12 ottobre 1951
nelle Officine Grafiche Immaginarie
Milano - Corso di Porta Nuova`,
    },
    atteso: {
      titolo: 'Uomini e nebbia',
      autori: ['Corrado Lisandri'],
      editore: 'Bompiani',
      annoPrimaEdizione: 1951,
      annoStampa: 1951,
    },
  },
  {
    nome: 'Rizzoli 1972: quarta edizione dopo un anno',
    tipo: ['italiano', 'vecchio'],
    pagine: {
      copertina: pagina(
        ['Ada Morpurgo', 120, 30],
        ["L'ORTO", 200, 60],
        ['DELLE SUORE', 265, 60],
        ['RIZZOLI', 880, 18],
      ),
      frontespizio: pagina(
        ['Ada Morpurgo', 180, 28],
        ["L'orto delle suore", 260, 40],
        ['Rizzoli Editore - Milano', 860, 20],
      ),
      colophon: `Proprietà letteraria riservata
© 1972 Rizzoli Editore, Milano
Prima edizione: settembre 1972
Quarta edizione: dicembre 1973`,
    },
    atteso: {
      titolo: "L'orto delle suore",
      autori: ['Ada Morpurgo'],
      editore: 'Rizzoli',
      annoEdizione: 1972,
      annoPrimaEdizione: 1972,
      edizione: 'Quarta edizione',
      ristampa: 4,
      annoStampa: 1973,
    },
  },
  {
    nome: 'Vallecchi 1948: l’anno sta sul frontespizio, sotto l’editore',
    tipo: ['italiano', 'vecchio'],
    pagine: {
      frontespizio: pagina(
        ['OTTAVIO BENCIVENNI', 150, 24],
        ['LE MURA DI SOPRA', 240, 38],
        ['VALLECCHI EDITORE', 850, 18],
        ['FIRENZE 1948', 875, 16],
      ),
      colophon: `Proprietà letteraria riservata alla Casa Vallecchi
Printed in Italy
Finito di stampare a Firenze nel mese di giugno 1949`,
    },
    atteso: {
      titolo: 'Le mura di sopra',
      autori: ['Ottavio Bencivenni'],
      editore: 'Vallecchi',
      annoEdizione: 1948,
      annoStampa: 1949,
    },
    incerti: ['annoEdizione'],
  },
  {
    nome: 'Piccolo editore con "Edizioni" nel nome',
    tipo: ['italiano', 'piccolo'],
    pagine: {
      copertina: pagina(
        ['Teresa Bonfanti', 200, 30],
        ['Nove inverni', 260, 50],
        ['Edizioni Lanterna Bassa', 880, 18],
      ),
      frontespizio: pagina(
        ['Teresa Bonfanti', 200, 28],
        ['Nove inverni', 260, 42],
        ['Edizioni Lanterna Bassa', 860, 20],
      ),
      colophon: `© 2017 Edizioni Lanterna Bassa, Cuneo
Tutti i diritti riservati
Prima edizione: aprile 2017
Progetto grafico di Aldo Neri
www.lanternabassa.example
ISBN 978-88-99999-01-8`,
    },
    atteso: {
      titolo: 'Nove inverni',
      autori: ['Teresa Bonfanti'],
      editore: 'Edizioni Lanterna Bassa',
      annoEdizione: 2017,
      annoPrimaEdizione: 2017,
      edizione: 'Prima edizione',
      isbn: '978-88-99999-01-8',
    },
  },
  {
    nome: 'Piccolo editore con "Editore" e s.r.l.',
    tipo: ['italiano', 'piccolo'],
    pagine: {
      frontespizio: pagina(
        ['Guido Santarelli', 180, 26],
        ['Manuale per perdersi', 250, 40],
        ['Cronache da una provincia', 305, 22],
        ['Carbonaia Editore', 870, 20],
      ),
      colophon: `© 2011 Carbonaia Editore s.r.l.
via dei Tigli 4 - 62100 Macerata
Prima edizione marzo 2011
Prima ristampa novembre 2012
Copertina: Studio Immaginario
Finito di stampare nel mese di novembre 2012
presso Tipolitografia Inventata, Fermo`,
    },
    atteso: {
      titolo: 'Manuale per perdersi',
      sottotitolo: 'Cronache da una provincia',
      autori: ['Guido Santarelli'],
      editore: 'Carbonaia Editore',
      annoEdizione: 2011,
      annoPrimaEdizione: 2011,
      ristampa: 1,
      annoStampa: 2012,
    },
  },
  {
    nome: 'Piccolo editore riconoscibile solo dalla posizione',
    tipo: ['italiano', 'piccolo'],
    pagine: {
      copertina: pagina(
        ['Nives Cadorin', 120, 28],
        ['LA BARCA FERMA', 190, 50],
        ['Il Sestante Blu', 890, 18],
      ),
      frontespizio: pagina(
        ['Nives Cadorin', 180, 26],
        ['La barca ferma', 250, 40],
        ['Il Sestante Blu', 870, 20],
      ),
      colophon: `© 2020 Il Sestante Blu, Trieste
I edizione: ottobre 2020
ISBN 978-88-99999-02-5`,
    },
    atteso: {
      titolo: 'La barca ferma',
      autori: ['Nives Cadorin'],
      editore: 'Il Sestante Blu',
      annoEdizione: 2020,
      annoPrimaEdizione: 2020,
      edizione: 'I edizione',
      isbn: '978-88-99999-02-5',
    },
  },
  {
    nome: 'Piccolo editore, traduzione e più righe ©',
    tipo: ['piccolo'],
    pagine: {
      frontespizio: pagina(
        ['Ingrid Solberg', 180, 26],
        ['Il fiordo muto', 250, 40],
        ['traduzione di Paola Reni', 330, 18],
        ['Officina del Gelso', 870, 20],
      ),
      colophon: `Titolo originale: Den stumme fjorden
© 1998 Ingrid Solberg
© 2014 Officina del Gelso s.r.l., Mantova
© 2014 Paola Reni per la traduzione
Traduzione dal norvegese di Paola Reni
Prima edizione italiana: febbraio 2014
ISBN 978-88-99999-03-2`,
    },
    atteso: {
      titolo: 'Il fiordo muto',
      autori: ['Ingrid Solberg'],
      traduttori: ['Paola Reni'],
      editore: 'Officina del Gelso',
      titoloOriginale: 'Den stumme fjorden',
      annoEdizione: 2014,
      annoPrimaEdizione: 2014,
      edizione: 'Prima edizione',
      isbn: '978-88-99999-03-2',
    },
  },
  {
    nome: 'Tirature chiamate edizioni, collana nominata solo la prima volta',
    pagine: {
      frontespizio: pagina(
        ['Harold Pennington', 200, 28],
        ['La strada per Dunmore', 270, 40],
        ['Traduzione di Silvia Conti', 350, 18],
        ['BUR', 850, 24],
        ['Rizzoli', 878, 14],
      ),
      colophon: `Proprietà letteraria riservata
© 2007 RCS Libri S.p.A., Milano
© 2018 Mondadori Libri S.p.A., Milano
Titolo originale dell'opera:
THE ROAD TO DUNMORE
Prima edizione nella collana: 2007
Tredicesima edizione: maggio 2025`,
    },
    atteso: {
      titolo: 'La strada per Dunmore',
      autori: ['Harold Pennington'],
      traduttori: ['Silvia Conti'],
      editore: 'BUR Rizzoli',
      titoloOriginale: 'The road to Dunmore',
      annoEdizione: 2007,
      annoPrimaEdizione: 2007,
      edizione: 'Tredicesima edizione',
      ristampa: 13,
      annoStampa: 2025,
    },
  },
  {
    nome: 'Ordinale rovinato dall’OCR: si suggerisce, non si compila',
    pagine: {
      colophon: `© 2007 Garzanti Libri s.r.l., Milano
Prima edizione: marzo 2007
Tricesima edizione: maggio 2025`,
    },
    atteso: { editore: 'Garzanti', annoEdizione: 2007, annoPrimaEdizione: 2007, annoStampa: 2025 },
  },
  {
    nome: 'Riga "Prima edizione" illeggibile, data leggibile sulla riga dopo',
    pagine: {
      colophon: `Titolo dell'opera originale
A HOUSE BY THE CANAL
Traduzione dall'inglese di
ELENA RINALDI
© Giangiacomo Feltrinelli Editore Milano
marzo 2012
Nona edizione gennaio 2020
Stampa Immaginaria S.r.l. - Ariccia (RM)`,
    },
    atteso: {
      titoloOriginale: 'A house by the canal',
      traduttori: ['Elena Rinaldi'],
      editore: 'Feltrinelli',
      annoEdizione: 2012,
      annoPrimaEdizione: 2012,
      edizione: 'Nona edizione',
      ristampa: 9,
      annoStampa: 2020,
    },
    incerti: ['editore', 'annoEdizione', 'annoPrimaEdizione'],
  },
  {
    nome: 'Gruppo e marchio: vince il nome sul frontespizio',
    pagine: {
      frontespizio: pagina(
        ['Karen Ashdown', 200, 30],
        ['Il silenzio del faro', 270, 40],
        ['Traduzione di Ugo Ferri', 350, 18],
        ['PIEMME', 870, 20],
      ),
      colophon: `Titolo originale: The Quiet Lighthouse
Copyright © 2011 by Karen Ashdown
© 2013 Edizioni Piemme S.p.A., Milano
© 2019 Mondadori Libri S.p.A., Milano
Questo romanzo è un'opera di fantasia.
I Edizione 2013
Anno 2019-2020-2021 - Edizione 3 4 5 6 7`,
    },
    atteso: {
      titolo: 'Il silenzio del faro',
      autori: ['Karen Ashdown'],
      traduttori: ['Ugo Ferri'],
      editore: 'Piemme',
      titoloOriginale: 'The Quiet Lighthouse',
      annoEdizione: 2013,
      annoPrimaEdizione: 2013,
      edizione: '3',
      ristampa: 3,
      annoStampa: 2019,
    },
  },
  {
    nome: 'Il © di un altro editore, più vecchio, non conta',
    pagine: {
      frontespizio: pagina(
        ['Emil Hartwig', 200, 30],
        ['Sotto il ghiaccio', 270, 40],
        ['Traduzione di Carla Dossi', 350, 18],
        ['Guanda', 870, 20],
      ),
      colophon: `Titolo originale: Unter dem Eis
© 1978 Verlag Erfunden, Zürich
© 1981 Longanesi & C., Milano
© 2005 Ugo Guanda Editore S.p.A., Viale Inventato 10, Parma`,
    },
    atteso: {
      titolo: 'Sotto il ghiaccio',
      autori: ['Emil Hartwig'],
      traduttori: ['Carla Dossi'],
      editore: 'Guanda',
      titoloOriginale: 'Unter dem Eis',
      annoPrimaEdizione: 2005,
    },
  },
  {
    nome: 'Traduzione e cura della stessa persona, titolo traslitterato',
    pagine: {
      frontespizio: pagina(
        ['Pavel Orlovskij', 200, 28],
        ['Lettere dal fiume', 270, 40],
        ['Traduzione e cura di Irene Sala', 350, 18],
        ['Marsilio', 870, 20],
      ),
      colophon: `Titolo originale Nucbma c pekn (Pis'ma s reki)
© 2010 by Marsilio Editori® s.p.a. in Venezia
Prima edizione: maggio 2010
ISBN 978-88-317-0006-1
Seconda ristampa: luglio 2014`,
    },
    atteso: {
      titolo: 'Lettere dal fiume',
      autori: ['Pavel Orlovskij'],
      traduttori: ['Irene Sala'],
      curatori: ['Irene Sala'],
      editore: 'Marsilio',
      titoloOriginale: "Pis'ma s reki",
      annoEdizione: 2010,
      annoPrimaEdizione: 2010,
      ristampa: 2,
      annoStampa: 2014,
      isbn: '978-88-317-0006-1',
    },
  },
  {
    nome: 'ISBN con la cifra di controllo sbagliata: resta vuoto',
    pagine: {
      colophon: `© 2001 Fazi Editore srl
Via Immaginaria 12, Roma
Tutti i diritti riservati
Prima edizione: ottobre 2001
ISBN: 88-8112-999-9`,
    },
    atteso: {
      editore: 'Fazi',
      annoEdizione: 2001,
      annoPrimaEdizione: 2001,
      edizione: 'Prima edizione',
    },
    incerti: ['editore'],
  },
  {
    nome: 'ISBN a 10 cifre con la X finale e ristampa in cifre arabe',
    pagine: {
      colophon: `© 1992 Bollati Boringhieri editore s.r.l., Torino, corso Inventato 86
I diritti di memorizzazione elettronica sono riservati
Stampato in Italia dalla Stamperia Immaginaria di Torino
ISBN 88-339-0007-X
Prima edizione febbraio 1992
5ª ristampa giugno 1999`,
    },
    atteso: {
      editore: 'Bollati Boringhieri',
      annoEdizione: 1992,
      annoPrimaEdizione: 1992,
      ristampa: 5,
      annoStampa: 1999,
      isbn: '88-339-0007-X',
    },
  },
  {
    nome: 'Seconda edizione riveduta: è un’edizione vera',
    tipo: ['italiano'],
    pagine: {
      frontespizio: pagina(
        ['Livio Armellini', 200, 26],
        ['Storia minima del pane', 270, 38],
        ['Seconda edizione riveduta e ampliata', 340, 18],
        ['Laterza', 870, 20],
      ),
      colophon: `© 1996, 2004, Gius. Laterza & Figli
Prima edizione 1996
Seconda edizione riveduta e ampliata 2004
Terza ristampa 2008`,
    },
    atteso: {
      titolo: 'Storia minima del pane',
      autori: ['Livio Armellini'],
      editore: 'Laterza',
      annoEdizione: 2004,
      annoPrimaEdizione: 1996,
      edizione: 'Seconda edizione',
      ristampa: 3,
      annoStampa: 2008,
    },
  },
  {
    nome: 'Due autori, sequenza decrescente e ristampa in numeri romani',
    tipo: ['italiano'],
    pagine: {
      copertina: pagina(
        ['Sandro Vicari', 150, 30],
        ['Mirella Poggi', 185, 30],
        ['Il delitto di via Fani Corta', 260, 38],
        ['Longanesi', 880, 18],
      ),
      frontespizio: pagina(
        ['Sandro Vicari', 180, 26],
        ['Mirella Poggi', 210, 26],
        ['Il delitto di via Fani Corta', 280, 36],
        ['Longanesi & C.', 860, 20],
        ['Milano', 885, 16],
      ),
      colophon: `PROPRIETÀ LETTERARIA RISERVATA
Longanesi & C. © 2002 - Milano
VII ristampa 2006
Grafica di copertina a cura di Ugo Landi
10 9 8 7`,
    },
    atteso: {
      titolo: 'Il delitto di via Fani Corta',
      autori: ['Sandro Vicari', 'Mirella Poggi'],
      editore: 'Longanesi',
      annoPrimaEdizione: 2002,
      ristampa: 7,
      annoStampa: 2006,
    },
  },
  {
    nome: 'Antologia senza autore, con curatore su due righe',
    pagine: {
      frontespizio: pagina(
        ['RACCONTI DELLA PIANURA', 220, 36],
        ['a cura di', 300, 18],
        ['Dario Benassi', 325, 22],
        ['Il Mulino', 870, 20],
      ),
      colophon: `ISBN 978-88-15-00008-8
Copyright © 1999 by Società editrice il Mulino, Bologna.
Tutti i diritti sono riservati.`,
    },
    atteso: {
      titolo: 'Racconti della pianura',
      curatori: ['Dario Benassi'],
      editore: 'Il Mulino',
      annoPrimaEdizione: 1999,
      isbn: '978-88-15-00008-8',
    },
  },
  {
    nome: 'Il titolo è un nome di persona',
    pagine: {
      copertina: pagina(
        ['EDITH CRAWLEY', 150, 24],
        ['MARTHA QUILL', 220, 54],
        ['Neri Pozza', 890, 18],
      ),
      frontespizio: pagina(
        ['EDITH CRAWLEY', 180, 24],
        ['MARTHA QUILL', 260, 42],
        ["Traduzione dall'inglese di", 340, 16],
        ['Bianca Orsini', 360, 18],
        ['NERI POZZA EDITORE', 870, 18],
      ),
      colophon: `Titolo originale:
Martha Quill
© 1934 by The Estate of Edith Crawley
© 2016 Neri Pozza Editore, Vicenza
ISBN 978-88-545-0009-9`,
    },
    atteso: {
      titolo: 'Martha Quill',
      autori: ['Edith Crawley'],
      traduttori: ['Bianca Orsini'],
      editore: 'Neri Pozza',
      titoloOriginale: 'Martha Quill',
      annoPrimaEdizione: 2016,
      isbn: '978-88-545-0009-9',
    },
  },
  {
    nome: 'Frasi promozionali in copertina, abbreviazioni nel colophon',
    pagine: {
      copertina: pagina(
        ['Oltre 2 milioni di copie vendute', 60, 20],
        ['NATHAN CROSS', 120, 60],
        ["L'ultimo testimone", 220, 48],
        ['«Un capolavoro di tensione»', 700, 24],
        ['Newton Compton editori', 900, 18],
      ),
      frontespizio: pagina(
        ['Nathan Cross', 200, 28],
        ["L'ultimo testimone", 270, 40],
        ['Newton Compton editori', 870, 20],
      ),
      colophon: `Tit. orig.: The Last Witness
Copyright © 2015 by Nathan Cross
Trad. it. di Marco Pini e Lia Serra
Prima edizione: giugno 2016
© 2016 Newton Compton editori s.r.l.
Roma, Casella postale 0000
ISBN 978-88-541-0010-7
www.newtoncompton.com`,
    },
    atteso: {
      titolo: "L'ultimo testimone",
      autori: ['Nathan Cross'],
      traduttori: ['Marco Pini', 'Lia Serra'],
      editore: 'Newton Compton',
      titoloOriginale: 'The Last Witness',
      annoEdizione: 2016,
      annoPrimaEdizione: 2016,
      edizione: 'Prima edizione',
      isbn: '978-88-541-0010-7',
    },
  },
  {
    nome: 'Introduzione e traduzione di persone diverse sulla stessa riga',
    pagine: {
      frontespizio: pagina(
        ['Joseph Lindqvist', 180, 28],
        ['Le isole del nord', 250, 42],
        ['Introduzione di Aldo Reggiani, traduzione di Nora Vitale', 340, 16],
        ['Iperborea', 870, 20],
      ),
      colophon: `Titolo originale:
Öarna i norr
Prima pubblicazione: Bokförlaget Påhittat, Stockholm 1987
© 1987, Joseph Lindqvist
© 2003, Iperborea S.r.l., Milano
II edizione: marzo 2009
ISBN 978-88-7091-011-7`,
    },
    atteso: {
      titolo: 'Le isole del nord',
      autori: ['Joseph Lindqvist'],
      traduttori: ['Nora Vitale'],
      editore: 'Iperborea',
      titoloOriginale: 'Öarna i norr',
      annoPrimaEdizione: 2003,
      edizione: 'II edizione',
      ristampa: 2,
      annoStampa: 2009,
      isbn: '978-88-7091-011-7',
    },
  },
  {
    nome: 'Nuova edizione, con quella precedente',
    tipo: ['italiano'],
    pagine: {
      frontespizio: pagina(
        ['Clara Mantovani', 200, 28],
        ['Il tempo dei fichi', 270, 40],
        ['e/o', 880, 24],
      ),
      colophon: `© Copyright 1997 by Edizioni e/o
Prima edizione: maggio 1997
Nuova edizione: gennaio 2015
Via Inventata, 1 - 00195 Roma
www.edizionieo.it
ISBN 978-88-6632-012-8`,
    },
    atteso: {
      titolo: 'Il tempo dei fichi',
      autori: ['Clara Mantovani'],
      editore: 'E/O',
      annoEdizione: 2015,
      annoPrimaEdizione: 1997,
      edizione: 'Nuova edizione',
      isbn: '978-88-6632-012-8',
    },
  },
  {
    nome: 'Solo testo incollato, frontespizio compreso',
    tipo: ['italiano', 'piccolo'],
    pagine: {
      frontespizio: `Alberto Guerrini
Il rumore delle api
Edizioni Pietraserena`,
      colophon: `(c) 2009 Edizioni Pietraserena
Via Inventata 3, Nuoro
Finito di stampare nel mese di
settembre 2009`,
    },
    atteso: {
      titolo: 'Il rumore delle api',
      autori: ['Alberto Guerrini'],
      editore: 'Edizioni Pietraserena',
      annoPrimaEdizione: 2009,
      annoStampa: 2009,
    },
  },
  {
    nome: 'Autore italiano tradotto da nessuno, titolo su tre righe e sottotitolo',
    tipo: ['italiano'],
    pagine: {
      copertina: pagina(
        ['Davide Montecchi', 100, 30],
        ['QUELLO CHE', 200, 54],
        ['RESTA', 260, 54],
        ['DELLA NEVE', 320, 54],
        ['Viaggio a piedi nelle Alpi', 400, 24],
        ['Ponte alle Grazie', 900, 16],
      ),
      frontespizio: pagina(
        ['Davide Montecchi', 180, 26],
        ['QUELLO CHE', 250, 42],
        ['RESTA', 297, 42],
        ['DELLA NEVE', 344, 42],
        ['Viaggio a piedi nelle Alpi', 410, 22],
        ['Ponte alle Grazie', 870, 18],
      ),
      colophon: `© 2018 Adriano Salani Editore s.u.r.l. - Milano
Ponte alle Grazie è un marchio
di Adriano Salani Editore S.u.r.l.
Gruppo editoriale Immaginario
Prima edizione: febbraio 2018`,
    },
    atteso: {
      titolo: 'Quello che resta della neve',
      sottotitolo: 'Viaggio a piedi nelle Alpi',
      autori: ['Davide Montecchi'],
      editore: 'Ponte alle Grazie',
      annoEdizione: 2018,
      annoPrimaEdizione: 2018,
      edizione: 'Prima edizione',
    },
  },
];
