import { beforeEach, describe, expect, it } from 'vitest';
import { esporta } from '../archivio/copia';
import {
  creaLettura,
  creaLibro,
  creaUtente,
  modificaLettura,
  modificaLibro,
} from '../dominio/crea';
import { leggi, scriviJson } from '../dominio/formato';
import { Dispositivo } from './dispositivoDiProva';
import { GitHub } from './github';
import { GitHubFinto } from './githubFinto';
import { COPERTINE_PER_INVIO } from './sincronizza';

let finto: GitHubFinto;
const datiRemoti = () =>
  Object.fromEntries(
    Object.entries(finto.file).filter(([percorso]) => /^(libri|letture|utenti)\//.test(percorso)),
  );

let telefono: Dispositivo;
let computer: Dispositivo;
let amico: Dispositivo;
beforeEach(() => {
  finto = new GitHubFinto();
  telefono = new Dispositivo(finto, 'anna');
  computer = new Dispositivo(finto, 'anna');
  amico = new Dispositivo(finto, 'bruno');
});

const jpeg = (n: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, n, 0xff, 0xd9])]);
const libro = creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, 'anna');

/** Un libro che tutti i dispositivi conoscono già. */
async function condiviso() {
  await telefono.archivio.salva('libri', libro);
  for (const d of [telefono, computer, amico, telefono, computer]) await d.sincronizza();
  finto.richieste.length = 0;
}

