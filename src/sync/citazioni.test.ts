import { beforeEach, describe, expect, it } from 'vitest';
import { creaCitazione, creaLibro, modificaLibro } from '../dominio/crea';
import type { Citazione, Libro } from '../dominio/schemi';
import { SOGLIA_CITAZIONI } from './allarme';
import { Dispositivo, profiliDiPrima } from './dispositivoDiProva';
import { GitHubFinto } from './githubFinto';

// Le citazioni con più dispositivi, con gli amici e con chi ha ancora una versione di prima dell'app.

const crea = (titolo: string, login = 'anna') => creaLibro({ titolo, autori: ['Ada Moro'] }, login);
const [faro, neve] = [crea('Il faro di carta'), crea('Quello che resta')] as [Libro, Libro];
let minuto = 0;
const cita = (testo: string, pagina: number | null = null, libro = faro, utente = 'anna') =>
  creaCitazione(
    { libroId: libro.id, utente, testo, pagina },
    new Date(Date.UTC(2026, 11, 1, 0, minuto++)),
  );
const aggiungi = (d: Dispositivo, ...citazioni: Citazione[]) =>
  Promise.all(citazioni.map((una) => d.archivio.confermaCitazione(una, null, [])));

let finto: GitHubFinto;
let telefono: Dispositivo;
let computer: Dispositivo;
let amica: Dispositivo;
const tutti = async (...giro: Dispositivo[]) => {
  for (const d of giro) await d.sincronizza();
};
const testi = async (d: Dispositivo, di = d.login) =>
  (await d.visibili.tutto()).citazioni
    .filter(({ utente }) => utente === di)
    .map(({ testo }) => testo);
const titoli = async (d: Dispositivo) =>
  (await d.visibili.tutto()).libri.map(({ titolo }) => titolo).sort();
const file = () => Object.keys(finto.file).filter((nome) => nome.startsWith('citazioni/'));
const nulla = { daInviare: 0, conflitti: 0, soloQui: 0 };

beforeEach(async () => {
  finto = new GitHubFinto();
  finto.scriviAMano(profiliDiPrima('anna', 'bea'));
  telefono = new Dispositivo(finto, 'anna');
  computer = new Dispositivo(finto, 'anna');
  amica = new Dispositivo(finto, 'bea');
  for (const libro of [faro, neve]) await telefono.archivio.salva('libri', libro);
  await tutti(telefono, computer, amica);
});

