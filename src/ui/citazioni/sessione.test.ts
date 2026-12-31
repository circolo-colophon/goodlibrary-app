import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Archivio, TEMPI_CITAZIONI } from '../../archivio/archivio';
import { DepositoMemoria } from '../../archivio/depositoMemoria';
import { ACCESSO } from '../../archivio/identita';
import { creaLibro } from '../../dominio/crea';
import { CITAZIONE_MASSIMA } from '../../dominio/schemi';
import type { RigaOcr } from '../../ocr/motore';
import type { Scelta, Taglio } from '../../ocr/spiana';
import { bordiIncerti } from './bozza';
import { SessioneCitazione, type Strumenti } from './sessione';
import { SCHEMA_TEMPI } from './tempi';

// Una pagina inventata.
const TESTI = [
  'La lanterna girava piano, e a ogni giro la stanza di car-',
  'ta tornava bianca. Ada contò fino a sette, poi si fermò.',
  'Nessuno gli credette, ma quella notte tutti lasciarono la',
  'finestra aperta, per sentire se la casa rispondeva al mare.',
];
const righe = (testi: string[], confidenza = 0.99): RigaOcr[] =>
  testi.map((testo, i) => ({
    testo,
    confidenza,
    box: { x: 0.1, y: 0.1 + i * 0.1, w: 0.8, h: 0.02 },
    altezza: 0.02,
  }));
const NUMERO: RigaOcr = {
  testo: '48',
  confidenza: 0.99,
  box: { x: 0.1, y: 0.03, w: 0.04, h: 0.02 },
  altezza: 0.02,
};
/** Dove si tocca per scegliere una riga. */
const su = (riga: number) => ({ x: 0.5, y: 0.115 + riga * 0.1 });

/** Una pagina già piana: ogni punto resta dov'è. */
const GRIGLIA = {
  colonne: 2,
  righe: 2,
  punti: Float32Array.from([0, 0, 1, 0, 0, 1, 1, 1]),
};

let archivio: Archivio;
let libroId: string;
let letture: { finisci: (righe: RigaOcr[], rotazione?: 0 | 180) => void; interrotta: boolean }[];
let testo: boolean;
let griglia: typeof GRIGLIA;
let spianare: Promise<void>;
let riposi: number;
/** Le scelte passate a chi spiana: la pagina toccata, o i lati. */
let scelte: Scelta[];
let taglio: Taglio;

/** Una pagina larga quanto la foto. */
const INTERA: Taglio = {
  bordi: { sinistra: [0, 0], destra: [1, 1] },
  tratto: { da: 0, a: 1 },
  accanto: { sinistra: false, destra: false },
  dubbie: [],
  incerti: false,
};
/** Accanto, a sinistra, si vede un'altra pagina: questa comincia a 0,3. */
const A_DESTRA: Taglio = {
  ...INTERA,
  bordi: { sinistra: [0.3, 0.3], destra: [1, 1] },
  tratto: { da: 0.28, a: 1 },
  accanto: { sinistra: true, destra: false },
};

const jpeg = (nome: string) => new Blob([nome], { type: 'image/jpeg' });
const strumenti = (): Strumenti => ({
  archivio,
  lettore: {
    riposa: () => {
      riposi++;
    },
    leggi: (_, { segnale, avanza } = {}) =>
      new Promise((risolvi, rifiuta) => {
        const lettura = {
          interrotta: false,
          finisci: (lette: RigaOcr[], rotazione: 0 | 180 = 0) =>
            risolvi({ righe: lette, rotazione, tentativi: [], ms: 9000, avvio: 1500 }),
        };
        segnale?.addEventListener('abort', () => {
          lettura.interrotta = true;
          rifiuta(segnale.reason);
        });
        avanza?.('lettura');
        letture.push(lettura);
      }),
  },
  spianaFoto: async (file, segnale, scelta = {}) => {
    scelte.push(scelta);
    await spianare;
    segnale.throwIfAborted();
    if ((await file.text()) === 'rotta') throw new Error('Questa immagine non si può aprire.');
    return {
      jpeg: jpeg('spianata'),
      daLeggere: jpeg('png'),
      larghezza: 900,
      altezza: 1600,
      griglia,
      avvisi: [],
      testo,
      ...(scelta.punto && scelta.punto.x < 0.3 ? INTERA : taglio),
      ...(scelta.lati && { dubbie: [], incerti: false }),
      ms: 800,
    };
  },
  giraFoto: async () => ({ jpeg: jpeg('girata'), larghezza: 900, altezza: 1600 }),
});

