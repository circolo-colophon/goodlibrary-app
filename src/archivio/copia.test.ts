import { strToU8, unzipSync, type Zippable, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  creaCitazione,
  creaLettura,
  creaLibro,
  creaUtente,
  modificaLettura,
  modificaLibro,
} from '../dominio/crea';
import { scriviJson } from '../dominio/formato';
import { PESO_MASSIMO_COPERTINA } from '../dominio/jpeg';
import { TIPI } from '../dominio/schemi';
import { Archivio } from './archivio';
import { esporta, importa } from './copia';
import { DepositoMemoria } from './depositoMemoria';
import { ACCESSO } from './identita';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9]);
const SCHEMA = strToU8('{"versione":1}');

const libro = creaLibro({ titolo: 'Il faro di carta', generi: ['Romanzo'] }, 'anna');
const cancellato = creaLibro({ titolo: 'Da togliere' }, 'anna');
const lettura = creaLettura({
  libroId: libro.id,
  utente: 'anna',
  stato: 'letto',
  recensione: 'Sì, «bello» 🙂',
  etichette: ['mare'],
});
const citazione = creaCitazione({
  libroId: libro.id,
  utente: 'anna',
  testo: 'La luce tornava\nogni sera – «puntuale».',
  pagina: 48,
});

const vuoto = (login = 'anna') => {
  const nuovo = new Archivio(new DepositoMemoria());
  // Le transazioni vanno in fila: chi lo usa dopo trova già scritto chi è.
  void nuovo.scriviMeta(ACCESSO, { login });
  return nuovo;
};
const zip = (file: Zippable) => new Blob([zipSync(file) as Uint8Array<ArrayBuffer>]);
const apri = async (blob: Blob) => unzipSync(new Uint8Array(await blob.arrayBuffer()));

async function contenuto(archivio: Archivio) {
  const oggetti = await Promise.all(TIPI.map((tipo) => archivio.elenca(tipo)));
  const copertine = await archivio.vociCopertine();
  return { oggetti, copertine: copertine.map(({ id, dati }) => ({ id, dati: [...(dati ?? [])] })) };
}

let archivio: Archivio;
beforeEach(async () => {
  archivio = vuoto();
  await archivio.salva('libri', libro);
  await archivio.salva('letture', lettura);
  await archivio.salva('citazioni', citazione);
  await archivio.salva('utenti', creaUtente('anna', 'Anna', [libro.id]));
  await archivio.salvaCopertina(libro.id, new Blob([JPEG]));
});

describe('esportazione', () => {
  it('ha la struttura della repository e nient’altro', async () => {
    await archivio.salva('libri', cancellato);
    await archivio.cancellaLibro(cancellato.id);
    await archivio.aggiornaBozze({ b: 'privata' });
    await archivio.scriviMeta('token', 'segreto');
    const { zip, esclusi } = await esporta(archivio);
    const file = await apri(zip);
    expect(Object.keys(file).sort()).toEqual([
      `citazioni/anna/${citazione.id}.json`,
      `copertine/${libro.id}.jpg`,
      `letture/anna/${lettura.id}.json`,
      `libri/${libro.id}.json`,
      'schema.json',
      'utenti/anna.json',
    ]);
    expect(file[`libri/${libro.id}.json`]).toEqual(strToU8(scriviJson('libri', libro)));
    expect(esclusi).toEqual([]);
  });

  it('comprende solo i miei libri', async () => {
    // Come dopo aver prestato il dispositivo: qui ci sono dati di Anna, ma lo usa Bruno.
    await archivio.scriviMeta(ACCESSO, { login: 'bruno' });
    const suo = creaLibro({ titolo: 'Di Bruno' }, 'bruno');
    await archivio.salva('libri', suo);
    expect(Object.keys(await apri((await esporta(archivio)).zip)).sort()).toEqual([
      `libri/${suo.id}.json`,
      'schema.json',
    ]);
  });

  it('importata in un archivio vuoto ridà lo stesso contenuto', async () => {
    const nuovo = vuoto();
    const prima = await esporta(archivio);
    const esito = await importa(nuovo, prima.zip);
    expect(esito).toEqual({
      aggiunti: 5,
      libri: 1,
      letture: 1,
      citazioni: 1,
      uguali: 0,
      diversi: [],
      scartati: [],
    });
    expect(await contenuto(nuovo)).toEqual(await contenuto(archivio));
    expect(await apri((await esporta(nuovo)).zip)).toEqual(await apri(prima.zip));
  });
});

