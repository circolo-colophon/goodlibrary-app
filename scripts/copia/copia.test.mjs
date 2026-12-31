import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { creaCitazione, creaLettura, creaLibro } from '../../src/dominio/crea';
import { scriviJson } from '../../src/dominio/formato';
import { percorsoDi } from '../../src/dominio/percorsi';
import { Dispositivo, profiliDiPrima } from '../../src/sync/dispositivoDiProva';
import { GitHubFinto } from '../../src/sync/githubFinto';
import {
  daTogliere,
  ErroreCopia,
  faiCopia,
  giorniDa,
  giornoDi,
  giroAutomatico,
  preparaCartella,
  provaCopia,
  vaBene,
} from './copia.mjs';
import { AVVIO, attivita, ETICHETTA, preparaFile } from './installa.mjs';

// La repository dei dati è finta, sta in una cartella temporanea e contiene libri inventati.

let base;
let origine;
let cartella;
let stato;
let avvisi;
const LIBRI = Array.from({ length: 10 }, (_, i) =>
  creaLibro({ titolo: `Libro inventato ${i}` }, i < 6 ? 'anna' : 'bea'),
);

const git = (dove, ...argomenti) =>
  execFileSync(
    'git',
    ['-c', 'user.name=Prova', '-c', 'user.email=prova@example.invalid', ...argomenti],
    {
      cwd: dove,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  ).trim();
function commit(file, messaggio = 'prova') {
  for (const [percorso, contenuto] of Object.entries(file)) {
    const intero = join(origine, percorso);
    mkdirSync(dirname(intero), { recursive: true });
    if (contenuto === null) rmSync(intero, { force: true });
    else writeFileSync(intero, contenuto);
  }
  git(origine, 'add', '-A');
  git(origine, 'commit', '--quiet', '--allow-empty', '-m', messaggio);
}
const togliLibri = (quanti) =>
  commit(Object.fromEntries(LIBRI.slice(0, quanti).map((l) => [percorsoDi('libri', l), null])));
const copie = (dentro = '') =>
  existsSync(join(cartella, dentro))
    ? readdirSync(join(cartella, dentro))
        .filter((nome) => nome.endsWith('.bundle'))
        .sort()
    : [];
const giorno = (n, ore = 12) => new Date(2027, 0, 4 + n, ore, 30);
const giro = (adesso, opzioni = {}) =>
  giroAutomatico({
    origine,
    cartella,
    stato,
    adesso,
    avvisa: async (titolo, testo) => {
      avvisi.push(`${titolo} | ${testo}`);
      return true;
    },
    scrivi: () => {},
    attendi: async () => {},
    ...opzioni,
  });

beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'copia-')));
  origine = join(base, 'origine');
  cartella = join(base, 'copie');
  stato = join(base, 'stato.json');
  avvisi = [];
  mkdirSync(origine);
  git(origine, 'init', '--quiet', '-b', 'main');
  const lettura = creaLettura({ libroId: LIBRI[0].id, utente: 'anna', stato: 'letto' });
  const testo = 'La luce tornava ogni sera.';
  const citazione = creaCitazione({ libroId: LIBRI[0].id, utente: 'anna', testo, pagina: 12 });
  commit({
    'README.md': 'dati inventati\n',
    ...profiliDiPrima('anna', 'bea'),
    ...Object.fromEntries(LIBRI.map((l) => [percorsoDi('libri', l), scriviJson('libri', l)])),
    [percorsoDi('letture', lettura)]: scriviJson('letture', lettura),
    [percorsoDi('citazioni', citazione)]: scriviJson('citazioni', citazione),
    [`copertine/${LIBRI[0].id}.jpg`]: Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 2, 7, 0xff, 0xd9]),
  });
  git(origine, 'branch', 'altro');
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('una copia', () => {
  it('contiene tutti i rami e la cronologia, e la legge solo chi la fa', async () => {
    commit({ 'README.md': 'cambiato\n' });
    const { percorso, contenuto, strano } = await faiCopia({
      origine,
      cartella,
      adesso: giorno(0),
    });
    expect(percorso).toBe(join(cartella, 'goodlibrary-2027-01-04-1230.bundle'));
    expect(contenuto).toMatchObject({
      libri: 10,
      copertine: 1,
      letture: 1,
      citazioni: 1,
      persone: 2,
    });
    expect(strano).toBeNull();
    expect(statSync(cartella).mode & 0o777).toBe(0o700);
    expect(statSync(percorso).mode & 0o777).toBe(0o600);
    expect(git(base, 'bundle', 'list-heads', percorso)).toContain('refs/heads/altro');
    // Non resta nulla di mezzo.
    expect(readdirSync(cartella)).toEqual(['goodlibrary-2027-01-04-1230.bundle']);
  });

  it('restringe i permessi se qualcuno li ha allargati', async () => {
    const { percorso } = await faiCopia({ origine, cartella, adesso: giorno(0) });
    chmodSync(cartella, 0o755);
    chmodSync(percorso, 0o644);
    await faiCopia({ origine, cartella, adesso: giorno(1) });
    expect(statSync(cartella).mode & 0o777).toBe(0o700);
    expect(statSync(percorso).mode & 0o777).toBe(0o600);
  });

  it('non va dove finirebbe in iCloud, nemmeno passando da un collegamento', async () => {
    for (const dove of [
      'Library/Mobile Documents/com~apple~CloudDocs/copie',
      'Library/CloudStorage/Altro/copie',
      'Desktop/copie',
      'Documents/copie',
    ]) {
      await expect(preparaCartella(join(base, dove), base)).rejects.toMatchObject({
        motivo: 'icloud',
      });
    }
    symlinkSync(join(base, 'Desktop', 'copie'), join(base, 'finta'));
    await expect(preparaCartella(join(base, 'finta'), base)).rejects.toThrow('iCloud');
    await preparaCartella(join(base, 'GoodLibrary-copie'), base);
  });

  it('se non riesce non lascia nulla, e il messaggio non contiene l’accesso', async () => {
    await faiCopia({ origine, cartella, adesso: giorno(0) });
    const errore = await faiCopia({
      origine: 'http://chiunque:segreto@127.0.0.1:9/x.git',
      cartella,
      adesso: giorno(1),
    }).catch((e) => e);
    expect(errore).toBeInstanceOf(ErroreCopia);
    expect(errore.motivo).toBe('rete');
    expect(`${errore.message} ${errore.dettagli}`).not.toContain('segreto');
    expect(readdirSync(cartella)).toHaveLength(1);
  });

  it('un file rovinato non passa la prova', async () => {
    const { percorso } = await faiCopia({ origine, cartella, adesso: giorno(0) });
    expect(await provaCopia({ cartella, adesso: giorno(3) })).toMatchObject({
      giorni: 3,
      quante: 1,
      contenuto: { libri: 10 },
    });
    const byte = readFileSync(percorso);
    byte[byte.length - 60] ^= 0xff;
    writeFileSync(percorso, byte);
    await expect(provaCopia({ cartella })).rejects.toBeInstanceOf(ErroreCopia);
  });
});