describe('citazioni su più dispositivi', () => {
  it('due aggiunte nello stesso momento restano entrambe, in un file ciascuna', async () => {
    const [prima, seconda] = [cita('La luce tornava ogni sera.', 12), cita('Nevicava piano.', 48)];
    await aggiungi(telefono, prima);
    await aggiungi(computer, seconda);
    await tutti(telefono, computer, telefono);
    for (const d of [telefono, computer]) {
      expect(await testi(d)).toEqual(['La luce tornava ogni sera.', 'Nevicava piano.']);
      expect(await d.conteggi()).toEqual(nulla);
    }
    expect(file()).toEqual([prima, seconda].map(({ id }) => `citazioni/anna/${id}.json`));
  });

  it('il messaggio del commit dice il libro, mai il testo', async () => {
    await aggiungi(telefono, cita('La luce tornava ogni sera.'));
    await tutti(telefono);
    expect(JSON.stringify(finto.cronologia)).toContain('una citazione da');
    expect(JSON.stringify(finto.cronologia)).not.toContain('La luce tornava');
  });

  it('corretta in due posti non chiede nulla: vale l’ultima correzione', async () => {
    const una = cita('La luce tomava.', 12);
    await aggiungi(telefono, una);
    await tutti(telefono, computer);
    const [ore10, ore11] = ['2027-01-02T10:00:00Z', '2027-01-02T11:00:00Z'].map(
      (ora) => new Date(ora),
    );
    await computer.archivio.correggiCitazione(una.id, { testo: 'Giusta.', pagina: 12 }, ore11);
    await telefono.archivio.correggiCitazione(una.id, { testo: 'Quasi.', pagina: 13 }, ore10);
    await tutti(telefono, computer, telefono);
    for (const d of [telefono, computer]) {
      expect(await testi(d)).toEqual(['Giusta.']);
      // La pagina l'ha cambiata solo l'altro: resta la sua.
      expect((await d.visibili.tutto()).citazioni[0]?.pagina).toBe(13);
      expect(await d.conteggi()).toEqual(nulla);
    }
  });

  for (const chiPrima of ['chi elimina', 'chi corregge']) {
    it(`eliminata non torna, anche se altrove la si corregge (prima ${chiPrima})`, async () => {
      const [una, altra] = [cita('Via.'), cita('Resta.')];
      await aggiungi(telefono, una, altra);
      await tutti(telefono, computer);
      await telefono.archivio.cancellaCitazione(una.id);
      await computer.archivio.correggiCitazione(una.id, { testo: 'Corretta.', pagina: 3 });
      const giro = chiPrima === 'chi elimina' ? [telefono, computer] : [computer, telefono];
      await tutti(...giro, ...giro);
      for (const d of [telefono, computer]) {
        expect(await testi(d)).toEqual(['Resta.']);
        expect(await d.conteggi()).toEqual(nulla);
      }
      expect(file()).toHaveLength(1);
    });
  }

  it('si annulla anche quando l’eliminazione è già arrivata agli altri', async () => {
    const una = cita('Ci ripenso.', 7);
    await aggiungi(telefono, una);
    await tutti(telefono, computer);
    const tolta = await telefono.archivio.cancellaCitazione(una.id);
    await tutti(telefono, computer);
    expect(await testi(computer)).toEqual([]);
    await telefono.archivio.salva('citazioni', tolta);
    await tutti(telefono, computer);
    expect(await testi(computer)).toEqual(['Ci ripenso.']);
  });
});

describe('citazioni e libri cancellati', () => {
  for (const chiPrima of ['chi cancella', 'chi aggiunge']) {
    it(`una citazione aggiunta altrove fa tornare il libro (prima ${chiPrima})`, async () => {
      await telefono.archivio.cancellaLibro(faro.id);
      await aggiungi(computer, cita('La luce tornava ogni sera.'));
      const giro = chiPrima === 'chi cancella' ? [telefono, computer] : [computer, telefono];
      await tutti(...giro, ...giro);
      for (const d of [telefono, computer]) {
        expect(await titoli(d)).toEqual(['Il faro di carta', 'Quello che resta']);
        expect(await testi(d)).toEqual(['La luce tornava ogni sera.']);
        expect(await d.conteggi()).toEqual(nulla);
      }
    });
  }

  it('il libro cancellato porta via le sue, da tutti i dispositivi, e si annulla', async () => {
    await aggiungi(telefono, cita('Prima.'), cita('Seconda.'), cita('Altrove.', null, neve));
    await tutti(telefono, computer);
    const tolto = await telefono.archivio.cancellaLibro(faro.id);
    await tutti(telefono, computer, telefono);
    expect(await testi(computer)).toEqual(['Altrove.']);
    expect(file()).toHaveLength(1);
    await telefono.archivio.annullaCancellazione(tolto);
    await tutti(telefono, computer);
    expect(await testi(computer)).toEqual(['Prima.', 'Seconda.', 'Altrove.']);
    expect(await titoli(computer)).toHaveLength(2);
  });

  it('una versione di prima cancella il libro e lascia le citazioni: spariscono, e lui non torna', async () => {
    await aggiungi(telefono, cita('Rimasta lì.'), cita('Altrove.', null, neve));
    await tutti(telefono, computer);
    // Non conosce la cartella `citazioni/`, quindi non la tocca.
    finto.scriviAMano({ [`libri/${faro.id}.json`]: null });
    await tutti(telefono, computer, telefono);
    for (const d of [telefono, computer]) {
      expect(await titoli(d)).toEqual(['Quello che resta']);
      expect(await testi(d)).toEqual(['Altrove.']);
      expect(await d.conteggi()).toEqual(nulla);
    }
    expect(file()).toHaveLength(1);
  });

  it('ma se intanto qui ne avevo aggiunta una, il libro resta con tutte', async () => {
    await aggiungi(telefono, cita('Rimasta lì.'));
    await tutti(telefono, computer);
    await aggiungi(computer, cita('Appena copiata.'));
    finto.scriviAMano({ [`libri/${faro.id}.json`]: null });
    await tutti(computer, telefono);
    for (const d of [telefono, computer]) {
      expect(await titoli(d)).toHaveLength(2);
      expect(await testi(d)).toEqual(['Rimasta lì.', 'Appena copiata.']);
    }
  });

  it('seguono il libro rimasto se il loro si unisce a un altro, anche da un altro dispositivo', async () => {
    await aggiungi(telefono, cita('Del primo.'), cita('Del doppione.', 5, neve));
    await tutti(telefono, computer);
    await telefono.archivio.unisci({ tieni: faro, togli: neve }, { titolo: 'tieni' });
    await aggiungi(computer, cita('Aggiunta intanto.', 9, neve));
    await tutti(telefono, computer, telefono);
    for (const d of [telefono, computer]) {
      expect(await titoli(d)).toEqual(['Il faro di carta']);
      const { citazioni } = await d.visibili.tutto();
      expect(citazioni.map(({ testo }) => testo)).toEqual([
        'Del primo.',
        'Del doppione.',
        'Aggiunta intanto.',
      ]);
      expect(new Set(citazioni.map(({ libroId }) => libroId))).toEqual(new Set([faro.id]));
    }
  });
});