const apri = async (id = libroId) => {
  const sessione = new SessioneCitazione(strumenti());
  await sessione.carica();
  expect(sessione.apri(id)).toBe(true);
  return sessione;
};
const bozzaDi = (s: SessioneCitazione) => {
  const { bozza } = s.leggiStato();
  if (!bozza) throw new Error('manca la bozza');
  return bozza;
};
const fotografa = async (s: SessioneCitazione, contenuto = 'foto') => {
  const prima = letture.length;
  void s.aggiungiFoto(new Blob([contenuto]));
  await vi.waitFor(() => expect(letture.length).toBe(prima + 1));
};
const letta = async (s: SessioneCitazione, lette = [NUMERO, ...righe(TESTI)]) => {
  letture.at(-1)?.finisci(lette);
  await vi.waitFor(() => expect(bozzaDi(s).foto?.msLettura).toBe(9000));
};

beforeEach(async () => {
  archivio = new Archivio(new DepositoMemoria());
  await archivio.scriviMeta(ACCESSO, { login: 'anna' });
  const libro = creaLibro({ titolo: 'Il faro di carta', autori: ['Ada Moro'] }, 'anna');
  await archivio.salva('libri', libro);
  libroId = libro.id;
  letture = [];
  testo = true;
  griglia = GRIGLIA;
  spianare = Promise.resolve();
  riposi = 0;
  scelte = [];
  taglio = INTERA;
});

describe('dalla foto al testo', () => {
  it('due tocchi scelgono le righe, e il testo si salva con la pagina letta', async () => {
    const s = await apri();
    await fotografa(s);
    await letta(s);
    s.tocca(su(0));
    expect(bozzaDi(s)).toMatchObject({ estremi: [0], testo: '' });
    s.tocca(su(1));
    expect(bozzaDi(s).testo).toBe(
      'La lanterna girava piano, e a ogni giro la stanza di carta tornava bianca. Ada contò fino a sette, poi si fermò.',
    );
    expect(await s.salva('anna')).toBe(true);
    const salvata = (await archivio.elenca('citazioni')).dati[0];
    expect(salvata).toMatchObject({ libroId, utente: 'anna', pagina: 48 });
    expect(s.leggiStato()).toMatchObject({ salvata: salvata?.id, bozza: null, immagine: null });
    // La foto non resta da nessuna parte.
    expect(await archivio.elencaBozze()).toEqual([]);
  });

  it('i tempi si annotano, senza il testo né il libro', async () => {
    const s = await apri();
    await fotografa(s);
    await letta(s);
    s.tocca(su(0));
    s.tocca(su(0));
    await s.salva('anna');
    const tempi = await archivio.leggiMeta(TEMPI_CITAZIONI, SCHEMA_TEMPI);
    expect(tempi).toEqual([
      { quando: expect.any(String), modello: 'v5-latin', spiana: 800, lettura: 9000, avvio: 1500 },
    ]);
    expect(s.leggiStato().diSolito).toBe(9800);
  });

  it('dal basso in alto è lo stesso, e un terzo tocco ricomincia', async () => {
    const s = await apri();
    await fotografa(s);
    await letta(s);
    s.tocca(su(3));
    s.tocca(su(2));
    expect(bozzaDi(s).estremi).toEqual([2, 3]);
    s.sposta('prima', -1);
    expect(bozzaDi(s).estremi).toEqual([1, 3]);
    s.tocca(su(0));
    expect(bozzaDi(s)).toMatchObject({ estremi: [0], testo: '' });
  });

  it('si può toccare prima che la foto sia spianata, e prima che sia letta', async () => {
    let pronta = () => {};
    spianare = new Promise((fatto) => {
      pronta = fatto;
    });
    // La pagina occupa solo la metà bassa della foto: spianandola, ciò che era a metà va in cima.
    griglia = { ...GRIGLIA, punti: Float32Array.from([0, -1, 1, -1, 0, 1, 1, 1]) };
    const s = await apri();
    const foto = new Blob(['foto']);
    void s.aggiungiFoto(foto);
    expect(s.leggiStato()).toMatchObject({ immagine: foto, preparo: true });
    s.tocca({ x: 0.5, y: 0.5 + su(1).y / 2 });
    pronta();
    await vi.waitFor(() => expect(letture.length).toBe(1));
    expect(bozzaDi(s).tocchi[0]?.y).toBeCloseTo(su(1).y);
    // Questo parte dalla foto di prima, che stava cambiando sotto il dito.
    s.tocca({ x: 0.5, y: 0.5 + su(2).y / 2 }, foto);
    await letta(s);
    expect(bozzaDi(s)).toMatchObject({ estremi: [1, 2] });
    expect(bozzaDi(s).testo).toMatch(/^ta tornava bianca.*lasciarono la$/);
  });

  it('una pagina capovolta si gira, e con lei i tocchi già fatti', async () => {
    const s = await apri();
    await fotografa(s);
    s.tocca({ x: 0.5, y: 1 - su(0).y });
    letture[0]?.finisci(righe(TESTI), 180);
    await vi.waitFor(() => expect(bozzaDi(s).estremi).toEqual([0]));
    expect(await s.leggiStato().immagine?.text()).toBe('girata');
  });

  it('una pagina senza testo, o letta male, non si propone', async () => {
    const s = await apri();
    testo = false;
    await s.aggiungiFoto(new Blob(['tavolo']));
    expect(bozzaDi(s).foto?.stato).toBe('illeggibile');
    expect(letture).toHaveLength(0);

    testo = true;
    await fotografa(s);
    s.tocca(su(0));
    s.tocca(su(1));
    await letta(s, righe(TESTI, 0.7));
    expect(bozzaDi(s)).toMatchObject({
      testo: '',
      estremi: [],
      foto: { stato: 'illeggibile', righe: [] },
    });
  });

  it('se solo le righe scelte sono illeggibili lo dice, e non mostra il testo', async () => {
    const lunghe = Array.from({ length: 30 }, (_, i) => TESTI[i % 4] ?? '');
    const lette = righe(lunghe).map((r, i) => ({
      ...r,
      box: { ...r.box, y: 0.05 + i * 0.03 },
      ...(i === 5 && { confidenza: 0.7 }),
    }));
    const s = await apri();
    await fotografa(s);
    await letta(s, lette);
    s.toccaRiga(5);
    s.toccaRiga(5);
    expect(s.leggiStato().sceltaIlleggibile).toBe(true);
    expect(bozzaDi(s)).toMatchObject({ testo: '', estremi: [] });
    s.toccaRiga(6);
    expect(s.leggiStato().sceltaIlleggibile).toBe(false);
  });

  it('una foto che non si apre lo dice, e si può riprovare', async () => {
    const s = await apri();
    await s.aggiungiFoto(new Blob(['rotta']));
    expect(s.leggiStato()).toMatchObject({
      rifiutata: 'Questa immagine non si può aprire.',
      immagine: null,
      preparo: false,
    });
    await fotografa(s);
    expect(s.leggiStato().rifiutata).toBeNull();
  });
});

