import { describe, expect, it } from 'vitest';
import { esporta, importa } from '../archivio/copia';
import { conDestinazione, creaLettura, creaLibro, modificaLettura } from '../dominio/crea';
import { scriviJson } from '../dominio/formato';
import { destinazioneDi } from '../dominio/libreria';
import { percorsoDi } from '../dominio/percorsi';
import { DESTINAZIONI } from '../dominio/schemi';
import { Dispositivo, profiliDiPrima } from './dispositivoDiProva';
import { GitHubFinto } from './githubFinto';

// La lista dei desideri deve passare anche da chi non ha ancora aggiornato l'app: uno stato nuovo gli
// farebbe scartare il file, e le sue modifiche a quella lettura non partirebbero più.

/** Gli stati che conosce ogni versione pubblicata finora. Non si allunga. */
const DI_SEMPRE = ['da-leggere', 'in-lettura', 'letto', 'abbandonato'];

const libro = creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, 'anna');
const voluto = creaLettura({
  libroId: libro.id,
  utente: 'anna',
  ...conDestinazione('desiderato'),
});
const percorso = percorsoDi('letture', voluto);

async function dueDispositivi() {
  const finto = new GitHubFinto();
  finto.scriviAMano({
    ...profiliDiPrima('anna', 'bea'),
    [percorsoDi('libri', libro)]: scriviJson('libri', libro),
    [percorso]: scriviJson('letture', voluto),
  });
  const [telefono, computer] = [new Dispositivo(finto, 'anna'), new Dispositivo(finto, 'anna')];
  await telefono.sincronizza();
  await computer.sincronizza();
  return { finto, telefono, computer };
}
const letture = async ({ archivio }: Dispositivo) => (await archivio.elenca('letture')).dati;

describe('la lista dei desideri nei file', () => {
  it('ogni destinazione si scrive con uno stato che tutti conoscono, e si rilegge uguale', () => {
    for (const dove of DESTINAZIONI) {
      const nuova = creaLettura({ libroId: libro.id, utente: 'anna', ...conDestinazione(dove) });
      const scritta = JSON.parse(scriviJson('letture', nuova));
      expect(DI_SEMPRE).toContain(scritta.stato);
      expect('desiderato' in scritta).toBe(dove === 'desiderato');
      expect(destinazioneDi(nuova)).toBe(dove);
      for (const poi of DESTINAZIONI) {
        const spostata = modificaLettura(nuova, conDestinazione(poi));
        expect(destinazioneDi(spostata)).toBe(poi);
        expect('desiderato' in spostata).toBe(poi === 'desiderato');
      }
    }
    // Cambiando altro resta dov'è.
    expect(destinazioneDi(modificaLettura(voluto, { etichette: ['regalo'] }))).toBe('desiderato');
  });

  it('lo spostamento arriva sull’altro dispositivo, anche se lì è cambiato altro', async () => {
    const { finto, telefono, computer } = await dueDispositivi();
    expect((await letture(computer)).map(destinazioneDi)).toEqual(['desiderato']);
    await telefono.archivio.salva('letture', modificaLettura(voluto, { stato: 'letto', voto: 4 }));
    await computer.archivio.salva('letture', modificaLettura(voluto, { etichette: ['regalo'] }));
    await telefono.sincronizza();
    await computer.sincronizza();
    await telefono.sincronizza();
    for (const uno of [telefono, computer]) {
      expect(await letture(uno)).toMatchObject([
        { stato: 'letto', voto: 4, etichette: ['regalo'] },
      ]);
      expect((await letture(uno))[0]).not.toHaveProperty('desiderato');
      expect((await uno.conteggi()).conflitti).toBe(0);
    }
    expect(finto.file[percorso]).not.toContain('desiderato');
  });

  it('una versione di prima cambia lo stato e lascia il segno: il libro risulta letto', async () => {
    const { finto, telefono } = await dueDispositivi();
    const daVecchia = { ...voluto, stato: 'letto', voto: 5, modificatoIl: '2027-01-01T10:00:00Z' };
    finto.scriviAMano({ [percorso]: `${JSON.stringify(daVecchia, null, 2)}\n` });
    await telefono.sincronizza();
    expect((await letture(telefono)).map(destinazioneDi)).toEqual(['letto']);
  });

  it('la copia .zip la riporta com’era', async () => {
    const { telefono } = await dueDispositivi();
    const { zip } = await esporta(telefono.archivio);
    const nuovo = new Dispositivo(new GitHubFinto(), 'anna');
    await importa(nuovo.archivio, zip);
    expect(await letture(nuovo)).toEqual([voluto]);
  });
});
