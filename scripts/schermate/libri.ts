import { amicoDi } from '../../src/dominio/amicizie';
import { leggi, scriviJson } from '../../src/dominio/formato';
import { cognome } from '../../src/dominio/id';
import { perConfronto, slug } from '../../src/dominio/normalizza';
import { FILE_SCHEMA, percorsoCopertina, percorsoDi } from '../../src/dominio/percorsi';
import type { Destinazione, Lettura } from '../../src/dominio/schemi';
import type { Disegno } from './copertine';

// La libreria delle schermate: libri, autori, editori, amici e recensioni sono inventati. Titoli,
// autori ed editori sono stati cercati nel catalogo SBN il 31/12/2026, senza trovarne nessuno:
// chi ne aggiunge faccia lo stesso.

/** Il giorno in cui si fanno le schermate: così sono uguali tutto l'anno. */
export const OGGI = '2026-12-12T12:00:00+01:00';

interface Opera {
  /** Il titolo com'è diviso in copertina. */
  righe: string[];
  autore: string;
  traduttore?: string;
  editore: string;
  collana?: string;
  anno: number;
  prima?: number;
  pagine: number;
  generi: string[];
}

export const OPERE = {
  guardiafili: {
    righe: ['L’ultima', 'estate del', 'guardiafili'],
    autore: 'Teodora Malvasin',
    editore: 'Cardomare',
    anno: 2019,
    pagine: 312,
    generi: ['Romanzo', 'Storie di mare'],
  },
  caseVuote: {
    righe: ['Atlante delle', 'case vuote'],
    autore: 'Corrado Vellanzi',
    editore: 'Lunario Obliquo',
    anno: 2021,
    pagine: 228,
    generi: ['Racconti'],
  },
  venti: {
    righe: ['La sarta', 'dei venti'],
    autore: 'Ilda Morvegna',
    editore: 'Quercia Storta',
    anno: 2016,
    prima: 1987,
    pagine: 264,
    generi: ['Romanzo'],
  },
  treni: {
    righe: ['Nove modi', 'di perdere', 'un treno'],
    autore: 'Ettore Balsamini',
    editore: 'Passoferro',
    anno: 2022,
    pagine: 176,
    generi: ['Racconti'],
  },
  sale: {
    righe: ['Il sale sotto', 'le unghie'],
    autore: 'Marisa Cantalovo',
    editore: 'Cardomare',
    anno: 2014,
    pagine: 340,
    generi: ['Romanzo'],
  },
  temporale: {
    righe: ['Sillabario', 'del temporale'],
    autore: 'Saverio Orlandesi',
    editore: 'Officina Brumale',
    anno: 2018,
    pagine: 112,
    generi: ['Poesia'],
  },
  api: {
    righe: ['Le api di', 'via Tramontana'],
    autore: 'Nerina Falcuzzi',
    editore: 'Borgolume',
    anno: 2023,
    pagine: 289,
    generi: ['Romanzo'],
  },
  scale: {
    righe: ['Piccola teoria', 'delle scale'],
    autore: 'Osvaldo Brentegari',
    editore: 'Lunario Obliquo',
    anno: 2011,
    pagine: 148,
    generi: ['Saggistica'],
  },
  fiume: {
    righe: ['Il fiume che', 'cambiò idea'],
    autore: 'Agata Rovasenti',
    editore: 'Quercia Storta',
    anno: 2020,
    pagine: 402,
    generi: ['Romanzo'],
  },
  galline: {
    righe: ['Un’orchestra', 'di undici', 'galline'],
    autore: 'Pino Scarabelli',
    editore: 'Borgolume',
    anno: 2017,
    pagine: 96,
    generi: ['Ragazzi'],
  },
  cartografo: {
    righe: ['Il cartografo', 'insonne'],
    autore: 'Ulderico Sant’Elmo',
    editore: 'Vetrospento',
    anno: 2009,
    prima: 1974,
    pagine: 356,
    generi: ['Romanzo'],
  },
  limoni: {
    righe: ['La repubblica', 'dei limoni'],
    autore: 'Rosalba Incardone',
    editore: 'Cardomare',
    anno: 2024,
    pagine: 274,
    generi: ['Romanzo'],
  },
  quartoPiano: {
    righe: ['Cronache dal', 'quarto piano'],
    autore: 'Dino Fermariello',
    editore: 'Passoferro',
    anno: 2015,
    pagine: 208,
    generi: ['Giallo e thriller'],
  },
  naufragio: {
    righe: ['Inventario', 'di un naufragio'],
    autore: 'Livia Stracciari',
    editore: 'Vetrospento',
    anno: 2013,
    pagine: 432,
    generi: ['Storia'],
  },
  treLune: {
    righe: ['Tre lune', 'per Adelina'],
    autore: 'Fosca Bertolani',
    editore: 'Quercia Storta',
    anno: 2022,
    pagine: 196,
    generi: ['Romanzo'],
  },
  faro: {
    righe: ['Lettere a un', 'faro spento'],
    autore: 'Amedeo Corvasce',
    editore: 'Officina Brumale',
    anno: 2008,
    pagine: 164,
    generi: ['Lettere e diari'],
  },
  polo: {
    righe: ['Il giardiniere', 'del polo'],
    autore: 'Halvard Eikeset',
    traduttore: 'Dora Pasquinucci',
    editore: 'Vetrospento',
    anno: 2020,
    prima: 2017,
    pagine: 318,
    generi: ['Romanzo'],
  },
  nuotatori: {
    righe: ['Manuale per', 'nuotatori notturni'],
    autore: 'Zeno Pastrovic',
    editore: 'Passoferro',
    anno: 2025,
    pagine: 152,
    generi: ['Racconti'],
  },
  rondini: {
    righe: ['La matematica', 'delle rondini'],
    autore: 'Irma Calderoni',
    editore: 'Lunario Obliquo',
    anno: 2019,
    pagine: 244,
    generi: ['Saggistica'],
  },
  bottoni: {
    righe: ['Storia naturale', 'dei bottoni'],
    autore: 'Gemma Tordini',
    editore: 'Officina Brumale',
    anno: 2016,
    pagine: 188,
    generi: ['Saggistica'],
  },
  orePerse: {
    righe: ['Il museo', 'delle ore perse'],
    autore: 'Lidia Quarembi',
    editore: 'Borgolume',
    anno: 2021,
    pagine: 376,
    generi: ['Romanzo'],
  },
  marmo: {
    righe: ['Il marmo', 'ricorda tutto'],
    autore: 'Oreste Cavalmonte',
    editore: 'Vetrospento',
    anno: 2012,
    pagine: 520,
    generi: ['Storia'],
  },
  montagne: {
    righe: ['Montagne', 'tascabili'],
    autore: 'Mirta Oberhofer',
    editore: 'Passoferro',
    anno: 2023,
    pagine: 132,
    generi: ['Viaggi'],
  },
  pioggia: {
    righe: ['Dove piove', 'all’insù'],
    autore: 'Tullio Marangon',
    editore: 'Cardomare',
    anno: 2018,
    pagine: 256,
    generi: ['Fantasy'],
  },
  silenzi: {
    righe: ['Dizionario', 'dei silenzi', 'di famiglia'],
    autore: 'Bianca Serravezza',
    editore: 'Lunario Obliquo',
    anno: 2024,
    pagine: 216,
    generi: ['Biografie e memorie'],
  },
  ombrelli: {
    righe: ['L’anno degli', 'ombrelli rubati'],
    autore: 'Vasco Nerozzi',
    editore: 'Passoferro',
    anno: 2017,
    pagine: 298,
    generi: ['Giallo e thriller'],
  },
  volpe: {
    righe: ['La volpe', 'e l’ascensore'],
    autore: 'Clotilde Arrighi',
    editore: 'Borgolume',
    anno: 2022,
    pagine: 64,
    generi: ['Ragazzi'],
  },
  buio: {
    righe: ['Cento grammi', 'di buio'],
    autore: 'Raniero Fosco',
    editore: 'Officina Brumale',
    anno: 2015,
    pagine: 104,
    generi: ['Poesia'],
  },
  balene: {
    righe: ['Le balene di', 'terraferma'],
    autore: 'Maren Tidemand',
    traduttore: 'Dora Pasquinucci',
    editore: 'Quercia Storta',
    collana: 'I Passi Corti',
    anno: 2023,
    prima: 2023,
    pagine: 304,
    generi: ['Romanzo'],
  },
  formiche: {
    righe: ['Sipario', 'per formiche'],
    autore: 'Eugenio Pellivento',
    editore: 'Borgolume',
    anno: 2010,
    pagine: 142,
    generi: ['Teatro'],
  },
  fermi: {
    righe: ['Domani', 'si parte', 'da fermi'],
    autore: 'Ada Limentani',
    editore: 'Passoferro',
    anno: 2024,
    pagine: 168,
    generi: ['Viaggi'],
  },
  acquaAlta: {
    righe: ['Acqua alta', 'al terzo binario'],
    autore: 'Guido Zanetello',
    editore: 'Cardomare',
    anno: 2020,
    pagine: 332,
    generi: ['Giallo e thriller'],
  },
  cucina: {
    righe: ['La cucina', 'degli assenti'],
    autore: 'Ofelia Mandrini',
    editore: 'Quercia Storta',
    anno: 2018,
    pagine: 236,
    generi: ['Romanzo'],
  },
  inverni: {
    righe: ['Sette inverni', 'a Monteluna'],
    autore: 'Pietro Aldegazzi',
    editore: 'Vetrospento',
    anno: 2007,
    prima: 1969,
    pagine: 468,
    generi: ['Romanzo'],
  },
  nebbia: {
    righe: ['L’arte', 'di piegare', 'la nebbia'],
    autore: 'Yumiko Haramiya',
    traduttore: 'Livio Santagnello',
    editore: 'Officina Brumale',
    anno: 2021,
    prima: 2004,
    pagine: 184,
    generi: ['Romanzo'],
  },
  addio: {
    righe: ['Geometria', 'di un addio'],
    autore: 'Silvana Dorimonte',
    editore: 'Lunario Obliquo',
    anno: 2013,
    pagine: 222,
    generi: ['Romanzo'],
  },
  pesce: {
    righe: ['Il pesce che', 'sapeva il latino'],
    autore: 'Berto Zanfrini',
    editore: 'Borgolume',
    anno: 2019,
    pagine: 88,
    generi: ['Ragazzi'],
  },
  lavatrice: {
    righe: ['Notturno', 'con lavatrice'],
    autore: 'Milo Castagnoli',
    editore: 'Lunario Obliquo',
    anno: 2025,
    pagine: 128,
    generi: ['Poesia'],
  },
  mongolfiere: {
    righe: ['Il re delle', 'mongolfiere'],
    autore: 'Elio Sbarralto',
    editore: 'Quercia Storta',
    anno: 2016,
    pagine: 384,
    generi: ['Romanzo'],
  },
  erbario: {
    righe: ['Erbario delle', 'parole perdute'],
    autore: 'Costanza Vidali',
    editore: 'Officina Brumale',
    anno: 2022,
    pagine: 260,
    generi: ['Saggistica'],
  },
  vulcano: {
    righe: ['Radio Stromboli', 'non risponde'],
    autore: 'Nico Lavezzari',
    editore: 'Cardomare',
    anno: 2023,
    pagine: 246,
    generi: ['Giallo e thriller'],
  },
  porte: {
    righe: ['Tutte le porte', 'di Orsola'],
    autore: 'Orsola Benvegna',
    editore: 'Quercia Storta',
    anno: 2024,
    pagine: 292,
    generi: ['Biografie e memorie'],
  },
} satisfies Record<Disegno, Opera>;