describe('copie da controllare', () => {
  it('una vecchia rovinata non ferma quelle nuove, e non se ne toglie nessuna', async () => {
    await giro(giorno(0));
    await giro(giorno(7));
    writeFileSync(join(cartella, 'automatiche', copie('automatiche')[1]), 'rovinata');
    avvisi = [];
    togliLibri(5);
    await giro(giorno(14));
    expect(avvisi).toEqual([
      // Il confronto è con la più recente che si apre.
      expect.stringContaining('Ci sono 5 libri, nella copia di prima erano 10'),
      expect.stringContaining('Non si apre più goodlibrary-2027-01-11-1230.bundle'),
    ]);
    expect(copie('automatiche')).toHaveLength(3);
  });

  it('oltre un quinto dei libri in meno: la segnala, finché non si dice che va bene', async () => {
    await giro(giorno(0));
    togliLibri(2);
    await giro(giorno(7));
    expect(copie('automatiche').at(-1)).not.toContain('da-controllare');
    togliLibri(6);
    avvisi = [];
    await giro(giorno(14));
    expect(copie('automatiche').at(-1)).toContain('da-controllare');
    expect(avvisi).toEqual([
      expect.stringMatching(
        /copia da controllare \| Ci sono 4 libri, .* erano 8\..*nessuna di prima/,
      ),
    ]);
    // Una copia povera non diventa il nuovo termine di paragone da sola.
    await giro(giorno(21));
    expect(copie('automatiche').at(-1)).toContain('da-controllare');
    expect(avvisi).toHaveLength(2);
    expect(await vaBene(cartella)).toBe(2);
    await giro(giorno(28));
    expect(copie('automatiche').at(-1)).not.toContain('da-controllare');
    expect(avvisi).toHaveLength(2);
  });

  it('se la cronologia è stata riscritta, anche con gli stessi libri', async () => {
    await faiCopia({ origine, cartella, adesso: giorno(0) });
    git(origine, 'checkout', '--quiet', '--orphan', 'nuovo');
    commit({}, 'da zero');
    git(origine, 'branch', '-M', 'main');
    const { strano, percorso } = await faiCopia({ origine, cartella, adesso: giorno(1) });
    expect(strano).toContain('riscritta');
    expect(percorso).toContain('da-controllare');
  });

  it('se manca il ramo dei dati', async () => {
    git(origine, 'checkout', '--quiet', 'altro');
    git(origine, 'branch', '-D', 'main');
    const { strano } = await faiCopia({ origine, cartella, adesso: giorno(0) });
    expect(strano).toContain('manca il ramo');
  });
});