describe('aspettare la lettura', () => {
  it('annullando si ferma davvero, e la foto resta', async () => {
    const s = await apri();
    await fotografa(s);
    s.annulla();
    expect(letture[0]?.interrotta).toBe(true);
    expect(riposi).toBe(1);
    expect(bozzaDi(s).foto?.stato).toBe('annullata');
    expect(s.leggiStato().immagine).not.toBeNull();
    s.rileggi();
    await vi.waitFor(() => expect(letture.length).toBe(2));
    await letta(s);
    expect(bozzaDi(s).foto?.stato).toBe('letta');
  });

  it('scrivendo a mano non si perde nulla, né qui né là', async () => {
    const s = await apri();
    await fotografa(s);
    s.tocca(su(0));
    s.passaA('mano');
    s.scrivi('Scritta a mano.');
    s.tocca(su(1));
    await letta(s);
    expect(bozzaDi(s)).toMatchObject({ modo: 'mano', aMano: 'Scritta a mano.', estremi: [0, 1] });
    s.passaA('foto');
    s.scrivi('Corretta.');
    s.passaA('mano');
    expect(bozzaDi(s)).toMatchObject({ aMano: 'Scritta a mano.', testo: 'Corretta.' });
    await s.salva('anna');
    expect((await archivio.elenca('citazioni')).dati[0]?.testo).toBe('Scritta a mano.');
  });

  it('una foto nuova prende il posto di quella che si stava leggendo', async () => {
    const s = await apri();
    await fotografa(s);
    await fotografa(s, 'altra');
    expect(letture[0]?.interrotta).toBe(true);
    await letta(s);
    expect(bozzaDi(s).foto?.stato).toBe('letta');
  });
});