export const titoloDi = (quale: Disegno): string => OPERE[quale].righe.join(' ');

/** Chi usa l'app nelle schermate, i suoi amici e chi non lo è ancora. */
export const IO = 'clelia';
export const GESTORE = 'tancredi';
export const PERSONE = {
  clelia: { nome: 'Clelia', emblema: { simbolo: 'balena', colore: 'mare', sfondo: 'squame' } },
  leandro: { nome: 'Leandro', emblema: { simbolo: 'mulino', colore: 'vino', sfondo: 'raggi' } },
  ottavia: { nome: 'Ottavia', emblema: { simbolo: 'gufo', colore: 'prugna', sfondo: 'stelle' } },
  tancredi: { nome: 'Tancredi', emblema: { simbolo: 'lente', colore: 'bosco', sfondo: 'gradini' } },
  ubaldo: { nome: 'Ubaldo', emblema: { simbolo: 'tartaruga', colore: 'cuoio', sfondo: 'raggi' } },
  ginevra: { nome: 'Ginevra', emblema: { simbolo: 'volpe', colore: 'notte', sfondo: 'stelle' } },
} as const;
export type Persona = keyof typeof PERSONE;
const AMICI: Persona[] = ['clelia', 'leandro', 'ottavia', 'tancredi'];

type Voce = [
  opera: Disegno,
  dove: Destinazione,
  altro?: Partial<Pick<Lettura, 'inizio' | 'fine' | 'voto' | 'recensione' | 'etichette'>>,
];

