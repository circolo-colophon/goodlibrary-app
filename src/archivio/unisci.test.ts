import { beforeEach, describe, expect, it } from 'vitest';
import { copiaLibro, creaLettura, creaLibro, creaUtente, modificaLibro } from '../dominio/crea';
import type { Libro } from '../dominio/schemi';
import { Archivio, ErroreNonTuo } from './archivio';
import { DepositoMemoria } from './depositoMemoria';
import { ACCESSO } from './identita';

const jpeg = (n: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, n, 0xff, 0xd9])]);
const primo = creaLibro(
  { titolo: 'Il faro di carta', autori: ['Anna Verdi'], copertina: true },
  'anna',
  new Date('2026-01-01T00:00:00Z'),
);
const doppio = creaLibro(
  { titolo: 'Il faro di carta', autori: ['A. Verdi'], editore: 'Molo', copertina: true },
  'anna',
  new Date('2026-02-01T00:00:00Z'),
);
const SCELTE = { autori: 'tieni', copertina: 'togli' } as const;
const letta = creaLettura({
  libroId: doppio.id,
  utente: 'anna',
  stato: 'letto',
  voto: 4,
  recensione: 'Bello.',
  etichette: ['mare'],
});

let deposito: DepositoMemoria;
let archivio: Archivio;
beforeEach(async () => {
  deposito = new DepositoMemoria();
  archivio = new Archivio(deposito);
  await archivio.scriviMeta(ACCESSO, { login: 'anna' });
  await archivio.salva('utenti', creaUtente('anna', 'Anna', [doppio.id]));
  for (const libro of [primo, doppio]) await archivio.salva('libri', libro);
  await archivio.salvaCopertina(primo.id, jpeg(1));
  await archivio.salvaCopertina(doppio.id, jpeg(2));
  await archivio.salva('letture', letta);
});
const byteDi = async (id: string) => {
  const copertina = await archivio.leggiCopertina(id);
  return copertina && new Uint8Array(await copertina.arrayBuffer())[6];
};
const stato = async () => ({
  libri: (await archivio.elenca('libri')).dati.map(({ modificatoIl: _, ...libro }) => libro),
  letture: (await archivio.elenca('letture')).dati.map(({ modificatoIl: _, ...l }) => l),
  copie: (await archivio.leggi('utenti', 'anna'))?.copie,
  copertine: [await byteDi(primo.id), await byteDi(doppio.id)],
});

describe('unire due doppioni', () => {
  it('resta un libro solo, con letture, copertina scelta e copia di carta', async () => {
    await archivio.unisci({ tieni: primo, togli: doppio }, SCELTE);
    const { libri, letture, copie, copertine } = await stato();
    expect(libri).toMatchObject([{ id: primo.id, editore: 'Molo', uniti: [doppio.id] }]);
    const { modificatoIl: _, ...intatta } = letta;
    expect(letture).toEqual([{ ...intatta, libroId: primo.id }]);
    expect(copie).toEqual([primo.id]);
    expect(copertine).toEqual([2, null]);
  });

  it('si annulla del tutto', async () => {
    const prima = await stato();
    const unione = await archivio.unisci({ tieni: primo, togli: doppio }, SCELTE);
    await archivio.annullaUnione(unione);
    expect(await stato()).toEqual(prima);
  });

  it('annullando resta ciò che si è fatto dopo', async () => {
    const unione = await archivio.unisci({ tieni: primo, togli: doppio }, SCELTE);
    await archivio.salvaCopertina(primo.id, jpeg(3));
    const nuova = creaLettura({ libroId: primo.id, utente: 'anna', stato: 'da-leggere' });
    await archivio.salva('letture', nuova);
    await archivio.annullaUnione(unione);
    const { letture, copertine } = await stato();
    expect(copertine).toEqual([3, 2]);
    expect(Object.fromEntries(letture.map((l) => [l.id, l.libroId]))).toEqual({
      [letta.id]: doppio.id,
      [nuova.id]: primo.id,
    });
  });

  it('se intanto un libro è cambiato, manca o è di un altro non fa nulla', async () => {
    const prima = await stato();
    const vecchio = { ...doppio, editore: 'Altro' };
    await expect(archivio.unisci({ tieni: primo, togli: vecchio }, SCELTE)).rejects.toThrow(
      'è cambiato',
    );
    const assente = creaLibro({ titolo: 'Non c’è' }, 'anna');
    await expect(archivio.unisci({ tieni: primo, togli: assente }, SCELTE)).rejects.toThrow(
      'cancellato',
    );
    const diBea = creaLibro({ titolo: 'Il faro di carta' }, 'bea');
    await deposito.transazione('scrittura', (t) =>
      t.libri.scrivi({
        id: diBea.id,
        dati: diBea,
        base: null,
        modificato: false,
        cancellato: false,
      }),
    );
    for (const coppia of [
      { tieni: primo, togli: diBea },
      { tieni: diBea, togli: primo },
    ]) {
      await expect(archivio.unisci(coppia, SCELTE)).rejects.toThrow(ErroreNonTuo);
    }
    await deposito.transazione('scrittura', (t) => t.libri.elimina(diBea.id));
    expect(await stato()).toEqual(prima);
  });

  it('senza le immagini sul dispositivo non perde quella di prima', async () => {
    await deposito.transazione('scrittura', async (t) => {
      const voce = await t.copertine.leggi(primo.id);
      if (voce) await t.copertine.scrivi({ ...voce, dati: null, base: { sha: 'a' } });
    });
    await expect(archivio.unisci({ tieni: primo, togli: doppio }, SCELTE)).rejects.toThrow('rete');
    await archivio.unisci({ tieni: primo, togli: doppio }, { ...SCELTE, copertina: 'tieni' });
    expect((await archivio.elenca('libri')).dati).toHaveLength(1);
  });
});

it('«Anch’io» si può usare per un’altra edizione, non per la stessa', async () => {
  const di = async (campi: Partial<Libro>) => {
    const suo = { ...copiaLibro(primo, false, 'bea'), copiaDi: null, ...campi };
    const pari = { base: null, modificato: false, cancellato: false };
    await deposito.transazione('scrittura', async (t) => {
      await t.libri.scrivi({ id: suo.id, dati: suo, ...pari });
      for (const chi of ['anna', 'bea']) {
        const dati = creaUtente(chi, chi, [], { diPrima: true, verso: {} });
        await t.utenti.scrivi({ id: chi, dati, ...pari });
      }
    });
    return suo;
  };
  await archivio.salva('libri', modificaLibro(primo, { editore: 'Molo' }, 'anna'));
  const uguale = await di({ editore: 'Molo' });
  await expect(archivio.copiaLibro(uguale.id, { stato: 'letto' })).rejects.toThrow(
    'già tra i tuoi',
  );
  const altra = await di({ editore: 'Carta Bianca' });
  await expect(archivio.copiaLibro(altra.id, { stato: 'letto' })).resolves.toMatchObject({
    libro: { editore: 'Carta Bianca', creatoDa: 'anna' },
  });
});
