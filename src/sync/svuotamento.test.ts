import { beforeEach, describe, expect, it } from 'vitest';
import { creaLettura, creaLibro, modificaLettura, modificaLibro } from '../dominio/crea';
import type { Libro } from '../dominio/schemi';
import { Dispositivo, profiliDiPrima } from './dispositivoDiProva';
import { GitHubFinto } from './githubFinto';

// Cancellare tutta la propria libreria, con altri dispositivi e altre persone.

const jpeg = (n: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, n, 0xff, 0xd9])]);
const crea = (titolo: string, login = 'anna') =>
  creaLibro({ titolo, autori: ['Ada Moro'], copertina: true }, login);
const leggi = (libro: Libro, utente = 'anna') =>
  creaLettura({ libroId: libro.id, utente, stato: 'letto', recensione: 'Mi è piaciuto.' });

const [faro, neve] = [crea('Il faro di carta'), crea('Quello che resta')] as [Libro, Libro];
const [delFaro, dellaNeve] = [leggi(faro), leggi(neve)];

let finto: GitHubFinto;
let telefono: Dispositivo;
let computer: Dispositivo;
let amica: Dispositivo;
let copia: string;
const tutti = async (...giro: Dispositivo[]) => {
  for (const d of giro) await d.sincronizza();
};
/** I file di una persona, escluso il profilo. */
const diAnna = () => {
  const suoi = Object.entries(finto.file).flatMap(([percorso, testo]) =>
    percorso.startsWith('libri/') && String(testo).includes('"creatoDa": "anna"')
      ? [percorso.slice(6, -5)]
      : [],
  );
  return Object.keys(finto.file)
    .filter((p) => p.startsWith('letture/anna/') || suoi.some((id) => p.includes(id)))
    .sort();
};
const titoli = async (d: Dispositivo) =>
  (await d.visibili.tutto()).libri
    .filter(({ creatoDa }) => creatoDa === d.login)
    .map(({ titolo }) => titolo)
    .sort();
const profilo = () => JSON.parse(String(finto.file['utenti/anna.json']));

beforeEach(async () => {
  finto = new GitHubFinto();
  finto.scriviAMano(profiliDiPrima('anna', 'bea'));
  telefono = new Dispositivo(finto, 'anna');
  computer = new Dispositivo(finto, 'anna');
  amica = new Dispositivo(finto, 'bea');
  for (const [i, libro] of [faro, neve].entries()) {
    await telefono.archivio.salva('libri', libro);
    await telefono.archivio.salvaCopertina(libro.id, jpeg(i));
  }
  for (const lettura of [delFaro, dellaNeve]) await telefono.archivio.salva('letture', lettura);
  await tutti(telefono, computer, amica);
  copia = (await amica.archivio.copiaLibro(faro.id, { stato: 'da-leggere' })).libro.id;
  await tutti(amica, telefono, computer);
});