describe('quali si tengono', () => {
  const nome = (d, coda = '') => `goodlibrary-${giornoDi(d)}-1230${coda}.bundle`;

  it('le ultime 8 e la prima di ogni mese, e mai ciò che non riconosce', () => {
    const settimane = Array.from({ length: 30 }, (_, i) => nome(new Date(2027, 0, 4 + 7 * i)));
    const tolte = daTogliere([
      ...settimane,
      'altro.bundle',
      nome(new Date(2027, 0, 5), '-da-controllare'),
    ]);
    const restano = settimane.filter((uno) => !tolte.includes(uno));
    expect(restano.slice(-8)).toEqual(settimane.slice(-8));
    expect(restano.slice(0, -8).map((uno) => uno.slice(12, 22))).toEqual([
      '2027-01-04',
      '2027-02-01',
      '2027-03-01',
      '2027-04-05',
      '2027-05-03',
    ]);
    expect(tolte.every((uno) => settimane.includes(uno))).toBe(true);
  });

  it('togliendo ogni settimana resta sempre una copia per ogni mese', () => {
    let presenti = [];
    for (let i = 0; i < 80; i++) {
      presenti.push(nome(new Date(2027, 0, 4 + 7 * i)));
      const tolte = daTogliere(presenti);
      presenti = presenti.filter((uno) => !tolte.includes(uno));
    }
    expect(new Set(presenti.map((uno) => uno.slice(12, 19))).size).toBe(19);
    expect(presenti.length).toBeLessThan(28);
  });

  it('il giro automatico non tocca le copie fatte a mano o già presenti', async () => {
    mkdirSync(join(cartella, 'automatiche'), { recursive: true });
    // Dieci vecchie fuori e dieci vecchie dentro, dello stesso mese.
    const vecchie = Array.from({ length: 10 }, (_, i) => nome(new Date(2026, 9, 1 + i)));
    for (const uno of vecchie) {
      writeFileSync(join(cartella, uno), 'vecchia');
      writeFileSync(join(cartella, 'automatiche', uno), 'vecchia');
    }
    writeFileSync(join(cartella, 'appunti.txt'), 'mio');
    // L'ultima buona, per il confronto.
    await faiCopia({ origine, cartella, adesso: giorno(-1) });
    await giro(giorno(0));
    expect(copie()).toEqual([...vecchie, nome(giorno(-1))].sort());
    expect(existsSync(join(cartella, 'appunti.txt'))).toBe(true);
    expect(copie('automatiche')).toEqual([vecchie[0], ...vecchie.slice(3), nome(giorno(0))]);
  });

  it('una copia non riuscita, o da controllare, non ne elimina nessuna', async () => {
    mkdirSync(join(cartella, 'automatiche'), { recursive: true });
    const vecchie = Array.from({ length: 12 }, (_, i) => nome(new Date(2026, 9, 1 + i)));
    for (const uno of vecchie) writeFileSync(join(cartella, 'automatiche', uno), 'vecchia');
    await faiCopia({ origine, cartella, adesso: giorno(-1) });
    await giro(giorno(0), { origine: join(base, 'non-esiste') });
    expect(copie('automatiche')).toEqual(vecchie);
    togliLibri(8);
    await giro(giorno(0));
    expect(copie('automatiche')).toHaveLength(13);
  });
});