describe('due dispositivi', () => {
  it('aggiungono libri diversi insieme: alla fine li hanno entrambi', async () => {
    const altro = creaLibro({ titolo: 'Mare interno' }, 'bruno');
    await telefono.archivio.salva('libri', libro);
    await amico.archivio.salva('libri', altro);
    // L'amico invia proprio mentre il telefono sta per spostare il ramo.
    let volta = 0;
    telefono.rete = async (richiesta) => {
      if (richiesta.method === 'PATCH' && !volta++) await amico.sincronizza();
      return finto.fetch(richiesta);
    };
    await telefono.sincronizza();
    await amico.sincronizza();
    expect(volta).toBe(2);
    expect(await telefono.contenuto()).toEqual(datiRemoti());
    expect(await amico.contenuto()).toEqual(datiRemoti());
    expect(await amico.titolo(libro.id)).toBe('Il faro di carta');
    expect(finto.cronologia[0]).toBe('aggiunge "Il faro di carta", aggiunge il profilo di anna');
    expect(finto.file['schema.json']).toBe('{\n  "versione": 1\n}\n');
  });

  it('modificano campi diversi dello stesso libro: restano entrambe le modifiche', async () => {
    await condiviso();
    await telefono.archivio.salva('libri', modificaLibro(libro, { editore: 'E' }, 'anna'));
    await amico.archivio.salva('libri', modificaLibro(libro, { pagine: 120 }, 'bruno'));
    for (const d of [telefono, amico, telefono]) await d.sincronizza();
    for (const d of [telefono, amico]) {
      expect(await d.archivio.leggi('libri', libro.id)).toMatchObject({
        editore: 'E',
        pagine: 120,
      });
      expect(await d.conteggi()).toMatchObject({ daInviare: 0, conflitti: 0 });
    }
  });

  it('modificano lo stesso campo: compare il conflitto e nulla va perso', async () => {
    await condiviso();
    const altro = creaLibro({ titolo: 'Non bloccato' }, 'bruno');
    await telefono.archivio.salva('libri', modificaLibro(libro, { titolo: 'Di Anna' }, 'anna'));
    await amico.archivio.salva('libri', modificaLibro(libro, { titolo: 'Di Bruno' }, 'bruno'));
    await amico.archivio.salva('libri', altro);
    await telefono.sincronizza();
    await amico.sincronizza();
    expect(await amico.conteggi()).toEqual({ daInviare: 0, conflitti: 1, soloQui: 0 });
    expect(await amico.titolo(libro.id)).toBe('Di Bruno');
    expect(datiRemoti()[`libri/${libro.id}.json`]).toContain('Di Anna');
    expect(datiRemoti()).toHaveProperty([`libri/${altro.id}.json`]);

    const [conflitto] = await amico.locale.conflitti();
    if (!conflitto) throw new Error('manca');
    expect(conflitto).toMatchObject({
      tipo: 'libri',
      campi: [{ campo: 'titolo', locale: 'Di Bruno', remoto: 'Di Anna' }],
      locale: { modificatoDa: 'bruno' },
      remoto: { modificatoDa: 'anna' },
    });
    await expect(amico.locale.risolvi({ ...conflitto, shaRemoto: 'x' }, 'locale')).rejects.toThrow(
      'Nel frattempo',
    );
    await amico.locale.risolvi(conflitto, { titolo: 'locale' });
    for (const d of [amico, telefono]) await d.sincronizza();
    expect(await telefono.titolo(libro.id)).toBe('Di Bruno');
    expect(await amico.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });

  it('un conflitto si chiude da solo se una modifica successiva lo scioglie', async () => {
    await condiviso();
    await telefono.archivio.salva('libri', modificaLibro(libro, { titolo: 'Uguale' }, 'anna'));
    const diverso = modificaLibro(libro, { titolo: 'Diverso' }, 'bruno');
    await amico.archivio.salva('libri', diverso);
    await telefono.sincronizza();
    await amico.sincronizza();
    expect((await amico.conteggi()).conflitti).toBe(1);
    await amico.archivio.salva('libri', modificaLibro(diverso, { titolo: 'Uguale' }, 'bruno'));
    expect(await amico.locale.conflitti()).toEqual([]);
    await amico.sincronizza();
    expect(await amico.conteggi()).toMatchObject({ daInviare: 0, conflitti: 0 });
  });
});

describe('cancellazioni', () => {
  it('si annullano anche dopo l’invio, con la copertina mai scaricata', async () => {
    const intero = modificaLibro(libro, { copertina: true }, 'anna');
    const lettura = creaLettura({ libroId: libro.id, utente: 'anna', stato: 'letto', voto: 4 });
    await telefono.archivio.salva('libri', intero);
    await telefono.archivio.salva('letture', lettura);
    await telefono.archivio.salvaCopertina(libro.id, jpeg(7));
    for (const d of [telefono, amico, computer]) await d.sincronizza();
    const prima = { ...finto.file };

    // Il computer conosce solo lo SHA della copertina.
    const tolto = await computer.archivio.cancellaLibro(libro.id, 'anna');
    for (const d of [computer, amico]) await d.sincronizza();
    expect(finto.file).not.toHaveProperty([`libri/${libro.id}.json`]);
    expect(finto.file).not.toHaveProperty([`copertine/${libro.id}.jpg`]);
    expect(await amico.titolo(libro.id)).toBeUndefined();

    await computer.archivio.annullaCancellazione(tolto, 'anna');
    for (const d of [computer, amico, telefono]) await d.sincronizza();
    expect(finto.file).toEqual(prima);
    expect(await amico.titolo(libro.id)).toBe(libro.titolo);
    expect(await telefono.archivio.leggi('letture', lettura.id)).toEqual(lettura);
    expect(await computer.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });

  it('arrivano agli altri dispositivi, copertina compresa', async () => {
    await telefono.archivio.salvaCopertina(libro.id, jpeg(1));
    await condiviso();
    await telefono.archivio.cancellaLibro(libro.id, 'anna');
    for (const d of [telefono, amico]) await d.sincronizza();
    expect(finto.cronologia[0]).toBe('cancella "Il faro di carta"');
    expect(Object.keys(finto.file).filter((f) => f.includes(libro.id))).toEqual([]);
    expect(await amico.titolo(libro.id)).toBeUndefined();
    expect(await amico.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });

  it('cancellato da una parte e modificato dall’altra: si può tenere o cancellare', async () => {
    for (const tieni of [true, false]) {
      finto = new GitHubFinto();
      telefono = new Dispositivo(finto, 'anna');
      computer = new Dispositivo(finto, 'anna');
      amico = new Dispositivo(finto, 'bruno');
      await telefono.archivio.salvaCopertina(libro.id, jpeg(1));
      await condiviso();
      await telefono.archivio.cancellaLibro(libro.id, 'anna');
      await amico.archivio.salva('libri', modificaLibro(libro, { pagine: 9 }, 'bruno'));
      await telefono.sincronizza();
      await amico.sincronizza();
      const [conflitto] = await amico.locale.conflitti();
      if (!conflitto) throw new Error('manca');
      expect(conflitto).toMatchObject({ remoto: null, campi: [] });
      await amico.locale.risolvi(conflitto, tieni ? 'locale' : 'remoto');
      for (const d of [amico, telefono]) await d.sincronizza();
      const pagine = (await telefono.archivio.leggi('libri', libro.id))?.pagine;
      expect(pagine).toBe(tieni ? 9 : undefined);
      // Torna anche la copertina, che l'amico non aveva mai scaricato.
      expect(`copertine/${libro.id}.jpg` in finto.file).toBe(tieni);
    }
  });

  it('anche se a cancellare è chi riceve la modifica', async () => {
    for (const tieni of [true, false]) {
      finto = new GitHubFinto();
      telefono = new Dispositivo(finto, 'anna');
      computer = new Dispositivo(finto, 'anna');
      amico = new Dispositivo(finto, 'bruno');
      await telefono.archivio.salvaCopertina(libro.id, jpeg(1));
      await condiviso();
      await amico.archivio.salva('libri', modificaLibro(libro, { pagine: 9 }, 'bruno'));
      await amico.sincronizza();
      await telefono.archivio.cancellaLibro(libro.id, 'anna');
      await telefono.sincronizza();
      expect(finto.file).toHaveProperty([`copertine/${libro.id}.jpg`]);
      const [conflitto] = await telefono.locale.conflitti();
      if (!conflitto) throw new Error('manca');
      expect(conflitto).toMatchObject({ locale: null, remoto: { pagine: 9 } });
      await telefono.locale.risolvi(conflitto, tieni ? 'remoto' : 'locale');
      for (const d of [telefono, amico]) await d.sincronizza();
      for (const d of [telefono, amico]) {
        expect((await d.archivio.leggi('libri', libro.id))?.pagine).toBe(tieni ? 9 : undefined);
      }
      expect(`copertine/${libro.id}.jpg` in finto.file).toBe(tieni);
    }
  });

  it('un libro torna se intanto qualcuno vi ha aggiunto una lettura, chiunque invii prima', async () => {
    for (const primo of ['chi cancella', 'chi legge']) {
      finto = new GitHubFinto();
      telefono = new Dispositivo(finto, 'anna');
      computer = new Dispositivo(finto, 'anna');
      amico = new Dispositivo(finto, 'bruno');
      await telefono.archivio.salvaCopertina(libro.id, jpeg(1));
      await condiviso();
      const lettura = creaLettura({ libroId: libro.id, utente: 'bruno', stato: 'letto' });
      await telefono.archivio.cancellaLibro(libro.id, 'anna');
      await amico.archivio.salva('letture', lettura);
      const ordine = primo === 'chi cancella' ? [telefono, amico] : [amico, telefono];
      for (const d of [...ordine, ...ordine]) await d.sincronizza();
      for (const d of [telefono, amico]) {
        expect(await d.titolo(libro.id)).toBe('Il faro di carta');
        expect(await d.archivio.leggi('letture', lettura.id)).toEqual(lettura);
        expect(await d.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
      }
      expect(finto.file).toHaveProperty([`copertine/${libro.id}.jpg`]);
    }
  });

  it('un libro ripristinato e cancellato di nuovo prima dell’invio non blocca nulla', async () => {
    await telefono.archivio.salvaCopertina(libro.id, jpeg(1));
    await condiviso();
    await telefono.archivio.cancellaLibro(libro.id, 'anna');
    await telefono.sincronizza();
    // L'amico aveva una lettura: il libro torna qui, ma la rete cade prima dell'invio.
    const lettura = creaLettura({ libroId: libro.id, utente: 'bruno', stato: 'letto' });
    await amico.archivio.salva('letture', lettura);
    amico.rete = async (richiesta) => {
      if (richiesta.method === 'POST') throw new TypeError('Failed to fetch');
      return finto.fetch(richiesta);
    };
    await expect(amico.sincronizza()).rejects.toMatchObject({ motivo: 'rete' });
    expect(await amico.titolo(libro.id)).toBe('Il faro di carta');
    await amico.archivio.cancellaLibro(libro.id, 'bruno');
    amico.rete = finto.fetch;
    await amico.sincronizza();
    expect(await amico.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    expect(Object.keys(finto.file).filter((f) => f.includes(libro.id))).toEqual([]);
  });

  it('un libro non sparisce finché non si decide su una lettura che lo usa', async () => {
    await condiviso();
    const lettura = creaLettura({ libroId: libro.id, utente: 'anna', stato: 'letto' });
    await telefono.archivio.salva('letture', lettura);
    for (const d of [telefono, computer]) await d.sincronizza();
    await computer.archivio.salva('letture', modificaLettura(lettura, { voto: 5 }));
    await computer.sincronizza();
    await telefono.archivio.cancellaLibro(libro.id, 'anna');
    await telefono.sincronizza();
    expect(datiRemoti()).toHaveProperty([`libri/${libro.id}.json`]);
    const [conflitto] = await telefono.locale.conflitti();
    if (!conflitto) throw new Error('manca');
    expect(conflitto).toMatchObject({ tipo: 'letture', titolo: 'Il faro di carta', locale: null });
    await telefono.locale.risolvi(conflitto, 'remoto');
    for (const d of [telefono, computer]) await d.sincronizza();
    expect(await telefono.titolo(libro.id)).toBe('Il faro di carta');
    expect(await computer.contenuto()).toEqual(datiRemoti());
  });
});

describe('ricezione', () => {
  it('senza novità basta una richiesta', async () => {
    await condiviso();
    await telefono.sincronizza();
    expect(finto.richieste).toEqual(['GET /git/ref/heads/prova']);
  });

  it('scarica solo i file cambiati, al massimo sei insieme, e mostra l’avanzamento', async () => {
    const libri = Array.from({ length: 20 }, (_, i) => creaLibro({ titolo: `Libro ${i}` }, 'anna'));
    for (const l of libri) await telefono.archivio.salva('libri', l);
    await telefono.sincronizza();
    let [insieme, massimo] = [0, 0];
    amico.rete = async (richiesta) => {
      massimo = Math.max(massimo, ++insieme);
      await new Promise((fatto) => setTimeout(fatto, 1));
      insieme--;
      return finto.fetch(richiesta);
    };
    const passi: number[] = [];
    await amico.sincronizza(({ fatti, totali }) => passi.push(fatti / totali));
    expect(massimo).toBe(6);
    expect(passi[0]).toBe(0);
    expect(passi.at(-1)).toBe(1);

    const [uno] = libri;
    if (!uno) throw new Error('manca');
    await telefono.archivio.salva('libri', modificaLibro(uno, { pagine: 3 }, 'anna'));
    await telefono.sincronizza();
    finto.richieste.length = 0;
    await amico.sincronizza();
    expect(finto.richieste.filter((r) => r.startsWith('GET /git/blobs'))).toHaveLength(1);
  });

  it('le copertine si scaricano solo quando servono, poi restano', async () => {
    await telefono.archivio.salvaCopertina(libro.id, jpeg(7));
    await condiviso();
    expect(await amico.archivio.leggiCopertina(libro.id)).toBeNull();
    const sha = await amico.locale.copertinaMancante(libro.id);
    if (!sha) throw new Error('manca');
    const github = new GitHub(amico.token, { fetch: finto.fetch });
    await amico.locale.conservaCopertina(libro.id, sha, await github.blob(sha));
    expect((await amico.archivio.leggiCopertina(libro.id))?.size).toBe(9);
    expect(await amico.locale.copertinaMancante(libro.id)).toBeNull();
    expect(await amico.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });

  it('un elenco troncato ferma tutto e non cancella nulla', async () => {
    await condiviso();
    const prima = await telefono.contenuto();
    finto.scriviAMano({ 'nota.txt': 'x' });
    finto.troncato = true;
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'troncato' });
    expect(await telefono.contenuto()).toEqual(prima);
  });

  it('un file non valido si salta e si segnala, senza essere sovrascritto', async () => {
    await condiviso();
    const buono = creaLibro({ titolo: 'Buono' }, 'bruno');
    const percorso = `libri/${libro.id}.json`;
    finto.scriviAMano({
      [percorso]: '{ rotto',
      'libri/Nome Sbagliato.json': '{}',
      'letture/bruno/x.json': '{}',
      [`libri/${buono.id}.json`]: scriviJson('libri', buono),
      'utenti/carla.json': new Uint8Array([0xff, 0xfe]),
    });
    await telefono.archivio.salva('libri', modificaLibro(libro, { pagine: 5 }, 'anna'));
    await telefono.sincronizza();
    expect(await telefono.titolo(buono.id)).toBe('Buono');
    expect((await telefono.locale.stato())?.scarti.map((s) => s.percorso)).toEqual([
      'letture/bruno/x.json',
      'libri/Nome Sbagliato.json',
      percorso,
      'utenti/carla.json',
    ]);
    expect(finto.file[percorso]).toBe('{ rotto');
    expect((await telefono.archivio.leggi('libri', libro.id))?.pagine).toBe(5);

    // Rimesso a posto a mano, la modifica che aspettava si fonde e parte.
    finto.scriviAMano({ [percorso]: scriviJson('libri', { ...libro, editore: 'E' }) });
    await telefono.sincronizza();
    expect(JSON.parse(finto.file[percorso] ?? '')).toMatchObject({ pagine: 5, editore: 'E' });
  });

  it('dati di un’app più recente si leggono ma non si sovrascrivono', async () => {
    await condiviso();
    const percorso = `libri/${libro.id}.json`;
    const futuro = scriviJson('libri', leggi('libri', { ...libro, schema: 2, titolo: 'Dal 2030' }));
    finto.scriviAMano({ [percorso]: futuro });
    await amico.sincronizza();
    expect(await amico.titolo(libro.id)).toBe('Dal 2030');
    await telefono.archivio.salva('libri', modificaLibro(libro, { pagine: 5 }, 'anna'));
    await telefono.sincronizza();
    expect(finto.file[percorso]).toBe(futuro);
    expect((await telefono.locale.stato())?.scarti[0]?.motivo).toContain('aggiorna l’app');

    finto.scriviAMano({ 'schema.json': '{"versione": 2}' });
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'versione-futura' });
  });
});

describe('invio', () => {
  it('rifiuta una repository diventata pubblica prima di inviare', async () => {
    await condiviso();
    finto.privata = false;
    await telefono.archivio.salva('libri', modificaLibro(libro, { pagine: 5 }, 'anna'));
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'non-privata' });
    expect(finto.richieste.filter((r) => !r.startsWith('GET'))).toEqual([]);
    expect((await telefono.conteggi()).daInviare).toBe(1);
  });

  it('non invia mai i file di altre persone, nemmeno importati da una copia', async () => {
    await telefono.archivio.salva('libri', libro);
    const sua = creaLettura({ libroId: libro.id, utente: 'bruno', stato: 'letto' });
    await telefono.archivio.salva('letture', sua);
    await telefono.archivio.salva('utenti', creaUtente('bruno', 'Bruno'));
    await telefono.sincronizza();
    expect(Object.keys(datiRemoti())).toEqual([`libri/${libro.id}.json`, 'utenti/anna.json']);
    expect(await telefono.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 2 });
    expect(await telefono.archivio.leggi('letture', sua.id)).toEqual(sua);
  });

  it('riceve e riprova se il ramo avanza, fino a cinque volte', async () => {
    await telefono.archivio.salva('libri', libro);
    let volte = 0;
    telefono.rete = async (richiesta) => {
      if (richiesta.method === 'PATCH') finto.scriviAMano({ 'nota.txt': `${++volte}` });
      return finto.fetch(richiesta);
    };
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'occupato' });
    expect(volte).toBe(5);
    expect((await telefono.conteggi()).daInviare).toBe(2);
  });

  it('una modifica fatta durante l’invio resta da inviare', async () => {
    await condiviso();
    const prima = modificaLibro(libro, { pagine: 1 }, 'anna');
    await telefono.archivio.salva('libri', prima);
    telefono.rete = async (richiesta) => {
      if (richiesta.method === 'PATCH') {
        await telefono.archivio.salva('libri', modificaLibro(prima, { pagine: 2 }, 'anna'));
      }
      return finto.fetch(richiesta);
    };
    await telefono.sincronizza();
    expect((await telefono.conteggi()).daInviare).toBe(1);
    telefono.rete = finto.fetch;
    await telefono.sincronizza();
    expect(JSON.parse(datiRemoti()[`libri/${libro.id}.json`] ?? '')).toMatchObject({ pagine: 2 });
  });

  it('molte copertine partono in più giri', async () => {
    const quante = COPERTINE_PER_INVIO + 5;
    for (let i = 0; i < quante; i++) {
      const l = creaLibro({ titolo: `Libro ${i}` }, 'anna');
      await telefono.archivio.salva('libri', l);
      await telefono.archivio.salvaCopertina(l.id, jpeg(i));
    }
    const copertine = () =>
      Object.keys(finto.file).filter((f) => f.startsWith('copertine/')).length;
    await telefono.sincronizza();
    expect(copertine()).toBe(COPERTINE_PER_INVIO);
    expect((await telefono.conteggi()).daInviare).toBe(5);
    await telefono.sincronizza();
    expect(copertine()).toBe(quante);
  });

  it('un altro ramo non si mescola con questo', async () => {
    await condiviso();
    const stato = await telefono.locale.stato();
    await telefono.deposito.transazione('scrittura', (t) =>
      t.meta.scrivi({ id: 'sync', valore: { ...stato, ramo: 'main' } }),
    );
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'altro-ramo' });
  });
});

