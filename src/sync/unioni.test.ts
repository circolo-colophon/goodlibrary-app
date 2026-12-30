import { beforeEach, describe, expect, it } from 'vitest';
import { confronta } from '../dominio/confronta';
import { creaLettura, creaLibro, modificaLibro } from '../dominio/crea';
import type { Libro } from '../dominio/schemi';
import { Dispositivo, profiliDiPrima } from './dispositivoDiProva';
import { GitHubFinto } from './githubFinto';

const jpeg = (n: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, n, 0xff, 0xd9])]);
const crea = (editore: string, giorno: number) =>
  creaLibro(
    { titolo: 'Il faro di carta', autori: ['Anna Verdi'], editore, copertina: true },
    'anna',
    new Date(Date.UTC(2026, 0, giorno)),
  );
const [primo, doppio] = [crea('Molo', 1), crea('Molo', 2)] as [Libro, Libro];
const COPERTINA = { copertina: 'togli' } as const;
const lettura = (libroId: string) =>
  creaLettura({ libroId, utente: 'anna', stato: 'letto', recensione: 'Mi è piaciuto.' });
const [delPrimo, delDoppio] = [lettura(primo.id), lettura(doppio.id)];

let finto: GitHubFinto;
let telefono: Dispositivo;
let computer: Dispositivo;
let amica: Dispositivo;
const presenti = () =>
  Object.keys(finto.file)
    .filter((percorso) => percorso.startsWith('libri/'))
    .map((percorso) => percorso.slice(6, -5))
    .sort();
const tutti = async (...giro: Dispositivo[]) => {
  for (const d of giro) await d.sincronizza();
};
const doveSono = async (d: Dispositivo) =>
  Object.fromEntries((await d.archivio.elenca('letture')).dati.map((l) => [l.id, l.libroId]));
const unisci = (d: Dispositivo, tieni = primo, togli = doppio) =>
  d.archivio.unisci({ tieni, togli }, COPERTINA);

beforeEach(async () => {
  finto = new GitHubFinto();
  finto.scriviAMano(profiliDiPrima('anna', 'bea'));
  telefono = new Dispositivo(finto, 'anna');
  computer = new Dispositivo(finto, 'anna');
  amica = new Dispositivo(finto, 'bea');
  for (const libro of [primo, doppio]) await telefono.archivio.salva('libri', libro);
  await telefono.archivio.salvaCopertina(primo.id, jpeg(1));
  await telefono.archivio.salvaCopertina(doppio.id, jpeg(2));
  await tutti(telefono, computer, amica, telefono, computer);
  for (const libro of [primo, doppio]) {
    const sha = await computer.locale.copertinaMancante(libro.id);
    const n = libro === primo ? 1 : 2;
    const byte = new Uint8Array(await jpeg(n).arrayBuffer());
    if (sha) await computer.locale.conservaCopertina(libro.id, sha, byte);
  }
});