describe('se ci si interrompe', () => {
  it('testo, righe e foto si ritrovano riaprendo', async () => {
    const s = await apri();
    await fotografa(s);
    await letta(s);
    s.tocca(su(0));
    s.tocca(su(1));
    s.scrivi('Il testo già accorciato');
    s.scriviPagina('49');
    await s.conservata();

    const dopo = new SessioneCitazione(strumenti());
    await dopo.carica();
    expect(dopo.aMeta()).toBe(libroId);
    expect(dopo.apri(libroId)).toBe(true);
    expect(bozzaDi(dopo)).toMatchObject({
      testo: 'Il testo già accorciato',
      pagina: '49',
      estremi: [0, 1],
    });
    expect(await dopo.leggiStato().immagine?.text()).toBe('spianata');
    expect(letture).toHaveLength(1);
  });

  it('una lettura interrotta riparte solo riaprendo la pagina', async () => {
    const s = await apri();
    await fotografa(s);
    s.tocca(su(2));
    await s.conservata();
    const dopo = new SessioneCitazione(strumenti());
    await dopo.carica();
    expect(letture).toHaveLength(1);
    dopo.apri(libroId);
    await vi.waitFor(() => expect(letture).toHaveLength(2));
    await letta(dopo);
    expect(bozzaDi(dopo).estremi).toEqual([2]);
  });

  it('quella di un altro libro non si perde: prima si decide', async () => {
    const s = await apri();
    s.passaA('mano');
    s.scrivi('A metà');
    expect(s.apri('altro-libro-aaaaaa')).toBe(false);
    expect(bozzaDi(s).aMano).toBe('A metà');
    await s.butta();
    expect(s.aMeta()).toBeNull();
    expect(await archivio.elencaBozze()).toEqual([]);
    expect(s.apri('altro-libro-aaaaaa')).toBe(true);
  });

  it('aver aperto la pagina e basta non lascia nulla', async () => {
    const s = await apri();
    expect(s.aMeta()).toBeNull();
    expect(await archivio.elencaBozze()).toEqual([]);
    expect(s.apri('altro-libro-aaaaaa')).toBe(true);
  });
});

describe('salvare', () => {
  it('dice che cosa manca, e quando il testo è troppo lungo', async () => {
    const s = await apri();
    s.passaA('mano');
    expect(await s.salva('anna')).toBe(false);
    expect(s.leggiStato().errore).toBe('Manca il testo della citazione.');
    s.scrivi('a'.repeat(CITAZIONE_MASSIMA + 1));
    expect(s.problema()).toBe('È troppo lunga: 10.001 caratteri, e ce ne stanno 10.000.');
    s.scrivi('Giusta.');
    s.scriviPagina('dodici');
    expect(s.problema()).toMatch(/in cifre/);
    s.scriviPagina('');
    expect(s.problema()).toBeNull();
    expect(await s.salva('anna')).toBe(true);
    expect(await archivio.leggiMeta(TEMPI_CITAZIONI, SCHEMA_TEMPI)).toBeNull();
  });

  it('se non riesce tutto resta com’era', async () => {
    const s = await apri();
    s.passaA('mano');
    s.scrivi('Da non perdere.');
    await archivio.cancellaLibro(libroId);
    expect(await s.salva('anna')).toBe(false);
    expect(s.leggiStato()).toMatchObject({
      fase: 'aperta',
      errore: expect.stringMatching(/^Non salvata/),
    });
    expect(bozzaDi(s).aMano).toBe('Da non perdere.');
    await s.conservata();
    expect(await archivio.elencaBozze()).toHaveLength(1);
  });
});