describe('chi le vede', () => {
  it('gli amici sì, chi non lo è no, e da subito quando l’amicizia finisce', async () => {
    const carla = new Dispositivo(finto, 'carla');
    await aggiungi(telefono, cita('Per gli amici.'));
    await tutti(telefono, amica, carla);
    expect(await testi(amica, 'anna')).toEqual(['Per gli amici.']);
    expect((await carla.archivio.elenca('citazioni')).dati).toHaveLength(1);
    expect((await carla.visibili.tutto()).citazioni).toEqual([]);

    await amica.archivio.decidiAmicizia('anna', false);
    expect((await amica.visibili.tutto()).citazioni).toEqual([]);
  });

  it('nessuno può scrivere, correggere o eliminare quelle di un altro', async () => {
    const sua = cita('Di Anna.');
    await aggiungi(telefono, sua);
    await tutti(telefono, amica);
    const { archivio } = amica;
    const altra = cita('Finta.', null, faro, 'bea');
    for (const prova of [
      () => archivio.correggiCitazione(sua.id, { testo: 'No.', pagina: null }),
      () => archivio.cancellaCitazione(sua.id),
      () => archivio.salva('citazioni', sua),
      () => archivio.salva('citazioni', { ...sua, utente: 'bea' }),
      () => archivio.confermaCitazione(altra, null, []),
    ]) {
      await expect(prova()).rejects.toMatchObject({ name: 'ErroreNonTuo' });
    }
    expect(await amica.conteggi()).toEqual(nulla);
  });

  it('«Anch’io» copia il libro senza le citazioni', async () => {
    await aggiungi(telefono, cita('Di Anna.'));
    await tutti(telefono, amica);
    await amica.archivio.copiaLibro(faro.id, { stato: 'in-lettura' });
    await tutti(amica, telefono);
    expect(await testi(amica)).toEqual([]);
    expect(file()).toHaveLength(1);
  });
});

