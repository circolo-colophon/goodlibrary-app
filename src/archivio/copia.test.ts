import { strToU8, unzipSync, type Zippable, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { creaLettura, creaLibro, creaUtente, modificaLibro } from '../dominio/crea';
import { scriviJson } from '../dominio/formato';
import { TIPI } from '../dominio/schemi';
import { Archivio } from './archivio';
import { esporta, importa } from './copia';
import { DepositoMemoria } from './depositoMemoria';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9]);
const SCHEMA = strToU8('{"versione":1}');

const libro = creaLibro({ titolo: 'Il faro di carta', generi: ['Romanzo'] }, 'anna');
const cancellato = creaLibro({ titolo: 'Da togliere' }, 'anna');
const lettura = creaLettura({
  libroId: libro.id,
  utente: 'bruno',
  stato: 'letto',
  recensione: 'Sì, «bello» 🙂',
  etichette: ['mare'],
});

const vuoto = () => new Archivio(new DepositoMemoria());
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
  await archivio.salva('utenti', creaUtente('anna', 'Anna', [libro.id]));
  await archivio.salvaCopertina(libro.id, new Blob([JPEG]));
});

describe('esportazione', () => {
  it('ha la struttura della repository e nient’altro', async () => {
    await archivio.salva('libri', cancellato);
    await archivio.cancellaLibro(cancellato.id, 'anna');
    await archivio.aggiornaBozze({ b: 'privata' });
    await archivio.scriviMeta('token', 'segreto');
    const { zip, esclusi } = await esporta(archivio);
    const file = await apri(zip);
    expect(Object.keys(file).sort()).toEqual([
      `copertine/${libro.id}.jpg`,
      `letture/bruno/${lettura.id}.json`,
      `libri/${libro.id}.json`,
      'schema.json',
      'utenti/anna.json',
    ]);
    expect(file[`libri/${libro.id}.json`]).toEqual(strToU8(scriviJson('libri', libro)));
    expect(esclusi).toEqual([]);
  });

  it('importata in un archivio vuoto ridà lo stesso contenuto', async () => {
    const nuovo = vuoto();
    const prima = await esporta(archivio);
    const esito = await importa(nuovo, prima.zip);
    expect(esito).toEqual({ aggiunti: 4, uguali: 0, diversi: [], scartati: [] });
    expect(await contenuto(nuovo)).toEqual(await contenuto(archivio));
    expect(await apri((await esporta(nuovo)).zip)).toEqual(await apri(prima.zip));
  });
});

describe('importazione', () => {
  it('non sovrascrive ciò che è già presente', async () => {
    const { zip } = await esporta(archivio);
    const corretto = modificaLibro(libro, { titolo: 'Corretto dopo la copia' }, 'anna');
    await archivio.salva('libri', corretto);
    expect(await importa(archivio, zip)).toEqual({
      aggiunti: 0,
      uguali: 3,
      diversi: [`libri/${libro.id}.json`],
      scartati: [],
    });
    expect(await archivio.leggi('libri', libro.id)).toEqual(corretto);
  });

  it('ripristina ciò che era stato cancellato', async () => {
    const { zip } = await esporta(archivio);
    await archivio.cancellaLettura(lettura.id);
    expect(await importa(archivio, zip)).toMatchObject({ aggiunti: 1, uguali: 3 });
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
    expect(esito).toEqual({ aggiunti: 1, uguali: 0, diversi: [], scartati: [] });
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