describe('importazione', () => {
  it('chi importa la copia di un altro non si prende i suoi libri', async () => {
    const { zip } = await esporta(archivio);
    const altro = vuoto('bruno');
    const esito = await importa(altro, zip);
    expect(esito).toMatchObject({ aggiunti: 0, uguali: 0, diversi: [] });
    expect(esito.scartati.map(({ percorso }) => percorso).sort()).toEqual([
      `citazioni/anna/${citazione.id}.json`,
      `copertine/${libro.id}.jpg`,
      `letture/anna/${lettura.id}.json`,
      `libri/${libro.id}.json`,
      'utenti/anna.json',
    ]);
    expect(await contenuto(altro)).toEqual(await contenuto(vuoto('bruno')));
  });

  it('non sovrascrive ciò che è già presente', async () => {
    const { zip } = await esporta(archivio);
    const corretto = modificaLibro(libro, { titolo: 'Corretto dopo la copia' }, 'anna');
    await archivio.salva('libri', corretto);
    expect(await importa(archivio, zip)).toEqual({
      aggiunti: 0,
      libri: 0,
      letture: 0,
      citazioni: 0,
      uguali: 4,
      diversi: [{ tipo: 'libri', mio: corretto, copia: libro, copertina: null, campi: ['titolo'] }],
      scartati: [],
    });
    expect(await archivio.leggi('libri', libro.id)).toEqual(corretto);
  });

  it('una citazione corretta dopo la copia torna com’era solo se lo si sceglie', async () => {
    const { zip } = await esporta(archivio);
    await archivio.correggiCitazione(citazione.id, { testo: 'Corretta.', pagina: 49 });
    const { diversi } = await importa(archivio, zip);
    expect(diversi).toMatchObject([
      { tipo: 'citazioni', titolo: libro.titolo, campi: ['testo', 'pagina'] },
    ]);
    expect(await archivio.leggi('citazioni', citazione.id)).toMatchObject({ testo: 'Corretta.' });
    await archivio.prendiDallaCopia(diversi);
    expect(await archivio.leggi('citazioni', citazione.id)).toMatchObject({
      testo: citazione.testo,
      pagina: 48,
    });
  });

  it('una citazione di un libro che non c’è più non entra da sola', async () => {
    const sola = zip({
      'schema.json': SCHEMA,
      [`citazioni/anna/${citazione.id}.json`]: strToU8(scriviJson('citazioni', citazione)),
    });
    const esito = await importa(vuoto(), sola);
    expect(esito).toMatchObject({ aggiunti: 0, citazioni: 0 });
    expect(esito.scartati).toHaveLength(1);
  });

  it('ciò che è diverso si sostituisce solo se lo si sceglie', async () => {
    const { zip } = await esporta(archivio);
    const altra = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 9, 0xff, 0xd9]);
    const cambiato = modificaLibro(libro, { titolo: 'Altro', uniti: [cancellato.id] }, 'anna');
    await archivio.salva('libri', cambiato);
    await archivio.salvaCopertina(libro.id, new Blob([altra]));
    await archivio.salva('letture', modificaLettura(lettura, { voto: 2, recensione: 'Mah.' }));
    const { diversi } = await importa(archivio, zip);
    expect(diversi.map(({ tipo, campi }) => [tipo, campi.sort()])).toEqual([
      ['libri', ['copertina', 'titolo']],
      ['letture', ['recensione', 'voto']],
    ]);
    expect((await archivio.leggi('libri', libro.id))?.titolo).toBe('Altro');

    const ora = new Date('2027-01-01T10:00:00Z');
    await archivio.prendiDallaCopia(diversi, ora);
    expect(await archivio.leggi('libri', libro.id)).toMatchObject({
      titolo: libro.titolo,
      copertina: true,
      uniti: [cancellato.id],
      modificatoIl: '2027-01-01T10:00:00Z',
    });
    const immagine = await archivio.leggiCopertina(libro.id);
    expect(new Uint8Array((await immagine?.arrayBuffer()) ?? new ArrayBuffer())).toEqual(JPEG);
    const letta = await archivio.leggi('letture', lettura.id);
    expect(letta).toMatchObject({ voto: null, recensione: lettura.recensione });
    // Le due versioni che si avevano davanti non sono più quelle.
    await expect(archivio.prendiDallaCopia(diversi)).rejects.toThrow('ripeti il ripristino');
  });

  it('non chiede nulla se cambiano solo date, profilo o campi interni', async () => {
    const { zip } = await esporta(archivio);
    const ora = new Date('2027-01-01T10:00:00Z');
    await archivio.salva(
      'libri',
      modificaLibro(libro, { distintoDa: [cancellato.id] }, 'anna', ora),
    );
    await archivio.salva('letture', modificaLettura(lettura, {}, ora));
    await archivio.salva('utenti', creaUtente('anna', 'Annina'));
    expect(await importa(archivio, zip)).toMatchObject({ aggiunti: 0, uguali: 5, diversi: [] });
    expect((await archivio.leggi('utenti', 'anna'))?.nome).toBe('Annina');
  });

  it('riprende la propria pagina solo se adesso manca, e mai le amicizie', async () => {
    await archivio.scegliCinque([libro.id]);
    await archivio.cambiaExLibris({ disegno: 'alba', mostra: true });
    const { zip } = await esporta(archivio);

    // Su un profilo nuovo, con un altro nome e le sue amicizie.
    const altrove = vuoto();
    const nuovo = { ...creaUtente('anna', 'Annina'), amicizie: { diPrima: false, verso: {} } };
    await altrove.salva('utenti', nuovo);
    await importa(altrove, zip);
    expect(await altrove.leggi('utenti', 'anna')).toEqual({
      ...nuovo,
      cinque: [libro.id],
      exlibris: { disegno: 'alba', mostra: true },
    });

    // Ciò che c'è già non cambia.
    await archivio.scegliCinque([]);
    await archivio.cambiaExLibris({ disegno: 'timbro' });
    await importa(archivio, zip);
    expect(await archivio.leggi('utenti', 'anna')).toMatchObject({
      cinque: [libro.id],
      exlibris: { disegno: 'timbro', mostra: true },
    });
    await archivio.cancellaLibreria();
    await importa(archivio, zip);
    expect((await archivio.leggi('utenti', 'anna'))?.cinque).toEqual([libro.id]);
    expect((await archivio.leggi('libri', libro.id))?.titolo).toBe('Il faro di carta');
  });

  it('ripristina tutta la libreria dopo averla cancellata', async () => {
    const { zip } = await esporta(archivio);
    const prima = await contenuto(archivio);
    await archivio.cancellaLibreria();
    expect(await importa(archivio, zip)).toMatchObject({ libri: 1, letture: 1, diversi: [] });
    const dopo = await contenuto(archivio);
    expect(dopo.oggetti.slice(0, 2)).toEqual(prima.oggetti.slice(0, 2));
    expect(dopo.copertine).toEqual(prima.copertine);
  });

  it('ripristina ciò che era stato cancellato', async () => {
    const { zip } = await esporta(archivio);
    await archivio.cancellaLettura(lettura.id);
    expect(await importa(archivio, zip)).toMatchObject({ aggiunti: 1, uguali: 4 });
    expect(await archivio.leggi('letture', lettura.id)).toEqual(lettura);
  });

  it('accetta lo .zip scaricato da GitHub, dentro una cartella', async () => {
    const nuovo = vuoto();
    const esito = await importa(
      nuovo,
      zip({
        'goodlibrary-prova/README.md': strToU8('ciao'),
        'goodlibrary-prova/schema.json': SCHEMA,
        [`goodlibrary-prova/libri/${libro.id}.json`]: strToU8(scriviJson('libri', libro)),
      }),
    );
    expect(esito).toMatchObject({ aggiunti: 1, uguali: 0, diversi: [], scartati: [] });
  });

  it('un file non valido non blocca gli altri', async () => {
    const buono = strToU8(scriviJson('libri', libro));
    const { scartati, aggiunti } = await importa(
      vuoto(),
      zip({
        'schema.json': SCHEMA,
        [`libri/${libro.id}.json`]: buono,
        'libri/altro-nome-000000.json': buono,
        'libri/../../fuori-000000.json': buono,
        [`libri/${cancellato.id}.json`]: strToU8(JSON.stringify({ ...cancellato, schema: 2 })),
        [`copertine/${libro.id}.jpg`]: strToU8('non è una foto'),
        'utenti/anna.json': new Uint8Array([0xff, 0xfe]),
      }),
    );
    expect(aggiunti).toBe(1);
    expect(scartati.map(({ percorso }) => percorso).sort()).toEqual(
      [
        `copertine/${libro.id}.jpg`,
        'libri/../../fuori-000000.json',
        'libri/altro-nome-000000.json',
        `libri/${cancellato.id}.json`,
        'utenti/anna.json',
      ].sort(),
    );
  });

  it('rifiuta file estranei e copie di versioni più recenti', async () => {
    const nuovo = vuoto();
    await expect(importa(nuovo, new Blob(['ciao']))).rejects.toThrow('non è una copia');
    await expect(importa(nuovo, zip({ 'a.txt': SCHEMA }))).rejects.toThrow('non è una copia');
    const rotto = zip({ 'schema.json': strToU8('{}') });
    await expect(importa(nuovo, rotto)).rejects.toThrow('danneggiato');
    const futuro = zip({ 'schema.json': strToU8('{"versione":2}') });
    await expect(importa(nuovo, futuro)).rejects.toThrow('prima aggiorna l’app');
  });
});

