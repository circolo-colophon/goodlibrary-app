import { beforeEach, describe, expect, it } from 'vitest';
import { creaCitazione, creaLibro } from '../dominio/crea';
import { leggi, scriviJson } from '../dominio/formato';
import { CITAZIONE_MASSIMA } from '../dominio/schemi';
import { z } from '../dominio/zod';
import { Archivio, TEMPI_CITAZIONI } from './archivio';
import { DepositoMemoria } from './depositoMemoria';
import { ACCESSO } from './identita';
import { Visibili } from './visibili';

const [faro, neve] = ['Il faro di carta', 'Quello che resta'].map((titolo) =>
  creaLibro({ titolo }, 'anna'),
) as [ReturnType<typeof creaLibro>, ReturnType<typeof creaLibro>];
const cita = (testo: string, libro = faro, pagina: number | null = null) =>
  creaCitazione({ libroId: libro.id, utente: 'anna', testo, pagina });

let archivio: Archivio;
let visibili: Visibili;
const testi = async () => (await visibili.tutto()).citazioni.map(({ testo }) => testo).sort();
beforeEach(async () => {
  const deposito = new DepositoMemoria();
  archivio = new Archivio(deposito);
  visibili = new Visibili(deposito);
  await archivio.scriviMeta(ACCESSO, { login: 'anna' });
  for (const libro of [faro, neve]) await archivio.salva('libri', libro);
});

describe('il testo di una citazione', () => {
  it('tiene gli a capo e toglie solo gli spazi intorno', () => {
    expect(cita('  Uno.\r\nDue.\n').testo).toBe('Uno.\nDue.');
  });

  it('ha un limite, e non può essere vuoto', () => {
    expect(cita('a'.repeat(CITAZIONE_MASSIMA)).testo).toHaveLength(CITAZIONE_MASSIMA);
    expect(() => cita('a'.repeat(CITAZIONE_MASSIMA + 1))).toThrow();
    expect(() => cita(' \n ')).toThrow();
  });

  it('la pagina è un numero intero, o manca', () => {
    for (const pagina of [0, -3, 1.5]) expect(() => cita('Sì.', faro, pagina)).toThrow();
    expect(cita('Sì.', faro, 48).pagina).toBe(48);
  });

  it('conserva i campi di una versione futura', () => {
    const futura = { ...cita('Sì.'), nota: 'da rileggere' };
    expect(JSON.parse(scriviJson('citazioni', leggi('citazioni', futura)))).toEqual(futura);
  });
});

describe('salvare', () => {
  it('insieme spariscono la bozza e la foto, e resta solo il tempo della lettura', async () => {
    await archivio.aggiornaBozze({ foto: new Uint8Array([1]), bozza: 'x', altra: 'y' });
    await archivio.confermaCitazione(cita('La luce tornava.'), { ms: 9000 }, ['foto', 'bozza']);
    expect((await archivio.elencaBozze()).map(({ id }) => id)).toEqual(['altra']);
    expect(await archivio.leggiMeta(TEMPI_CITAZIONI, z.unknown())).toEqual([{ ms: 9000 }]);
  });

  it('se non riesce la bozza resta', async () => {
    await archivio.aggiornaBozze({ bozza: 'x' });
    await archivio.cancellaLibro(faro.id);
    await expect(archivio.confermaCitazione(cita('Sì.'), null, ['bozza'])).rejects.toThrow(
      'cancellato',
    );
    expect(await archivio.elencaBozze()).toHaveLength(1);
  });

  it('correggere una citazione eliminata nel frattempo non la fa tornare', async () => {
    const una = cita('Sì.');
    await archivio.salva('citazioni', una);
    await archivio.cancellaCitazione(una.id);
    const prova = archivio.correggiCitazione(una.id, { testo: 'No.', pagina: null });
    await expect(prova).rejects.toThrow('eliminata');
    expect(await testi()).toEqual([]);
  });
});

it('eliminarne una lascia le altre identiche', async () => {
  const [una, altra] = [cita('Una.'), cita('Altra.', faro, 7)];
  for (const c of [una, altra]) await archivio.salva('citazioni', c);
  const tolta = await archivio.cancellaCitazione(una.id);
  expect(tolta).toEqual(una);
  expect((await visibili.tutto()).citazioni).toEqual([altra]);
  await archivio.salva('citazioni', tolta);
  expect(await testi()).toEqual(['Altra.', 'Una.']);
});

it('unendo due doppioni si sommano, e annullando tornano dov’erano', async () => {
  const [una, altra] = [cita('Del faro.'), cita('Della neve.', neve)];
  for (const c of [una, altra]) await archivio.salva('citazioni', c);
  const unione = await archivio.unisci({ tieni: faro, togli: neve }, { titolo: 'tieni' });
  const libri = async () =>
    Object.fromEntries((await visibili.tutto()).citazioni.map((c) => [c.testo, c.libroId]));
  expect(await libri()).toEqual({ 'Del faro.': faro.id, 'Della neve.': faro.id });
  await archivio.annullaUnione(unione);
  expect(await libri()).toEqual({ 'Del faro.': faro.id, 'Della neve.': neve.id });
});
