import { beforeEach, describe, expect, it } from 'vitest';
import {
  creaLettura,
  creaLibro,
  creaUtente,
  modificaLettura,
  modificaLibro,
} from '../dominio/crea';
import type { Libro } from '../dominio/schemi';
import { Archivio } from './archivio';
import { DepositoMemoria } from './depositoMemoria';
import { ACCESSO } from './identita';
import { Visibili } from './visibili';

// Aggiungere un libro che ha già un amico, e completare quelli salvati in fretta.

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 7, 0xff, 0xd9]);
const foto = () => new Blob([JPEG], { type: 'image/jpeg' });
const BOZZE = ['nuovo', 'nuovo/copertina'];

let deposito: DepositoMemoria;
let archivio: Archivio;
let visibili: Visibili;
let suo: Libro;

/** Le amicizie di Anna: con Bea sì, finché un test non la chiude. */
const amici = (si: boolean) =>
  archivio.salva('utenti', {
    ...creaUtente('anna'),
    amicizie: { diPrima: false, verso: si ? { bea: { detto: 'si', volta: 1, chiuse: 0 } } : {} },
  });

beforeEach(async () => {
  deposito = new DepositoMemoria();
  archivio = new Archivio(deposito);
  visibili = new Visibili(deposito);
  suo = {
    ...creaLibro(
      { titolo: 'Mare interno', autori: ['Ada Moro'], ristampa: 7, annoStampa: 2020 },
      'bea',
    ),
    copertina: true,
    copertinaDa: 'bea',
    daCompletare: true,
  };
  const bea = {
    ...creaUtente('bea'),
    amicizie: {
      diPrima: false,
      verso: { anna: { detto: 'si', volta: 1, chiuse: 0 } as const },
    },
  };
  // Come se fossero arrivati dalla sincronizzazione.
  await deposito.transazione('scrittura', async (t) => {
    const voce = { base: null, modificato: false, cancellato: false };
    await t.meta.scrivi({ id: ACCESSO, valore: { login: 'anna' } });
    await t.libri.scrivi({ ...voce, id: suo.id, dati: suo });
    await t.utenti.scrivi({ ...voce, id: 'bea', dati: bea });
    await t.copertine.scrivi({ ...voce, id: suo.id, dati: JPEG });
  });
  await archivio.aggiornaBozze(Object.fromEntries(BOZZE.map((id) => [id, {}])));
  await amici(true);
});

const copia = (copertina: { jpeg: Blob; dritta: boolean } | 'sua' = 'sua') =>
  archivio.confermaCopia(
    suo.id,
    {
      copertina,
      lettura: { stato: 'letto', inizio: null, voto: 4 },
      registro: ({ titolo }) => ({ titolo }),
    },
    BOZZE,
  );

describe('copiare il libro di un amico dalla propria foto', () => {
  it('prende i suoi dati, tranne ciò che è della sua copia di carta', async () => {
    const { libro, lettura } = await copia({ jpeg: foto(), dritta: true });
    expect(libro).toMatchObject({
      titolo: 'Mare interno',
      ristampa: null,
      annoStampa: null,
      creatoDa: 'anna',
      copiaDi: suo.id,
      copertinaDa: 'anna',
      copertinaDritta: true,
      daCompletare: false,
    });
    expect(lettura).toMatchObject({ libroId: libro.id, utente: 'anna', stato: 'letto', voto: 4 });
    expect(await archivio.elencaBozze()).toEqual([]);
    expect(await archivio.leggi('libri', suo.id)).toEqual(suo);
  });

  it('può tenere la copertina dell’amico', async () => {
    const { libro } = await copia();
    expect(libro.copertina).toBe(true);
    expect(await (await archivio.leggiCopertina(libro.id))?.arrayBuffer()).toEqual(JPEG.buffer);
  });

  it('due volte no', async () => {
    await copia();
    await expect(copia()).rejects.toThrow('già tra i tuoi');
  });

  it('se intanto l’amicizia è finita non copia nulla e tiene la bozza', async () => {
    await amici(false);
    await expect(copia()).rejects.toThrow('cancellato');
    expect((await archivio.elenca('libri')).dati).toEqual([suo]);
    expect(await archivio.elencaBozze()).toHaveLength(2);
    expect(await visibili.immagine(suo.id)).toBeNull();
    expect((await visibili.tutto()).libri).toEqual([]);
  });

  it('nemmeno «Anch’io» copia ristampa e anno di stampa', async () => {
    const { libro } = await archivio.copiaLibro(suo.id, { stato: 'da-leggere' });
    expect(libro).toMatchObject({ ristampa: null, annoStampa: null, daCompletare: false });
  });
});

