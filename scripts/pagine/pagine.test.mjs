import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { creaLibro } from '../../src/dominio/crea';
import { scriviJson } from '../../src/dominio/formato';
import { leggiNumeri } from '../../src/dominio/numeriPagina';
import { percorsoDi } from '../../src/dominio/percorsi';
import { faiCopia } from '../copia/copia.mjs';
import { DA_CARICARE, preparaFile } from './pagine.mjs';
import { isbn10, isbn13, proponi, titoliSimili, ultimaPagina } from './regole.mjs';
import { figli, intero, leggiPezzo, leggiScheda, pezzo, Sbn } from './sbn.mjs';

// Libri, ISBN e catalogo sono inventati: nessun test parla con SBN.

const scheda = (descrizione, anno = 2020, titolo = 'Il faro di carta') => ({
  titolo,
  anno,
  descrizione,
});
const FARO = { titolo: 'Il faro di carta' };

describe('regole', () => {
  it('riconosce un ISBN in ogni forma, e rifiuta quelli sbagliati', () => {
    expect(isbn13('978-88-00-00001-7')).toBe('9788800000017');
    expect(isbn13('88-00-00007-X')).toBe('9788800000079');
    expect(isbn13('9788800000018')).toBeNull();
    expect(isbn13(null)).toBeNull();
    expect(isbn10('9788800000079')).toBe('880000007X');
    expect(isbn10('9791200000006')).toBeNull();
  });

  it('prende l’ultima pagina in cifre arabe', () => {
    const casi = {
      '155 p.': 155,
      'XXIII, 294 p.': 294,
      'XLVI , 424 p.': 424,
      'XXXIII, [1], 493, [3] p.': 493,
      '40, XXI, 188 p.': 188,
      '240 p., 16 p. di tav.': 240,
      '103p.': 103,
      '180 p': 180,
      '[96] p.': null,
      '80 c.': null,
      'XII p.': null,
      '2 volumi': null,
      '1 v. (paginazione varia)': null,
      '': null,
    };
    for (const [descrizione, pagine] of Object.entries(casi)) {
      expect([descrizione, ultimaPagina(descrizione)]).toEqual([descrizione, pagine]);
    }
  });

  it('un solo numero è sicuro, anche in molte ristampe', () => {
    const schede = [scheda('X, 200 p.'), scheda('200 p.', 2010)];
    expect(proponi(FARO, schede)).toEqual({
      pagine: 200,
      sicuro: true,
      alternative: [],
      nota: null,
    });
  });

  it('con più numeri propone la stampa più vicina, e se non si sa il più frequente', () => {
    const schede = [scheda('210 p.', 2005), scheda('200 p.', 2015), scheda('200 p.', 2016)];
    expect(proponi({ ...FARO, stampa: 2006 }, schede)).toMatchObject({
      pagine: 210,
      sicuro: false,
      alternative: [200],
    });
    expect(proponi(FARO, schede)).toMatchObject({ pagine: 200, sicuro: false, alternative: [210] });
  });

  it('di un libro in più volumi propone la somma, come dubbio', () => {
    const volumi = [scheda('300 p.', 2019, 'Vol. 1'), scheda('X, 250 p.', 2019, 'Vol. 2')];
    const insieme = scheda('2 volumi', 2019);
    expect(proponi(FARO, [...volumi, insieme])).toMatchObject({
      pagine: 550,
      sicuro: false,
      alternative: [300, 250],
    });
    // Manca un volume, o c'è una ristampa di troppo: una somma sarebbe a caso.
    expect(proponi(FARO, [volumi[0], insieme]).pagine).toBeNull();
    expect(proponi(FARO, [...volumi, volumi[0], insieme]).pagine).toBeNull();
  });

  it('se in SBN l’ISBN è di un altro libro il numero non è sicuro', () => {
    const altro = [scheda('90 p.', 2020, 'Tutta un’altra cosa')];
    expect(proponi(FARO, altro)).toMatchObject({ pagine: 90, sicuro: false });
    expect(titoliSimili('Precipitevole', 'Precipitevolle')).toBe(true);
    expect(titoliSimili('It', 'It')).toBe(true);
    expect(titoliSimili('Il mare', 'Il vento')).toBe(false);
  });

  it('il numero letto sul libro vale più di SBN', () => {
    expect(proponi(FARO, [scheda('189 p.')], 190)).toMatchObject({ pagine: 190, sicuro: true });
    expect(proponi(FARO, [], 190)).toMatchObject({ pagine: 190, sicuro: true });
  });
});

/** Una scheda UNIMARC: indice dei campi e poi il loro contenuto. */
function unimarc(campi) {
  let [indice, contenuto] = ['', ''];
  for (const [nome, testo] of campi) {
    const campo = `${testo}\u001e`;
    const [quanto, da] = [campo, contenuto].map((parte) => Buffer.byteLength(parte));
    indice += nome + String(quanto).padStart(4, '0') + String(da).padStart(5, '0');
    contenuto += campo;
  }
  const base = 24 + indice.length + 1;
  const totale = base + Buffer.byteLength(contenuto) + 1;
  const testa = `${String(totale).padStart(5, '0')}nam  22${String(base).padStart(5, '0')}   45  `;
  return Buffer.from(`${testa}${indice}\u001e${contenuto}\u001d`);
}