/** Dal più recente: il primo è l'ultimo aggiunto. */
export const LIBRERIE: Partial<Record<Persona, Voce[]>> = {
  clelia: [
    ['cartografo', 'in-lettura', { inizio: '2026-12-05' }],
    [
      'limoni',
      'letto',
      {
        inizio: '2026-11-14',
        fine: '2026-11-29',
        voto: 4.5,
        recensione:
          'Un paese intero che litiga per un limoneto, e alla fine hanno ragione tutti. Il capitolo dell’assemblea in piazza l’ho letto ad alta voce.',
      },
    ],
    ['treni', 'in-lettura', { inizio: '2026-12-01' }],
    [
      'guardiafili',
      'letto',
      {
        inizio: '2026-10-20',
        fine: '2026-11-08',
        voto: 5,
        recensione:
          'Parla di pali e di fili, ma soprattutto di chi resta quando il lavoro finisce. Lento nel modo giusto: arrivata all’ultima pagina sono tornata alla prima.',
        etichette: ['da rileggere'],
      },
    ],
    ['volpe', 'letto', { fine: '2026-10-11', voto: 4 }],
    [
      'venti',
      'letto',
      {
        fine: '2026-09-27',
        voto: 4.5,
        recensione: 'Le pagine sul filo da cucito valgono da sole il libro.',
      },
    ],
    ['lavatrice', 'da-leggere'],
    ['orePerse', 'letto', { fine: '2026-08-30', voto: 3.5 }],
    ['nuotatori', 'letto', { fine: '2026-08-12', voto: 4, etichette: ['estate'] }],
    ['montagne', 'letto', { fine: '2026-07-19', voto: 3 }],
    ['fiume', 'letto', { fine: '2026-07-04', voto: 5 }],
    ['erbario', 'letto', { fine: '2026-06-15', voto: 4.5 }],
    ['polo', 'letto', { fine: '2026-05-23', voto: 4 }],
    ['porte', 'da-leggere'],
    ['api', 'letto', { fine: '2026-04-18', voto: 4 }],
    ['buio', 'letto', { fine: '2026-03-30', voto: 3.5 }],
    ['acquaAlta', 'letto', { fine: '2026-03-08', voto: 4 }],
    ['caseVuote', 'letto', { fine: '2026-02-14', voto: 4.5 }],
    ['rondini', 'letto', { fine: '2026-01-21', voto: 4 }],
    ['mongolfiere', 'desiderato'],
    ['cucina', 'letto', { fine: '2025-12-20', voto: 4 }],
    ['temporale', 'letto', { fine: '2025-11-02', voto: 3 }],
    ['pesce', 'letto', { fine: '2025-09-14', voto: 5 }],
    ['ombrelli', 'letto', { fine: '2025-08-03', voto: 3.5 }],
    ['treLune', 'letto', { fine: '2025-05-11', voto: 4 }],
    ['marmo', 'abbandonato', { inizio: '2025-03-02', fine: '2025-03-28' }],
    ['galline', 'letto', { fine: '2025-02-09', voto: 4.5 }],
    ['nebbia', 'letto', { fine: '2024-11-17', voto: 5 }],
    ['quartoPiano', 'letto', { fine: '2024-08-22', voto: 3 }],
    ['bottoni', 'letto', { fine: '2024-05-05', voto: 4 }],
    ['inverni', 'da-leggere'],
    ['faro', 'letto', { fine: '2024-02-18', voto: 4 }],
    ['scale', 'da-leggere'],
    ['pioggia', 'letto', { fine: '2024-01-07', voto: 3.5 }],
    ['silenzi', 'desiderato'],
  ],
  leandro: [
    [
      'vulcano',
      'letto',
      {
        inizio: '2026-11-28',
        fine: '2026-12-10',
        voto: 4,
        recensione: 'Si legge in due sere. Il colpevole l’avevo capito a metà, la radio no.',
      },
    ],
    ['treni', 'letto', { fine: '2026-11-22', voto: 3.5 }],
    ['formiche', 'letto', { fine: '2026-10-30', voto: 4.5 }],
    ['acquaAlta', 'letto', { fine: '2026-09-02', voto: 4.5 }],
    ['ombrelli', 'letto', { fine: '2026-06-20', voto: 4 }],
    ['quartoPiano', 'letto', { fine: '2025-10-04', voto: 4 }],
    ['guardiafili', 'da-leggere'],
    ['marmo', 'letto', { fine: '2025-04-12', voto: 3 }],
    ['naufragio', 'letto', { fine: '2025-01-19', voto: 4 }],
    ['scale', 'letto', { fine: '2024-10-02', voto: 3.5 }],
  ],
  ottavia: [
    [
      'silenzi',
      'letto',
      {
        inizio: '2026-11-25',
        fine: '2026-12-08',
        voto: 5,
        recensione: 'Ho chiamato mia madre appena finito. Non le ho detto perché.',
      },
    ],
    ['lavatrice', 'in-lettura', { inizio: '2026-12-09' }],
    ['fermi', 'letto', { fine: '2026-11-15', voto: 3.5 }],
    ['nebbia', 'letto', { fine: '2026-10-05', voto: 4.5 }],
    ['venti', 'letto', { fine: '2026-08-21', voto: 5 }],
    ['addio', 'letto', { fine: '2026-05-30', voto: 4 }],
    ['erbario', 'letto', { fine: '2026-03-15', voto: 4.5 }],
    ['faro', 'letto', { fine: '2025-12-01', voto: 4 }],
    ['cartografo', 'letto', { fine: '2025-07-10', voto: 4.5 }],
    ['buio', 'letto', { fine: '2025-02-22', voto: 4 }],
    ['temporale', 'da-leggere'],
    ['bottoni', 'da-leggere'],
  ],
  tancredi: [
    ['mongolfiere', 'letto', { inizio: '2026-11-10', fine: '2026-12-04', voto: 4 }],
    ['fiume', 'letto', { fine: '2026-10-18', voto: 4.5 }],
    ['limoni', 'in-lettura', { inizio: '2026-12-06' }],
    ['naufragio', 'letto', { fine: '2026-07-28', voto: 5 }],
    ['inverni', 'letto', { fine: '2026-02-26', voto: 4.5 }],
    ['rondini', 'letto', { fine: '2025-11-11', voto: 4 }],
    ['addio', 'da-leggere'],
    ['api', 'letto', { fine: '2025-06-01', voto: 3.5 }],
  ],
};