describe('cancellazioni sospette', () => {
  const FERMO = { motivo: 'cancellazioni' };
  const tante = (n: number, libro = faro) =>
    Array.from({ length: n }, (_, i) => cita(`Passo ${i}`, i + 1, libro));
  const cancellano = (n: number) =>
    finto.scriviAMano(
      Object.fromEntries(
        file()
          .slice(0, n)
          .map((nome) => [nome, null]),
      ),
    );

  it('molte citazioni di un libro solo fanno chiedere, prima di toccare qualcosa', async () => {
    await aggiungi(telefono, ...tante(SOGLIA_CITAZIONI + 2));
    await tutti(telefono);
    cancellano(SOGLIA_CITAZIONI);
    await expect(telefono.sincronizza()).rejects.toMatchObject(FERMO);
    expect(await testi(telefono)).toHaveLength(SOGLIA_CITAZIONI + 2);
    expect(await telefono.locale.allarme()).toMatchObject({ libri: [], toccati: [faro.id] });

    // «Non sono stato io»: tornano nel circolo.
    telefono.risponde = async () => 'rimetti';
    await tutti(telefono, telefono);
    expect(file()).toHaveLength(SOGLIA_CITAZIONI + 2);
    expect(await telefono.conteggi()).toEqual(nulla);
  });

  it('se sono stato io spariscono, e poche non fanno chiedere nulla', async () => {
    await aggiungi(telefono, ...tante(SOGLIA_CITAZIONI + 5));
    await tutti(telefono);
    cancellano(2);
    await tutti(telefono);
    expect(await testi(telefono)).toHaveLength(SOGLIA_CITAZIONI + 3);
    cancellano(SOGLIA_CITAZIONI);
    telefono.risponde = async () => 'toglili';
    await tutti(telefono);
    expect(await testi(telefono)).toHaveLength(3);
  });

  it('anche una sola per libro, se i libri sono tanti quanti bastano per le letture', async () => {
    const mare = crea('Mare interno');
    await telefono.archivio.salva('libri', mare);
    await aggiungi(telefono, ...[faro, neve, mare].map((libro) => cita('Una.', 1, libro)));
    await tutti(telefono);
    cancellano(3);
    await expect(telefono.sincronizza()).rejects.toMatchObject(FERMO);
  });
});

describe('cancellare tutta la propria libreria', () => {
  it('porta via anche le citazioni, e annullando tornano', async () => {
    await aggiungi(telefono, cita('Una.'), cita('Due.', 2, neve));
    await tutti(telefono, computer);
    const tutto = await telefono.archivio.cancellaLibreria();
    expect(tutto.citazioni).toHaveLength(2);
    computer.risponde = async () => 'toglili';
    await tutti(telefono, computer);
    expect(file()).toEqual([]);
    expect(await testi(computer)).toEqual([]);
    await telefono.archivio.annullaCancellaLibreria(tutto);
    await tutti(telefono, computer);
    expect(await testi(computer)).toEqual(['Una.', 'Due.']);
  });

  it('una citazione non ancora inviata tiene il libro in sospeso, con le altre', async () => {
    await aggiungi(telefono, cita('Già inviata.'));
    await tutti(telefono, computer);
    await telefono.archivio.cancellaLibreria();
    await aggiungi(computer, cita('Mai inviata.'));
    await tutti(telefono, computer);
    expect(await computer.locale.sospesi()).toMatchObject([
      { id: faro.id, citazioni: 2, letture: 0, altrove: false },
    ]);
    expect(file()).toEqual([]);
    await computer.archivio.decidiSospesi([faro.id], true);
    await tutti(computer, telefono);
    expect(await testi(telefono)).toEqual(['Già inviata.', 'Mai inviata.']);
  });

  it('se altrove intanto se n’è aggiunta una, si chiede dove si è cancellato', async () => {
    await aggiungi(telefono, cita('Vecchia.'));
    await tutti(telefono, computer);
    await telefono.archivio.cancellaLibreria();
    await aggiungi(computer, cita('Nuova.'));
    await tutti(computer, telefono);
    expect(await telefono.locale.sospesi()).toMatchObject([
      { id: faro.id, citazioni: 2, altrove: true },
    ]);
    await telefono.archivio.decidiSospesi([faro.id], false);
    await tutti(telefono, computer);
    expect(file()).toEqual([]);
    expect(await testi(computer)).toEqual([]);
  });
});

it('cambiando il libro le citazioni restano dove sono', async () => {
  await aggiungi(telefono, cita('Resta.', 3));
  await telefono.archivio.salva('libri', modificaLibro(faro, { titolo: 'Il faro' }, 'anna'));
  await tutti(telefono, computer);
  expect(await testi(computer)).toEqual(['Resta.']);
});