describe('SBN', () => {
  const SCHEDA = unimarc([
    ['010', '  \u001fa978-88-00-00001-7'],
    ['200', '1 \u001faPerché il faro è di carta\u001ffAnna Verdi'],
    ['210', '  \u001faMilano\u001fcDel Molo\u001fd[2019]'],
    ['215', '  \u001faXII, 294 p.\u001fd20 cm'],
  ]);
  let server;
  let ricevuti;
  let rispondi;
  let presa;
  beforeEach(async () => {
    ricevuti = [];
    rispondi = ({ numero }) => {
      if (numero === 20) return pezzo(21, [pezzo(12, Buffer.from([1]))]);
      if (numero === 22) return pezzo(23, [intero(23, 1), pezzo(22, Buffer.from([1]))]);
      return pezzo(25, [pezzo(28, [pezzo(16, [pezzo(1, SCHEDA)])])]);
    };
    server = createServer((collegata) => {
      presa = collegata;
      collegata.on('error', () => {});
      collegata.on('data', (byte) => {
        ricevuti.push(byte);
        const risposta = rispondi(leggiPezzo(byte));
        if (!risposta) return collegata.destroy();
        // In due parti, come succede in rete.
        collegata.write(risposta.subarray(0, 3));
        setTimeout(() => collegata.write(risposta.subarray(3)), 5);
      });
    });
    await new Promise((pronto) => server.listen(0, '127.0.0.1', pronto));
  });
  afterEach(() => {
    presa?.destroy();
    server.close();
  });
  const cliente = (pausa = 0) =>
    new Sbn({ host: '127.0.0.1', porta: server.address().port, pausa });

  it('manda solo l’ISBN e legge titolo, anno e pagine', async () => {
    const sbn = cliente();
    expect(await sbn.cerca('9788800000017')).toEqual([
      { titolo: 'Perché il faro è di carta', anno: 2019, descrizione: 'XII, 294 p.' },
    ]);
    sbn.chiudi();
    expect(ricevuti.map((byte) => leggiPezzo(byte).numero)).toEqual([20, 22, 24]);
    const testi = (dati) =>
      figli(dati).flatMap((figlio) =>
        figlio.composto
          ? testi(figlio.dati)
          : /^[\x20-\x7e]{4,}$/.test(figlio.dati)
            ? [`${figlio.dati}`]
            : [],
      );
    expect([...new Set(ricevuti.flatMap((byte) => testi(leggiPezzo(byte).dati)))]).toEqual([
      'numeri-di-pagina',
      'default',
      'nopac',
      '9788800000017',
    ]);
  });

  it('aspetta tra una richiesta e l’altra', async () => {
    const sbn = cliente(60);
    const inizio = Date.now();
    await sbn.cerca('9788800000017');
    await sbn.cerca('9788800000017');
    sbn.chiudi();
    expect(Date.now() - inizio).toBeGreaterThanOrEqual(175);
  });

  it('un guasto è un errore, mai «non lo conosce», e la volta dopo si ricollega', async () => {
    const sbn = cliente();
    const bene = rispondi;
    rispondi = (richiesta) => (richiesta.numero === 22 ? null : bene(richiesta));
    await expect(sbn.cerca('9788800000017')).rejects.toThrow('SBN');
    rispondi = (richiesta) =>
      richiesta.numero === 22
        ? pezzo(23, [intero(23, 0), pezzo(22, Buffer.from([0]))])
        : bene(richiesta);
    await expect(sbn.cerca('9788800000017')).rejects.toThrow('rifiutato');
    rispondi = bene;
    expect(await sbn.cerca('9788800000017')).toHaveLength(1);
    sbn.chiudi();
  });

  it('una scheda senza i campi attesi resta vuota', () => {
    expect(leggiScheda(unimarc([['001', 'X']]))).toEqual({
      titolo: '',
      anno: null,
      descrizione: '',
    });
  });
});

