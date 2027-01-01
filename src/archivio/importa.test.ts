import { beforeEach, describe, expect, it } from 'vitest';
import {
  creaCitazione,
  creaLettura,
  creaLibro,
  modificaLettura,
  modificaLibro,
} from '../dominio/crea';
import { leggiGoodreads } from '../dominio/goodreads';
import { esportazione } from '../dominio/goodreadsFinto';
import { daScrivere, dividi } from '../dominio/importa';
import type { Libro } from '../dominio/schemi';
import { Dispositivo, profiliDiPrima } from '../sync/dispositivoDiProva';
import { GitHubFinto } from '../sync/githubFinto';

// Importare molti libri insieme: o tutti o nessuno, con un invio solo, e si può tornare indietro.

const TITOLI = ['Mare', 'Neve', 'Vento', 'Sabbia', 'Pioggia', 'Brina', 'Nebbia'];
const nuovi = (chi = 'anna') =>
  dividi(
    leggiGoodreads(esportazione(TITOLI.map((Title) => ({ Title, Author: 'Ada Moro' })))),
    [],
  ).nuovi.map((voce) => daScrivere(voce, 'letto', chi));

const faro = creaLibro({ titolo: 'Il faro di carta' }, 'anna');
const letta = creaLettura({
  libroId: faro.id,
  utente: 'anna',
  stato: 'letto',
  fine: '2025',
  voto: 3,
});
const visti = new Set([faro.id]);
const date = [{ lettura: letta, fine: '2025-06-10' }];

let finto: GitHubFinto;
let telefono: Dispositivo;
beforeEach(async () => {
  finto = new GitHubFinto();
  finto.scriviAMano(profiliDiPrima('anna', 'bea'));
  telefono = new Dispositivo(finto, 'anna');
  await telefono.archivio.salva('libri', faro);
  await telefono.archivio.salva('letture', letta);
  await telefono.sincronizza();
});
const titoli = async () =>
  (await telefono.archivio.elenca('libri')).dati.map(({ titolo }) => titolo).sort();

describe('importa', () => {
  it('parte un commit solo, e annullando dopo l’invio torna tutto com’era', async () => {
    const [prima, commit] = [{ ...finto.file }, finto.cronologia.length];
    const fatta = await telefono.archivio.importa({ nuovi: nuovi(), date, visti });
    await telefono.sincronizza();
    expect(finto.cronologia.length - commit).toBe(1);
    expect(finto.cronologia[0]).toBe(
      'aggiunge 7 libri, aggiunge 7 letture, aggiorna una lettura di "Il faro di carta"',
    );
    expect(await telefono.archivio.leggi('letture', letta.id)).toMatchObject({
      fine: '2025-06-10',
      voto: 3,
    });
    expect(await telefono.archivio.annullaImportazione(fatta)).toEqual({
      libri: 7,
      date: 1,
      libriRimasti: 0,
      dateRimaste: 0,
    });
    await telefono.sincronizza();
    expect(finto.file).toEqual(prima);
  });

  it('annullando resta ciò che intanto è cambiato', async () => {
    const { archivio } = telefono;
    const fatta = await archivio.importa({ nuovi: nuovi(), date, visti });
    const [corretto, votato, citato, riletto, scelto, tolto] = fatta.nuovi as [
      (typeof fatta.nuovi)[0],
      (typeof fatta.nuovi)[0],
      (typeof fatta.nuovi)[0],
      (typeof fatta.nuovi)[0],
      (typeof fatta.nuovi)[0],
      (typeof fatta.nuovi)[0],
    ];
    await archivio.salva('libri', modificaLibro(corretto.libro, { pagine: 90 }, 'anna'));
    await archivio.salva('letture', modificaLettura(votato.lettura, { voto: 5 }));
    await archivio.salva(
      'citazioni',
      creaCitazione({ libroId: citato.libro.id, utente: 'anna', testo: 'Soffia.', pagina: 3 }),
    );
    await archivio.salva(
      'letture',
      creaLettura({ libroId: riletto.libro.id, utente: 'anna', stato: 'in-lettura' }),
    );
    await archivio.scegliCinque([scelto.libro.id]);
    await archivio.cancellaLibro(tolto.libro.id);
    const [data] = fatta.date;
    if (!data) throw new Error('data');
    await archivio.salva('letture', modificaLettura(data.dopo, { voto: 4 }));
    expect(await archivio.annullaImportazione(fatta)).toEqual({
      libri: 1,
      date: 0,
      libriRimasti: 5,
      dateRimaste: 1,
    });
    expect(await titoli()).toEqual([
      'Il faro di carta',
      'Mare',
      'Neve',
      'Pioggia',
      'Sabbia',
      'Vento',
    ]);
  });

  it('se qualcosa non va non si scrive nulla', async () => {
    const { archivio } = telefono;
    const daPrima = (libri: Libro[]) => new Set(libri.map(({ id }) => id));
    const cambiata = modificaLettura(letta, { voto: 1 });
    await expect(
      archivio.importa({
        nuovi: nuovi(),
        date: [{ lettura: cambiata, fine: '2025-06-10' }],
        visti,
      }),
    ).rejects.toThrow('Intanto la tua libreria è cambiata');
    // Un altro mio dispositivo ha appena importato lo stesso file.
    await expect(archivio.importa({ nuovi: nuovi(), date, visti: daPrima([]) })).rejects.toThrow(
      'Intanto la tua libreria è cambiata',
    );
    await expect(archivio.importa({ nuovi: nuovi('bea'), date, visti })).rejects.toThrow(
      'un’altra persona',
    );
    expect(await titoli()).toEqual(['Il faro di carta']);
    expect(await archivio.leggi('letture', letta.id)).toEqual(letta);
  });

  it('senza sapere chi importa non si può', async () => {
    await telefono.archivio.eliminaMeta('accesso');
    await expect(telefono.archivio.importa({ nuovi: [], date: [], visti })).rejects.toThrow(
      'prima collegati',
    );
  });
});