describe('dalla lista dei desideri ai miei libri', () => {
  const voluto = async (campi: Partial<Libro> = {}) => {
    const mio = creaLibro({ titolo: 'Il faro', ...campi }, 'anna');
    await archivio.salva('libri', mio);
    const lettura = creaLettura({
      libroId: mio.id,
      utente: 'anna',
      stato: 'da-leggere',
      desiderato: true,
    });
    await archivio.salva('letture', lettura);
    return { mio, lettura };
  };

  it('resta lo stesso libro e la stessa lettura; la foto serve se non c’era', async () => {
    const { mio, lettura } = await voluto();
    const esito = await archivio.prendiDesiderato(mio.id, { jpeg: foto(), dritta: true }, BOZZE);
    expect(esito.libro).toMatchObject({
      id: mio.id,
      copertina: true,
      copertinaDa: 'anna',
      copertinaDritta: true,
      daCompletare: true,
    });
    expect(esito.lettura).toMatchObject({ id: lettura.id, stato: 'da-leggere' });
    expect(esito.lettura).not.toHaveProperty('desiderato');
    expect((await archivio.elenca('letture')).dati).toEqual([esito.lettura]);
    expect((await archivio.elenca('libri')).dati).toContainEqual(esito.libro);
    expect(await visibili.immagine(mio.id)).toBeInstanceOf(Blob);
    expect(await archivio.elencaBozze()).toEqual([]);
  });

  it('con editore e copertina già noti il libro non si tocca', async () => {
    const { mio } = await voluto({ editore: 'Del Molo', copertina: true });
    const { libro } = await archivio.prendiDesiderato(
      mio.id,
      { jpeg: foto(), dritta: true },
      BOZZE,
    );
    expect(libro).toEqual(mio);
  });

  it('se intanto non è più un desiderio, o non è mio, si ferma e tiene la bozza', async () => {
    const { mio, lettura } = await voluto();
    await archivio.salva('letture', modificaLettura(lettura, { stato: 'letto' }));
    await expect(archivio.prendiDesiderato(mio.id, null, BOZZE)).rejects.toThrow('non è più');
    await expect(archivio.prendiDesiderato(suo.id, null, BOZZE)).rejects.toThrow('altra persona');
    expect(await archivio.elencaBozze()).toHaveLength(2);
    expect(await archivio.leggi('libri', mio.id)).toEqual(mio);
  });
});

describe('libri da completare', () => {
  it('che lo sia quello di un amico non si vede', async () => {
    expect((await visibili.tutto()).libri[0]?.daCompletare).toBe(false);
    expect((await visibili.libro(suo.id))?.daCompletare).toBe(false);
    expect(await visibili.immagine(suo.id)).toBeInstanceOf(Blob);
  });

  it('completa il mio partendo da com’è adesso, e butta le foto', async () => {
    const mio = creaLibro({ titolo: 'Il faro', daCompletare: true }, 'anna');
    await archivio.salva('libri', mio);
    expect((await visibili.libro(mio.id))?.daCompletare).toBe(true);
    await archivio.completa(
      mio.id,
      (attuale) => modificaLibro(attuale, { editore: 'Del Molo', daCompletare: false }, 'anna'),
      { titolo: 'Il faro' },
      BOZZE,
    );
    expect(await visibili.libro(mio.id)).toMatchObject({
      editore: 'Del Molo',
      daCompletare: false,
    });
    expect(await archivio.elencaBozze()).toEqual([]);
  });

  it('non quello di un altro', async () => {
    const lavoro = archivio.completa(suo.id, (l) => l, {}, BOZZE);
    await expect(lavoro).rejects.toThrow('un’altra persona');
    expect(await archivio.elencaBozze()).toHaveLength(2);
  });
});