describe('la pagina accanto', () => {
  beforeEach(() => {
    taglio = A_DESTRA;
  });

  it('le righe lette nel ritaglio stanno al loro posto nella foto intera', async () => {
    const s = await apri();
    await fotografa(s);
    await letta(s);
    expect(bozzaDi(s).foto?.righe[0]?.box.x).toBeCloseTo(0.28 + 0.1 * 0.72);
    expect(bordiIncerti(bozzaDi(s).foto)).toBe(false);
  });

  it('toccandola si legge quella, e la riga toccata è già scelta', async () => {
    const s = await apri();
    await fotografa(s);
    await letta(s);
    s.tocca(su(0));
    s.tocca({ x: 0.1, y: su(2).y });
    await vi.waitFor(() => expect(letture.length).toBe(2));
    expect(scelte[1]?.punto?.x).toBeCloseTo(0.1);
    expect(bozzaDi(s)).toMatchObject({ estremi: [], testo: '' });
    await letta(s);
    expect(bozzaDi(s).estremi).toEqual([2]);
  });

  it('nel margine, o senza un’altra pagina, un tocco vale per questa', async () => {
    const s = await apri();
    await fotografa(s);
    await letta(s);
    s.tocca({ x: 0.295, y: su(1).y });
    expect(bozzaDi(s).estremi).toEqual([1]);
    taglio = { ...A_DESTRA, accanto: INTERA.accanto };
    await fotografa(s);
    await letta(s);
    s.tocca({ x: 0.1, y: su(1).y });
    expect(bozzaDi(s).estremi).toEqual([1]);
    expect(scelte).toEqual([{}, {}]);
  });

  it('vale anche il tocco fatto prima di sapere che le pagine erano due', async () => {
    let pronta = () => {};
    spianare = new Promise((fatto) => {
      pronta = fatto;
    });
    const s = await apri();
    void s.aggiungiFoto(new Blob(['foto']));
    s.tocca({ x: 0.1, y: su(3).y });
    pronta();
    await vi.waitFor(() => expect(letture.length).toBe(1));
    expect(scelte).toHaveLength(2);
    expect(scelte[1]?.punto?.y).toBeCloseTo(su(3).y);
    await letta(s);
    expect(bozzaDi(s).estremi).toEqual([3]);
  });

  it('se il taglio è incerto i bordi si vedono da soli, e le righe si segnalano', async () => {
    taglio = { ...A_DESTRA, dubbie: [su(1).y] };
    const s = await apri();
    await fotografa(s);
    await letta(s);
    expect(bordiIncerti(bozzaDi(s).foto)).toBe(true);
    s.tocca(su(1));
    s.tocca(su(2));
    expect(bozzaDi(s).dubbi).toEqual(['ta tornava bianca. Ada contò fino a sette, poi si fermò.']);
  });

  it('con i bordi messi a mano si rilegge, e il dubbio sparisce', async () => {
    taglio = { ...A_DESTRA, incerti: true };
    const s = await apri();
    await fotografa(s);
    await letta(s);
    s.usaBordi({ sinistra: [0.35, 0.4], destra: [0.9, 0.95] });
    await vi.waitFor(() => expect(letture.length).toBe(2));
    const { lati } = scelte[1] ?? {};
    expect(lati?.sinistra.map(({ x }) => x)).toEqual([expect.closeTo(0.35), expect.closeTo(0.4)]);
    expect(lati?.destra[1]).toEqual({ x: expect.closeTo(0.95), y: expect.closeTo(1) });
    await letta(s);
    expect(bordiIncerti(bozzaDi(s).foto)).toBe(false);
  });

  it('capovolta, i bordi a mano si riportano nel verso della foto', async () => {
    const s = await apri();
    await fotografa(s);
    letture[0]?.finisci(righe(TESTI), 180);
    await vi.waitFor(() => expect(bozzaDi(s).foto?.stato).toBe('letta'));
    expect(bozzaDi(s).foto?.taglio?.accanto).toEqual({ sinistra: false, destra: true });
    s.usaBordi({ sinistra: [0.1, 0.1], destra: [0.6, 0.6] });
    await vi.waitFor(() => expect(letture.length).toBe(2));
    expect(scelte[1]?.lati?.sinistra[0]?.x).toBeCloseTo(0.4);
    expect(scelte[1]?.lati?.destra[0]?.x).toBeCloseTo(0.9);
    // Si sa già che era capovolta: si mostra subito dritta.
    expect(await s.leggiStato().immagine?.text()).toBe('girata');
  });

  it('riaprendo l’app a metà lettura si rifà lo stesso ritaglio', async () => {
    const s = await apri();
    await fotografa(s);
    s.tocca({ x: 0.1, y: su(2).y });
    await vi.waitFor(() => expect(letture.length).toBe(2));
    await s.conservata();
    const dopo = new SessioneCitazione(strumenti());
    await dopo.carica();
    dopo.apri(libroId);
    await vi.waitFor(() => expect(letture.length).toBe(3));
    expect(scelte[2]).toEqual(scelte[1]);
    await letta(dopo);
    expect(bozzaDi(dopo).estremi).toEqual([2]);
    await dopo.butta();
    expect(await archivio.elencaBozze()).toEqual([]);
  });

  it('una bozza di prima si legge ancora', async () => {
    const s = await apri();
    await fotografa(s);
    await letta(s);
    await s.conservata();
    const vecchia = JSON.parse(JSON.stringify(bozzaDi(s)));
    for (const campo of ['taglio', 'scelta', 'capovolta']) delete vecchia.foto[campo];
    for (const una of vecchia.foto.righe) delete una.sospetta;
    await archivio.aggiornaBozze({ citazione: vecchia }, ['citazione/originale']);
    const dopo = new SessioneCitazione(strumenti());
    await dopo.carica();
    expect(dopo.apri(libroId)).toBe(true);
    dopo.tocca(su(0));
    expect(bozzaDi(dopo).estremi).toEqual([0]);
  });
});