describe('il giro automatico', () => {
  it('una volta a settimana, a giorni di calendario', async () => {
    expect(giorniDa(new Date(2027, 0, 4, 23, 59), new Date(2027, 0, 11, 0, 1))).toBe(7);
    // Il passaggio all'ora legale non sposta il conto.
    expect(giorniDa(new Date(2027, 2, 25, 12), new Date(2027, 3, 1, 12))).toBe(7);
    for (let ora = 0; ora < 24 * 15; ora += 6) await giro(giorno(0, ora));
    expect(copie('automatiche').map((uno) => uno.slice(12, 22))).toEqual([
      '2027-01-04',
      '2027-01-11',
      '2027-01-18',
    ]);
    expect(avvisi).toEqual([
      expect.stringContaining('La prima copia automatica è riuscita: 10 libri'),
    ]);
  });

  it('se il Mac era spento recupera al primo giro', async () => {
    await giro(giorno(0));
    await giro(giorno(12));
    expect(copie('automatiche')).toHaveLength(2);
  });

  it('se non riesce avvisa, una volta al giorno, e dice quando torna a riuscire', async () => {
    await giro(giorno(0));
    avvisi = [];
    const rotta = { origine: join(base, 'non-esiste') };
    for (const ora of [9, 10, 11]) expect(await giro(giorno(7, ora), rotta)).toBe(false);
    expect(avvisi).toEqual([
      expect.stringMatching(/copia non riuscita \| .*L’ultima riuscita è di 7 giorni fa\. Riprovo/),
    ]);
    await giro(giorno(8), rotta);
    expect(avvisi).toHaveLength(2);
    expect(await giro(giorno(8, 13))).toBe(true);
    expect(avvisi.at(-1)).toContain('ora è riuscita');
    await giro(giorno(15));
    expect(avvisi).toHaveLength(3);
  });

  it('dopo più di 15 giorni lo dice, non prima', async () => {
    await giro(giorno(0));
    avvisi = [];
    const rotta = { origine: join(base, 'non-esiste') };
    await giro(giorno(15), rotta);
    expect(avvisi.at(-1)).toContain('copia non riuscita');
    await giro(giorno(16), rotta);
    expect(avvisi.at(-1)).toMatch(/copie ferme \| .*di 16 giorni fa/);
  });

  it('senza rete riprova qualche volta prima di arrendersi', async () => {
    let attese = 0;
    const attendi = async () => {
      attese++;
    };
    await giro(giorno(0), { origine: 'http://127.0.0.1:9/x.git', attendi });
    expect(attese).toBe(3);
    expect(avvisi).toHaveLength(1);
  });

  it('se la notifica non parte ci riprova al giro dopo', async () => {
    const rotta = { origine: join(base, 'non-esiste') };
    await giro(giorno(0), { ...rotta, avvisa: async () => false });
    await giro(giorno(0, 13), rotta);
    expect(avvisi).toHaveLength(1);
  });
});