describe('unire due doppioni, con altri dispositivi', () => {
  it('parte con una sincronizzazione sola, e così l’annullamento', async () => {
    await telefono.archivio.salva('letture', delDoppio);
    await tutti(telefono);
    const prima = { ...finto.file };
    let commit = finto.cronologia.length;
    const unione = await unisci(telefono);
    await tutti(telefono, computer);
    expect(finto.cronologia.length).toBe(commit + 1);
    expect(presenti()).toEqual([primo.id]);
    expect(finto.file[`copertine/${doppio.id}.jpg`]).toBeUndefined();
    expect(finto.file[`copertine/${primo.id}.jpg`]).toEqual(prima[`copertine/${doppio.id}.jpg`]);
    expect(await doveSono(computer)).toEqual({ [delDoppio.id]: primo.id });

    commit = finto.cronologia.length;
    await telefono.archivio.annullaUnione(unione);
    await tutti(telefono, computer);
    expect(finto.cronologia.length).toBe(commit + 1);
    expect(presenti()).toEqual([primo.id, doppio.id].sort());
    expect(Object.keys(finto.file).sort()).toEqual(Object.keys(prima).sort());
    for (const { id } of [primo, doppio]) {
      expect(finto.file[`copertine/${id}.jpg`]).toEqual(prima[`copertine/${id}.jpg`]);
    }
    expect(await doveSono(computer)).toEqual({ [delDoppio.id]: doppio.id });
    expect(await computer.conteggi()).toMatchObject({ daInviare: 0, conflitti: 0 });
  });

  for (const chiPrima of ['chi unisce', 'chi legge']) {
    it(`una lettura aggiunta altrove al libro che sparisce non si perde (prima ${chiPrima})`, async () => {
      await unisci(telefono);
      await computer.archivio.salva('letture', delDoppio);
      const giro = chiPrima === 'chi unisce' ? [telefono, computer] : [computer, telefono];
      await tutti(...giro, ...giro);
      // Passa al libro rimasto, e il doppione non ricompare.
      expect(presenti()).toEqual([primo.id]);
      for (const d of giro) {
        expect(await doveSono(d)).toEqual({ [delDoppio.id]: primo.id });
        expect(await d.conteggi()).toMatchObject({ daInviare: 0, conflitti: 0 });
      }
    });
  }

  it('se altrove si è corretto il libro che sparisce, si decide', async () => {
    await unisci(telefono);
    await computer.archivio.salva('libri', modificaLibro(doppio, { pagine: 320 }, 'anna'));
    await tutti(telefono, computer);
    expect(await computer.locale.conflitti()).toMatchObject([{ tipo: 'libri', id: doppio.id }]);
  });

  it('due unioni opposte: nessuno dei due libri sparisce senza un conflitto', async () => {
    const resta = { copertina: 'tieni' } as const;
    await telefono.archivio.unisci({ tieni: primo, togli: doppio }, resta);
    await computer.archivio.unisci({ tieni: doppio, togli: primo }, resta);
    await tutti(telefono, computer, telefono);
    const aperti = async () =>
      (await computer.locale.conflitti()).filter((c) => c.tipo === 'libri');
    expect((await aperti()).map(({ id }) => id).sort()).toEqual([primo.id, doppio.id].sort());
    // Finché non si decide, su GitHub c'è il libro rimasto dalla prima unione.
    expect(presenti()).toEqual([primo.id]);
    expect(await telefono.titolo(primo.id)).toBe('Il faro di carta');

    // Si tiene il primo e si lascia andare l'altro: ne resta uno, uguale ovunque.
    for (const conflitto of await aperti()) {
      await computer.locale.risolvi(conflitto, 'remoto');
    }
    await tutti(computer, telefono);
    for (const d of [telefono, computer]) {
      expect((await d.archivio.elenca('libri')).dati.map(({ id }) => id)).toEqual([primo.id]);
      expect(await d.conteggi()).toMatchObject({ daInviare: 0, conflitti: 0 });
    }
  });

  it('due unioni opposte che spostano la copertina: i libri tornano da soli tutti e due', async () => {
    await unisci(telefono, primo, doppio);
    await unisci(computer, doppio, primo);
    await tutti(telefono, computer, telefono);
    expect(presenti()).toEqual([primo.id, doppio.id].sort());
    expect((await computer.locale.conflitti()).filter((c) => c.tipo === 'libri')).toEqual([]);
  });

  it('due unioni opposte con delle letture: tornano tutti e due, e le letture ci sono', async () => {
    for (const una of [delPrimo, delDoppio]) await telefono.archivio.salva('letture', una);
    await tutti(telefono, computer);
    await unisci(telefono, primo, doppio);
    await unisci(computer, doppio, primo);
    await tutti(telefono, computer, telefono, computer);
    expect(presenti()).toEqual([primo.id, doppio.id].sort());
    for (const d of [telefono, computer]) {
      expect(Object.keys(await doveSono(d)).sort()).toEqual([delPrimo.id, delDoppio.id].sort());
    }
  });

  it('due unioni uguali fatte insieme concordano da sole', async () => {
    await telefono.archivio.salva('letture', delDoppio);
    await tutti(telefono, computer);
    await unisci(telefono);
    await unisci(computer);
    await tutti(telefono, computer, telefono);
    expect(presenti()).toEqual([primo.id]);
    for (const d of [telefono, computer]) {
      expect(await doveSono(d)).toEqual({ [delDoppio.id]: primo.id });
      expect(await d.conteggi()).toMatchObject({ daInviare: 0, conflitti: 0 });
    }
  });

  it('le copie degli amici non cambiano di un byte, e si riconoscono ancora', async () => {
    const { libro: copia } = await amica.archivio.copiaLibro(doppio.id, { stato: 'letto' });
    // Con altri dati resta solo l'origine a dire che è lo stesso libro.
    const corretta = modificaLibro(copia, { titolo: 'Tutt’altro', autori: [] }, 'bea');
    await amica.archivio.salva('libri', corretta);
    await tutti(amica, telefono);
    const diBea = () =>
      Object.entries(finto.file).filter(([percorso]) => percorso.includes(copia.id));
    const prima = diBea();
    expect(prima).toHaveLength(2);
    await unisci(telefono);
    await tutti(telefono, amica, telefono);
    expect(diBea()).toEqual(prima);
    const { libri } = await telefono.visibili.tutto();
    const [mio, suo] = [primo.id, copia.id].map((id) => libri.find((l) => l.id === id));
    expect(mio && suo && confronta(mio, suo).classe).toBe('stessa-edizione');
    expect(await telefono.conteggi()).toMatchObject({ soloQui: 0, conflitti: 0 });
  });

  it('«Non sono doppioni» arriva sull’altro dispositivo e non litiga con altre modifiche', async () => {
    const segnato = modificaLibro(primo, { distintoDa: [doppio.id] }, 'anna');
    await telefono.archivio.salva('libri', segnato);
    await computer.archivio.salva('libri', modificaLibro(primo, { pagine: 320 }, 'anna'));
    await tutti(telefono, computer, telefono);
    for (const d of [telefono, computer]) {
      expect(await d.archivio.leggi('libri', primo.id)).toMatchObject({
        distintoDa: [doppio.id],
        pagine: 320,
      });
    }
  });
});