describe('uno .zip costruito apposta', () => {
  const nomi = (quanti: number) =>
    Array.from({ length: quanti }, (_, i) => `libri/finto-${String(i).padStart(6, 'a')}.json`);

  it('non riempie la memoria: si rifiuta prima di aprirlo', async () => {
    const vuoti = new Uint8Array(4_900_000);
    const file = Object.fromEntries(nomi(12).map((nome) => [nome, vuoti]));
    const bomba = zip({ 'schema.json': SCHEMA, ...file });
    expect(bomba.size).toBeLessThan(100_000);
    await expect(importa(vuoto(), bomba)).rejects.toThrow('riempirebbe la memoria');
  });

  it('una copia vera grande passa: le copertine pesano aperte quanto chiuse', async () => {
    const immagine = new Uint8Array(1_900_000).fill(7);
    immagine.set(JPEG.subarray(0, 6));
    immagine.set([0xff, 0xd9], immagine.length - 2);
    const copertine = Object.fromEntries(
      Array.from({ length: 40 }, (_, i) => [
        `copertine/libro-${String(i).padStart(6, 'a')}.jpg`,
        [immagine, { level: 0 as const }] as [Uint8Array, { level: 0 }],
      ]),
    );
    const esito = await importa(vuoto(), zip({ 'schema.json': SCHEMA, ...copertine }));
    // Senza i loro libri non servono, ma lo .zip si è aperto e nessuna è troppo pesante.
    expect(esito.scartati.filter(({ motivo }) => motivo.includes('pesante'))).toEqual([]);
  });

  it('salta le copertine troppo pesanti e prende il resto', async () => {
    const archivio = vuoto();
    const pesante = new Uint8Array(PESO_MASSIMO_COPERTINA + 1);
    const { scartati } = await importa(
      archivio,
      zip({
        'schema.json': SCHEMA,
        [`libri/${libro.id}.json`]: strToU8(scriviJson('libri', libro)),
        [`copertine/${libro.id}.jpg`]: pesante,
      }),
    );
    expect(scartati).toMatchObject([{ motivo: 'Copertina troppo pesante.' }]);
    expect(await archivio.leggi('libri', libro.id)).toEqual(libro);
  });
});
