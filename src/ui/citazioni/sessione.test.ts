import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Archivio, TEMPI_CITAZIONI } from '../../archivio/archivio';
import { DepositoMemoria } from '../../archivio/depositoMemoria';
import { ACCESSO } from '../../archivio/identita';
import { creaLibro } from '../../dominio/crea';
import { CITAZIONE_MASSIMA } from '../../dominio/schemi';
import type { RigaOcr } from '../../ocr/motore';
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
  spianaFoto: async (file, segnale) => {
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