describe('cancellare tutta la propria libreria', () => {
  it('in un commit solo sparisce ovunque, e nulla di altri cambia', async () => {
    const prima = { ...finto.file };
    const commit = finto.cronologia.length;
    const { libri, letture } = await telefono.archivio.cancellaLibreria();
    expect([libri.length, letture.length]).toEqual([2, 2]);
    await tutti(telefono);
    expect(finto.cronologia.length).toBe(commit + 1);
    expect(diAnna()).toEqual([]);
    await tutti(computer, amica, telefono);
    expect(finto.cronologia.length).toBe(commit + 1);
    for (const d of [telefono, computer]) {
      expect(await titoli(d)).toEqual([]);
      expect(await d.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    }

    // Restano amicizie, copie di Bea con la loro copertina, e il mio profilo.
    for (const file of [`libri/${copia}.json`, `copertine/${copia}.jpg`, 'utenti/bea.json']) {
      expect(finto.file[file]).toEqual(prima[file]);
    }
    const { svuotata, ...resto } = profilo();
    const { svuotata: _, ...comera } = JSON.parse(String(prima['utenti/anna.json']));
    expect(svuotata).toHaveLength(1);
    expect(resto).toEqual(comera);
    expect((await amica.visibili.relazioni()).get('anna')).toBe('amici');
    expect((await amica.visibili.tutto()).maiEntrati.size).toBe(0);
  });

  it('si annulla prima e dopo l’invio', async () => {
    const prima = { ...finto.file };
    await telefono.archivio.annullaCancellaLibreria(await telefono.archivio.cancellaLibreria());
    expect((await telefono.conteggi()).daInviare).toBe(0);

    const svuotata = await telefono.archivio.cancellaLibreria();
    await tutti(telefono, computer);
    const commit = finto.cronologia.length;
    await telefono.archivio.annullaCancellaLibreria(svuotata);
    await tutti(telefono);
    expect(finto.cronologia.length).toBe(commit + 1);
    expect(finto.file).toEqual(prima);
    await tutti(computer);
    expect(await titoli(computer)).toEqual([faro.titolo, neve.titolo]);
    expect((await computer.conteggi()).conflitti).toBe(0);
  });

  it('annullando tornano anche i libri mai partiti, con la copertina', async () => {
    const nuovo = crea('Scritto in treno');
    await telefono.archivio.salva('libri', nuovo);
    await telefono.archivio.salvaCopertina(nuovo.id, jpeg(9));
    const svuotata = await telefono.archivio.cancellaLibreria();
    await tutti(telefono);
    expect(finto.scritture.some(({ percorso }) => percorso.includes(nuovo.id))).toBe(false);
    await telefono.archivio.annullaCancellaLibreria(svuotata);
    await tutti(telefono);
    expect(finto.file[`copertine/${nuovo.id}.jpg`]).toBeDefined();
    expect(await titoli(telefono)).toHaveLength(3);
  });

  it('due volte di fila, prima dell’invio, vale per i libri di tutte e due', async () => {
    await telefono.archivio.cancellaLibreria();
    await telefono.archivio.salva('libri', crea('Aggiunto dopo'));
    await telefono.archivio.cancellaLibreria();
    await computer.archivio.salva('letture', leggi(faro));
    await tutti(computer, telefono);
    expect(await telefono.locale.sospesi()).toMatchObject([{ id: faro.id }]);
  });

  it('prima vanno decise le scelte in sospeso', async () => {
    await telefono.archivio.salva('libri', modificaLibro(faro, { titolo: 'Uno' }, 'anna'));
    await computer.archivio.salva('libri', modificaLibro(faro, { titolo: 'Due' }, 'anna'));
    await tutti(telefono, computer);
    await expect(computer.archivio.cancellaLibreria()).rejects.toThrow('scelte');
    expect(await titoli(computer)).toHaveLength(2);
  });
});

describe('un altro mio dispositivo, offline durante la cancellazione', () => {
  const svuota = async () => {
    const svuotata = await telefono.archivio.cancellaLibreria();
    await tutti(telefono);
    return svuotata;
  };
  /** Che cosa può esserci di non inviato sul computer. */
  const MODIFICHE: [string, () => Promise<void>][] = [
    [
      'un campo del libro',
      () => computer.archivio.salva('libri', modificaLibro(faro, { pagine: 9 }, 'anna')),
    ],
    [
      'il voto di una lettura',
      () => computer.archivio.salva('letture', modificaLettura(delFaro, { voto: 5 })),
    ],
    ['una lettura nuova', () => computer.archivio.salva('letture', leggi(faro))],
    ['la copertina', () => computer.archivio.salvaCopertina(faro.id, jpeg(7))],
    [
      'la copertina e un campo insieme',
      () => computer.archivio.cambiaCopertina(modificaLibro(faro, { pagine: 9 }, 'anna'), jpeg(7)),
    ],
  ];

  for (const [nome, modifica] of MODIFICHE) {
    it(`chiede se ha modificato ${nome}`, async () => {
      await modifica();
      await svuota();
      await tutti(computer, telefono, computer);
      // Nulla è tornato, nulla è perso, e si chiede una volta sola.
      expect(diAnna()).toEqual([]);
      expect(await titoli(telefono)).toEqual([]);
      expect(await titoli(computer)).toEqual([faro.titolo]);
      expect(await computer.conteggi()).toEqual({ daInviare: 0, conflitti: 1, soloQui: 0 });
      expect(await computer.locale.conflitti()).toEqual([]);
      const [sospeso, ...altri] = await computer.locale.sospesi();
      expect(sospeso).toMatchObject({ id: faro.id, titolo: faro.titolo, altrove: false });
      expect(altri).toEqual([]);

      // Tenerlo lo riporta ovunque, con la lettura e la copertina che aveva.
      await computer.archivio.decidiSospesi([faro.id], true);
      await tutti(computer, telefono);
      expect(await titoli(telefono)).toEqual([faro.titolo]);
      expect(diAnna()).toContain(`letture/anna/${delFaro.id}.json`);
      expect(diAnna()).toContain(`copertine/${faro.id}.jpg`);
      expect((await telefono.conteggi()).conflitti).toBe(0);
    });

    it(`cancella anche lì, se si vuole, pur avendo modificato ${nome}`, async () => {
      await modifica();
      await svuota();
      await tutti(computer);
      const commit = finto.cronologia.length;
      await computer.archivio.decidiSospesi([faro.id], false);
      await tutti(computer, telefono, computer);
      expect(finto.cronologia.length).toBe(commit);
      expect(await titoli(computer)).toEqual([]);
      expect(await computer.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    });
  }

  it('chiede anche per un libro mai partito', async () => {
    const nuovo = crea('Scritto in treno');
    await computer.archivio.salva('libri', nuovo);
    await computer.archivio.salva('letture', leggi(nuovo));
    await svuota();
    await tutti(computer);
    expect(diAnna()).toEqual([]);
    expect(await computer.locale.sospesi()).toMatchObject([{ id: nuovo.id, letture: 1 }]);
    await computer.archivio.decidiSospesi([nuovo.id], true);
    await tutti(computer, telefono);
    expect(await titoli(telefono)).toEqual(['Scritto in treno']);
  });

  it('chiede anche se la rete cade nel mezzo della ricezione', async () => {
    await computer.archivio.salva('letture', leggi(faro));
    await svuota();
    for (let richieste = 1; richieste < 12; richieste++) {
      let fatte = 0;
      computer.rete = async (richiesta) => {
        if (fatte++ >= richieste) throw new TypeError('Failed to fetch');
        return finto.fetch(richiesta);
      };
      await computer.sincronizza().catch(() => {});
    }
    computer.rete = finto.fetch;
    await tutti(computer);
    expect(diAnna()).toEqual([]);
    expect(await computer.locale.sospesi()).toHaveLength(1);
  });

  it('se la cancellazione si annulla, non c’è più nulla da decidere', async () => {
    await computer.archivio.salva('letture', leggi(faro));
    const svuotata = await svuota();
    await tutti(computer);
    await telefono.archivio.annullaCancellaLibreria(svuotata);
    await tutti(telefono, computer, telefono);
    expect(await computer.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    const letture = (await telefono.archivio.elenca('letture')).dati;
    expect(letture.filter(({ libroId }) => libroId === faro.id)).toHaveLength(2);
  });

  it('chi si collega per la prima volta tiene i libri che ha aggiunto prima', async () => {
    await svuota();
    const nuovo = new Dispositivo(finto, 'anna');
    await nuovo.archivio.salva('libri', crea('Sul telefono nuovo'));
    await tutti(nuovo, telefono);
    expect(await titoli(telefono)).toEqual(['Sul telefono nuovo']);
    expect((await nuovo.conteggi()).conflitti).toBe(0);
  });

  it('dopo aver ricevuto la cancellazione, i libri nuovi partono come sempre', async () => {
    await svuota();
    await tutti(computer);
    await computer.archivio.salva('libri', crea('Si ricomincia'));
    await tutti(computer, telefono);
    expect(await titoli(telefono)).toEqual(['Si ricomincia']);
  });
});

describe('una modifica arrivata prima della cancellazione', () => {
  it.each([
    ['una lettura nuova', () => computer.archivio.salva('letture', leggi(faro))],
    [
      'un campo del libro',
      () => computer.archivio.salva('libri', modificaLibro(faro, { pagine: 9 }, 'anna')),
    ],
    [
      'il voto di una lettura',
      () => computer.archivio.salva('letture', modificaLettura(delFaro, { voto: 5 })),
    ],
    ['la copertina', () => computer.archivio.salvaCopertina(faro.id, jpeg(7))],
  ])('chiede dove si è cancellato: %s', async (_, modifica) => {
    await telefono.archivio.cancellaLibreria();
    await modifica();
    await tutti(computer, telefono);
    expect(await telefono.locale.sospesi()).toMatchObject([{ id: faro.id, altrove: true }]);
    expect(await titoli(telefono)).toEqual([faro.titolo]);
    // Il resto è già cancellato; questo aspetta, intero.
    expect(diAnna().some((percorso) => percorso.includes(neve.id))).toBe(false);
    expect(diAnna()).toContain(`letture/anna/${delFaro.id}.json`);
    await tutti(computer, telefono);
    expect(await titoli(computer)).toEqual([faro.titolo]);

    await telefono.archivio.decidiSospesi([faro.id], false);
    await tutti(telefono, computer);
    expect(diAnna()).toEqual([]);
    expect(await titoli(computer)).toEqual([]);
    expect((await telefono.conteggi()).conflitti).toBe(0);
  });
});