const COGNOME_NEL_FILE = (autore: string) => slug(cognome(autore));
const codaDi = (persona: Persona) => persona.slice(0, 6).padEnd(6, '0');

export function idLibro(quale: Disegno, persona: Persona = IO): string {
  const { autore, anno } = OPERE[quale];
  return [COGNOME_NEL_FILE(autore), slug(titoloDi(quale)), anno, codaDi(persona)].join('-');
}

/** Che cosa c'è in cima alla pagina di ognuno. */
const PAGINE: Partial<Record<Persona, (chi: Persona) => object>> = {
  ottavia: (chi) => ({
    cinque: (['venti', 'silenzi', 'cartografo', 'nebbia', 'faro'] as const).map((quale) =>
      idLibro(quale, chi),
    ),
    exlibris: { disegno: 'nicchia', mostra: true },
  }),
};

/** Un giorno del 2024 e poi avanti, dal più vecchio: serve solo all'ordine di aggiunta. */
const giorno = (i: number) =>
  `${new Date(Date.UTC(2026, 10, 30, 9) - i * 86_400_000 * 9).toISOString().slice(0, 19)}Z`;

/** I file della repository dei dati, come li scriverebbe l'app. */
export function fileDelCircolo(
  copertine: Map<Disegno, Uint8Array>,
): Record<string, string | Uint8Array> {
  const file: Record<string, string | Uint8Array> = {
    [FILE_SCHEMA]: `${JSON.stringify({ versione: 1 })}\n`,
  };
  for (const [login, { nome, emblema }] of Object.entries(PERSONE)) {
    const amico = AMICI.includes(login as Persona);
    const verso = amico ? AMICI.filter((altro) => altro !== login) : login === 'ubaldo' ? [IO] : [];
    const utente = leggi('utenti', {
      schema: 1,
      login,
      nome,
      dispositivi: ['0'.repeat(16)],
      amicizie: amicoDi(verso),
      emblema,
      ...(login === IO && { obiettivi: { 2026: 18 } }),
      ...PAGINE[login as Persona]?.(login as Persona),
    });
    file[percorsoDi('utenti', utente)] = scriviJson('utenti', utente);
  }
  let quante = 0;
  for (const [login, voci] of Object.entries(LIBRERIE)) {
    voci.forEach(([quale, dove, altro = {}], i) => {
      const opera: Opera = OPERE[quale];
      const id = idLibro(quale, login as Persona);
      const quando = giorno(i);
      const libro = leggi('libri', {
        schema: 1,
        id,
        titolo: titoloDi(quale),
        autori: [opera.autore],
        traduttori: opera.traduttore ? [opera.traduttore] : [],
        editore: opera.editore,
        collana: opera.collana ?? null,
        annoEdizione: opera.anno,
        annoPrimaEdizione: opera.prima ?? opera.anno,
        pagine: opera.pagine,
        generi: opera.generi,
        copertina: true,
        copertinaDa: login,
        copertinaDritta: true,
        creatoDa: login,
        creatoIl: quando,
        modificatoDa: login,
        modificatoIl: quando,
      });
      file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
      const immagine = copertine.get(quale);
      if (!immagine) throw new Error(`Manca la copertina di «${titoloDi(quale)}».`);
      file[percorsoCopertina(id)] = immagine;
      const lettura = leggi('letture', {
        schema: 1,
        id: `01${String(9999 - quante++).padStart(24, '0')}`,
        libroId: id,
        utente: login,
        stato: dove === 'desiderato' ? 'da-leggere' : dove,
        ...(dove === 'desiderato' ? { desiderato: true } : {}),
        ...altro,
        creatoIl: quando,
        modificatoIl: quando,
      });
      file[percorsoDi('letture', lettura)] = scriviJson('letture', lettura);
    });
  }
  return file;
}

/** Due titoli uguali a meno di maiuscole e accenti sarebbero lo stesso libro. */
export const titoliDiversi = (): boolean =>
  new Set(Object.values(OPERE).map(({ righe }) => perConfronto(righe.join(' ')))).size ===
  Object.keys(OPERE).length;