describe('ripristino', () => {
  it('da una copia a una repository vuota: stessi file, e l’app li legge', async () => {
    const { percorso } = await faiCopia({ origine, cartella, adesso: giorno(0) });
    const [vuota, aperta] = [join(base, 'vuota.git'), join(base, 'aperta')];
    git(base, 'init', '--quiet', '--bare', '-b', 'main', vuota);
    git(base, 'clone', '--quiet', '--mirror', percorso, join(base, 'da-copia.git'));
    git(join(base, 'da-copia.git'), 'push', '--quiet', vuota, 'refs/heads/*:refs/heads/*');
    git(base, 'clone', '--quiet', vuota, aperta);
    expect(git(aperta, 'rev-parse', 'main')).toBe(git(origine, 'rev-parse', 'main'));
    const file = Object.fromEntries(
      git(aperta, 'ls-files')
        .split('\n')
        .map((nome) => [nome, new Uint8Array(readFileSync(join(aperta, nome)))]),
    );
    for (const [nome, byte] of Object.entries(file)) {
      expect(byte).toEqual(new Uint8Array(readFileSync(join(origine, nome))));
    }
    const finto = new GitHubFinto();
    finto.scriviAMano(file);
    const anna = new Dispositivo(finto, 'anna');
    await anna.sincronizza();
    expect((await anna.visibili.tutto()).libri).toHaveLength(10);
    expect((await anna.locale.stato()).scarti).toEqual([]);
  });
});

describe('ciò che si installa', () => {
  it('se il programma non parte lo dice comunque, una volta al giorno', () => {
    const dove = join(base, 'Cartella con spazi');
    preparaFile(dove);
    expect(statSync(join(dove, 'copia-goodlibrary')).mode & 0o777).toBe(0o700);
    const finti = join(base, 'finti');
    mkdirSync(finti);
    writeFileSync(join(finti, 'node'), '#!/bin/sh\nexit "$CODICE"\n', { mode: 0o755 });
    writeFileSync(join(finti, 'notifica'), `#!/bin/sh\necho "$2" >> "${base}/notifiche"\n`, {
      mode: 0o755,
    });
    const lancia = (codice) =>
      spawnSync(join(dove, 'copia-goodlibrary'), {
        cwd: '/',
        env: { PERCORSI: finti, NOTIFICA: join(finti, 'notifica'), CODICE: String(codice) },
      }).status;
    const notifiche = () =>
      existsSync(join(base, 'notifiche'))
        ? readFileSync(join(base, 'notifiche'), 'utf8').trim().split('\n').length
        : 0;
    expect([lancia(0), lancia(3), notifiche()]).toEqual([0, 3, 0]);
    expect([lancia(127), lancia(1), notifiche()]).toEqual([127, 1, 1]);
  });

  it('nei file non ci sono chiavi, e il Mac accetta la descrizione', () => {
    const testo = attivita('/Users/io/Library/Application Support/Good & Library');
    expect(testo).toContain(ETICHETTA);
    expect(testo).toContain('Good &amp; Library/copia-goodlibrary');
    expect(
      AVVIO + testo + readFileSync(new URL('./copia.mjs', import.meta.url), 'utf8'),
    ).not.toMatch(/(github_pat|gh[a-z])_[A-Za-z0-9]{10}/);
    if (process.platform !== 'darwin') return;
    writeFileSync(join(base, 'a.plist'), testo);
    expect(spawnSync('plutil', ['-lint', join(base, 'a.plist')]).status).toBe(0);
  });
});