describe('file da caricare', () => {
  let base;
  let origine;
  let uscita;
  let cartella;
  const ISBN = ['9788800000017', '9788800000024', '9788800000031', '9788800000048'];
  const [unico, vario, ignoto, letto] = ISBN.map((isbn, i) =>
    creaLibro({ titolo: `Libro inventato ${i}`, isbn, annoStampa: 2010 }, 'anna'),
  );
  const altri = [
    creaLibro({ titolo: 'Già contato', isbn: '9788800000055', pagine: 80 }, 'anna'),
    creaLibro({ titolo: 'Senza codice' }, 'anna'),
    creaLibro({ titolo: 'Codice storto', isbn: '9788800000018' }, 'anna'),
    creaLibro({ titolo: 'Quello di Bea', isbn: '9788800000062' }, 'bea'),
  ];
  const CATALOGO = {
    [ISBN[0]]: [scheda('120 p.', 2010, 'Libro inventato')],
    [ISBN[1]]: [scheda('130 p.', 2010, 'Libro inventato'), scheda('140 p.', 2020)],
  };

  const git = (...argomenti) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Prova', '-c', 'user.email=prova@example.invalid', ...argomenti],
      { cwd: origine, stdio: 'ignore' },
    );
  /** Un catalogo finto, che ricorda che cosa gli si chiede. */
  const catalogo = (cerca = async (isbn) => CATALOGO[isbn] ?? []) => {
    const chiesti = [];
    return {
      chiesti,
      chiudi: () => {},
      cerca: (isbn) => {
        chiesti.push(isbn);
        return cerca(isbn);
      },
    };
  };
  const prepara = (sbn, opzioni = {}) =>
    preparaFile({ cartella, uscita, sbn, racconta: () => {}, ...opzioni });
  const leggi = (nome) => readFileSync(join(uscita, nome), 'utf8');

  beforeEach(async () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'goodlibrary-prova-')));
    [origine, uscita, cartella] = ['origine', 'uscita', 'copie'].map((nome) => join(base, nome));
    mkdirSync(origine);
    git('init', '--quiet', '--initial-branch=main');
    const file = { 'circolo.json': JSON.stringify({ versione: 1, gestisce: 'anna' }) };
    for (const libro of [unico, vario, ignoto, letto, ...altri]) {
      file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
    }
    for (const [percorso, contenuto] of Object.entries(file)) {
      mkdirSync(dirname(join(origine, percorso)), { recursive: true });
      writeFileSync(join(origine, percorso), contenuto);
    }
    git('add', '-A');
    git('commit', '--quiet', '-m', 'prova');
    await faiCopia({ origine, cartella });
    mkdirSync(uscita);
    writeFileSync(join(uscita, 'verificati.json'), JSON.stringify({ [letto.id]: 99 }));
  });
  afterEach(() => rmSync(base, { recursive: true, force: true }));

  it('cerca solo i miei libri con ISBN e senza pagine, e l’app accetta il risultato', async () => {
    const sbn = catalogo();
    const esito = await prepara(sbn);
    expect(esito).toMatchObject({ sicuri: 2, dubbi: 1, senza: 3, nonCercati: 0 });
    expect(new Set(sbn.chiesti)).toEqual(new Set([ISBN[0], ISBN[1], ISBN[2], isbn10(ISBN[2])]));

    const file = leggiNumeri(leggi(DA_CARICARE), 'anna');
    expect(Object.fromEntries(file.libri.map((l) => [l.id, [l.pagine, l.sicuro]]))).toEqual({
      [unico.id]: [120, true],
      [vario.id]: [130, false],
      [letto.id]: [99, true],
    });
    expect(file.libri.find(({ id }) => id === vario.id)?.alternative).toEqual([140]);
    expect(file.libri.every((l) => l.modificatoIl === unico.modificatoIl)).toBe(true);
    const mancano = leggi('senza-numero.md');
    expect(mancano).toContain('Libro inventato 2: SBN non conosce questo ISBN.');
    expect(mancano).toContain('Senza codice: Non ha l’ISBN.');
    expect(mancano).toContain('Codice storto: L’ISBN ha una cifra sbagliata.');
    expect(leggi(DA_CARICARE) + mancano).not.toContain('Bea');
  });

  it('rilanciato non richiede nulla; con --riprova solo ciò che non aveva trovato', async () => {
    await prepara(catalogo());
    const prima = leggi(DA_CARICARE);
    const secondo = catalogo();
    await prepara(secondo);
    expect(secondo.chiesti).toEqual([]);
    expect(leggi(DA_CARICARE)).toBe(prima);
    const terzo = catalogo();
    await prepara(terzo, { riprova: true });
    expect(terzo.chiesti).toEqual([ISBN[2], isbn10(ISBN[2])]);
  });

  it('se SBN si guasta si ferma, tiene ciò che ha e riprende da lì', async () => {
    let risposte = 0;
    const guasto = catalogo(async (isbn) => {
      if (risposte++) throw new Error('SBN non risponde.');
      return CATALOGO[isbn] ?? [scheda('50 p.', 2010, 'Libro inventato')];
    });
    expect((await prepara(guasto)).nonCercati).toBe(2);
    const dopo = catalogo();
    expect((await prepara(dopo)).nonCercati).toBe(0);
    expect(dopo.chiesti).not.toContain(guasto.chiesti[0]);
  });

  it('non tocca la repository, e rifiuta una copia vecchia o che non c’è', async () => {
    const stato = () => execFileSync('git', ['rev-parse', 'HEAD'], { cwd: origine }).toString();
    const prima = stato();
    await prepara(catalogo());
    expect(stato()).toBe(prima);
    const traDueMesi = new Date(Date.now() + 60 * 86_400_000);
    await expect(prepara(catalogo(), { adesso: traDueMesi })).rejects.toThrow('npm run copia');
    await expect(prepara(catalogo(), { cartella: join(base, 'vuota') })).rejects.toThrow('nessuna');
  });
});