it('la rete può cadere in ogni punto: nessuna perdita, nessun duplicato, nessun falso conflitto', async () => {
  let punti = 0;
  for (const quando of ['prima', 'dopo'] as const) {
    for (let punto = 0; ; punto++) {
      finto = new GitHubFinto();
      telefono = new Dispositivo(finto, 'anna');
      computer = new Dispositivo(finto, 'anna');
      amico = new Dispositivo(finto, 'bruno');
      await condiviso();
      // Qualcosa da ricevere e qualcosa da inviare, copertina e cancellazione comprese.
      const suo = creaLibro({ titolo: 'Dell’amico' }, 'bruno');
      await amico.archivio.salva('libri', suo);
      await amico.sincronizza();
      const nuovo = creaLibro({ titolo: 'Nuovo' }, 'anna');
      const cambiato = modificaLibro(libro, { titolo: 'Cambiato' }, 'anna');
      await telefono.archivio.salva('libri', nuovo);
      await telefono.archivio.salvaCopertina(nuovo.id, jpeg(3));
      await telefono.archivio.salva('libri', cambiato);

      let richieste = 0;
      telefono.rete = async (richiesta) => {
        const caduta = richieste++ >= punto;
        // "Dopo": GitHub ha eseguito la richiesta, ma la risposta non è mai arrivata.
        if (!caduta || (quando === 'dopo' && richieste === punto + 1)) {
          const risposta = await finto.fetch(richiesta);
          if (!caduta) return risposta;
        }
        throw new TypeError('Failed to fetch');
      };
      const esito = await telefono.sincronizza().then(
        () => 'finita',
        (errore) => errore.motivo,
      );
      if (esito === 'finita') break;
      expect(esito).toBe('rete');
      punti++;

      // Prima di riprovare: si modifica ancora lo stesso campo, e l'amico invia altro.
      expect(await telefono.titolo(nuovo.id)).toBe('Nuovo');
      await telefono.archivio.salva('libri', modificaLibro(cambiato, { titolo: 'Finale' }, 'anna'));
      await amico.archivio.salva('libri', modificaLibro(suo, { pagine: 1 }, 'bruno'));
      await amico.sincronizza();
      telefono.rete = finto.fetch;
      for (const d of [telefono, amico, computer]) await d.sincronizza();

      const atteso = datiRemoti();
      expect(Object.keys(atteso).filter((f) => f.startsWith('libri/'))).toHaveLength(3);
      expect(JSON.parse(atteso[`libri/${libro.id}.json`] ?? '')).toMatchObject({
        titolo: 'Finale',
      });
      expect(finto.file).toHaveProperty([`copertine/${nuovo.id}.jpg`]);
      for (const d of [telefono, amico, computer]) {
        expect(await d.contenuto()).toEqual(atteso);
        expect(await d.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
      }
    }
  }
  expect(punti).toBe(18); // 9 richieste, ognuna interrotta prima e dopo l'esecuzione
});

it('il token non compare in errori, indirizzi, corpi o esportazioni', async () => {
  await telefono.archivio.scriviMeta('accesso', { token: telefono.token, login: 'anna' });
  await telefono.archivio.salva('libri', libro);
  await telefono.sincronizza();
  const testi = [...finto.traffico, ...Object.values(finto.file), ...finto.cronologia];
  const { zip } = await esporta(telefono.archivio);
  testi.push(new TextDecoder('latin1').decode(await zip.arrayBuffer()));

  await telefono.archivio.salva('libri', modificaLibro(libro, { pagine: 1 }, 'anna'));
  const guasti = [401, 403, 404, 422, 429, 500].map(
    (stato) => () => new Response(`{"message":"${telefono.token}"}`, { status: stato }),
  );
  for (const guasto of guasti) {
    finto.intercetta = guasto;
    const errore = await telefono.sincronizza().catch((e) => e);
    testi.push(String(errore), errore.stack, JSON.stringify(errore), String(errore.cause));
  }
  telefono.rete = () => Promise.reject(new TypeError(`Header non valido: ${telefono.token}`));
  finto.intercetta = null;
  const errore = await telefono.sincronizza().catch((e) => e);
  testi.push(String(errore), errore.stack, JSON.stringify(errore), String(errore.cause));
  expect(testi.length).toBeGreaterThan(30);
  for (const testo of testi) expect(testo).not.toContain(telefono.token);
});
