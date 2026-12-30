import { beforeEach, describe, expect, it } from 'vitest';
import { type Deposito, TABELLE } from '../archivio/deposito';
import { creaLettura, creaLibro, modificaLettura, modificaLibro } from '../dominio/crea';
import { Dispositivo, profiliDiPrima } from './dispositivoDiProva';
import { ErroreSync } from './github';
import { GitHubFinto } from './githubFinto';
import { Telefono } from './telefonoDiProva';

// I dati veri passano da `prova` a `main` con gli stessi commit: chi c'era continua da dov'era.

let finto: GitHubFinto;
let telefono: Dispositivo;
let amico: Dispositivo;
beforeEach(() => {
  finto = new GitHubFinto('prova');
  finto.scriviAMano(profiliDiPrima('anna', 'bruno'));
  telefono = new Dispositivo(finto, 'anna');
  amico = new Dispositivo(finto, 'bruno');
});

const jpeg = (n: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, n, 0xff, 0xd9])]);
const libro = creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, 'anna');
const vecchio = creaLibro({ titolo: 'Da cancellare' }, 'anna');
const letto = creaLettura({ libroId: libro.id, utente: 'anna', stato: 'da-leggere' });

/** Libri, lettura e copertina che GitHub ha già. */
async function inPari() {
  await telefono.archivio.salva('libri', libro);
  await telefono.archivio.salva('libri', vecchio);
  await telefono.archivio.salva('letture', letto);
  await telefono.archivio.salvaCopertina(vecchio.id, jpeg(1));
  for (const d of [telefono, amico, telefono]) await d.sincronizza();
  finto.richieste.length = 0;
}

const nuovo = creaLibro({ titolo: 'Mai inviato' }, 'anna');
/** Un po' di tutto: libro e copertina nuovi, una lettura cambiata, un libro cancellato. */
async function senzaInviare() {
  await telefono.archivio.salva('libri', nuovo);
  await telefono.archivio.salvaCopertina(nuovo.id, jpeg(2));
  await telefono.archivio.salva('letture', modificaLettura(letto, { stato: 'letto', voto: 4 }));
  await telefono.archivio.cancellaLibro(vecchio.id);
}

/** I dati e i segni di sincronizzazione, riga per riga. */
const tutto = ({ deposito }: { deposito: Deposito }) =>
  deposito.transazione('lettura', async (t) => {
    const righe: Record<string, unknown> = {};
    for (const nome of TABELLE) righe[nome] = structuredClone(await t[nome].tutte());
    return righe;
  });

const scritture = () => finto.richieste.filter((r) => !r.startsWith('GET '));
const libriSuGitHub = () => Object.keys(finto.file).filter((f) => f.startsWith('libri/'));

/** GitHub e l'app cambiano ramo. */
function trasloca(...dispositivi: Dispositivo[]) {
  finto.trasloca();
  finto.richieste.length = 0;
  for (const d of dispositivi) d.ramo = 'main';
}

describe('si continua da dov’era', () => {
  it('chi è in pari non riscarica e non invia nulla', async () => {
    await inPari();
    const prima = await tutto(telefono);
    trasloca(telefono);
    await telefono.sincronizza();
    expect(finto.richieste).toEqual(['GET /git/ref/heads/main']);
    const stato = await telefono.locale.stato();
    expect(stato).toMatchObject({ ramo: 'main', commit: finto.testa });
    // È cambiato il nome del ramo, e nient'altro.
    const dopo = JSON.stringify(await tutto(telefono));
    expect(dopo).toBe(JSON.stringify(prima).replace('"ramo":"prova"', '"ramo":"main"'));
  });

  it('ciò che non era ancora partito parte tutto verso main, una volta sola', async () => {
    await inPari();
    await senzaInviare();
    const daInviare = await telefono.conteggi();
    const commit = finto.cronologia.length;
    trasloca(telefono);
    await telefono.sincronizza();
    expect(daInviare.daInviare).toBe(3);
    expect(await telefono.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    expect(finto.cronologia).toHaveLength(commit + 1);
    expect(libriSuGitHub()).toEqual([libro, nuovo].map(({ id }) => `libri/${id}.json`).sort());
    expect(finto.byte(`copertine/${nuovo.id}.jpg`)).not.toBeNull();
    expect(finto.byte(`copertine/${vecchio.id}.jpg`)).toBeNull();
    expect(finto.file[`letture/anna/${letto.id}.json`]).toContain('"voto": 4');

    await telefono.sincronizza();
    expect(finto.cronologia).toHaveLength(commit + 1);
    expect(finto.rami.has('prova')).toBe(false);
  });

  it('un conflitto aperto resta da decidere, com’era', async () => {
    await inPari();
    const computer = new Dispositivo(finto, 'anna');
    await computer.sincronizza();
    await computer.archivio.salva(
      'libri',
      modificaLibro(libro, { titolo: 'Dal computer' }, 'anna'),
    );
    await computer.sincronizza();
    await telefono.archivio.salva(
      'libri',
      modificaLibro(libro, { titolo: 'Dal telefono' }, 'anna'),
    );
    await telefono.sincronizza();
    const prima = await telefono.locale.conflitti();
    expect(prima).toHaveLength(1);
    trasloca(telefono);
    await telefono.sincronizza();
    expect(await telefono.locale.conflitti()).toEqual(prima);
    expect(await telefono.titolo(libro.id)).toBe('Dal telefono');
  });

  it('anche se era indietro di molti commit', async () => {
    await inPari();
    await senzaInviare();
    const suoi = Array.from({ length: 60 }, (_, i) => creaLibro({ titolo: `Libro ${i}` }, 'bruno'));
    for (const suo of suoi) {
      await amico.archivio.salva('libri', suo);
      await amico.sincronizza();
    }
    trasloca(telefono, amico);
    // Altri commit, già su main, prima che il telefono si riapra.
    await amico.archivio.salva('libri', creaLibro({ titolo: 'Dopo il trasloco' }, 'bruno'));
    await amico.sincronizza();
    await telefono.sincronizza();
    await amico.sincronizza();
    expect(libriSuGitHub()).toHaveLength(63);
    expect(await telefono.contenuto()).toEqual(await amico.contenuto());
    expect(await telefono.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });

  it('la rete può cadere in ogni punto, prima o dopo l’aggiornamento dell’app', async () => {
    let punti = 0;
    for (const cade of ['prima', 'dopo'] as const) {
      for (const eseguita of [false, true]) {
        for (let punto = 0; ; punto++) {
          finto = new GitHubFinto('prova');
          finto.scriviAMano(profiliDiPrima('anna', 'bruno'));
          telefono = new Dispositivo(finto, 'anna');
          amico = new Dispositivo(finto, 'bruno');
          await inPari();
          await senzaInviare();
          if (cade === 'dopo') trasloca(telefono);

          let richieste = 0;
          telefono.rete = async (richiesta) => {
            const caduta = richieste++ >= punto;
            // `eseguita`: GitHub ha fatto ciò che gli si chiedeva, ma la risposta si è persa.
            if (!caduta || (eseguita && richieste === punto + 1)) {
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

          telefono.rete = finto.fetch;
          if (cade === 'prima') trasloca(telefono);
          await telefono.sincronizza();
          await telefono.sincronizza();
          expect(await telefono.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
          expect(libriSuGitHub()).toHaveLength(2);
          expect(finto.cronologia.filter((m) => m.includes('Mai inviato'))).toHaveLength(1);
          const computer = new Dispositivo(finto, 'anna');
          await computer.sincronizza();
          expect(await computer.contenuto()).toEqual(await telefono.contenuto());
        }
      }
    }
    expect(punti).toBeGreaterThan(20);
  });
});

describe('ci si ferma senza toccare nulla', () => {
  /** Con un invio a metà: è ciò che un controllo fatto troppo tardi cancellerebbe. */
  async function interrotto() {
    await inPari();
    await senzaInviare();
    telefono.rete = async (richiesta) => {
      if (richiesta.method === 'PATCH') throw new TypeError('Failed to fetch');
      return finto.fetch(richiesta);
    };
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'rete' });
    telefono.rete = finto.fetch;
    expect(await telefono.locale.invioInSospeso()).not.toBeNull();
    finto.richieste.length = 0;
  }

  async function siFerma(motivo: string) {
    const prima = await tutto(telefono);
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo });
    expect(await tutto(telefono)).toEqual(prima);
    expect(scritture()).toEqual([]);
    expect(await telefono.titolo(nuovo.id)).toBe('Mai inviato');
  }

  it('se main ha solo il README', async () => {
    await interrotto();
    finto.ramo = 'main';
    telefono.ramo = 'main';
    expect(Object.keys(finto.file)).toEqual(['README.md']);
    await siFerma('altro-ramo');
  });

  it('se main ha una cronologia diversa, anche con gli stessi file', async () => {
    await interrotto();
    const file = finto.file;
    finto.ramo = 'main';
    finto.scriviAMano(file);
    telefono.ramo = 'main';
    await siFerma('altro-ramo');
  });

  it('se main è rimasto a prima dell’ultimo commit visto qui', async () => {
    await inPari();
    finto.rami.set('main', finto.testa);
    await senzaInviare();
    await telefono.sincronizza();
    finto.ramo = 'main';
    telefono.ramo = 'main';
    finto.richieste.length = 0;
    await siFerma('altro-ramo');
  });

  it('tra tutti gli altri rami, anche se il commit c’è', async () => {
    await interrotto();
    for (const [da, a] of [
      ['prova', 'test'],
      ['test', 'main'],
      ['main', 'test'],
      ['main', 'prova'],
    ] as const) {
      const stato = await telefono.locale.stato();
      await telefono.archivio.scriviMeta('sync', { ...stato, ramo: da });
      finto.rami.set(a, finto.testa);
      telefono.ramo = a;
      await siFerma('altro-ramo');
    }
  });

  it('una versione vecchia non trova più prova; dopo l’aggiornamento parte tutto', async () => {
    await interrotto();
    trasloca();
    await siFerma('ramo-mancante');
    telefono.ramo = 'main';
    await telefono.sincronizza();
    expect(await telefono.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    expect(libriSuGitHub()).toHaveLength(2);
  });

  it('se il ramo sparisce mentre si invia', async () => {
    await inPari();
    await senzaInviare();
    telefono.rete = async (richiesta) => {
      if (richiesta.method === 'PATCH') finto.trasloca();
      return finto.fetch(richiesta);
    };
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'ramo-mancante' });
    telefono.rete = finto.fetch;
    telefono.ramo = 'main';
    await telefono.sincronizza();
    expect(await telefono.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    expect(finto.cronologia.filter((m) => m.includes('Mai inviato'))).toHaveLength(1);
  });
});

describe('il circolo', () => {
  const SERVIZIO = 'circolo-bot';
  let anna: Telefono;
  /** Lo stesso telefono con la versione nuova dell'app. Il primo giro legge solo chi lo usa. */
  async function aggiornato({ deposito }: Telefono) {
    const dopo = new Telefono(finto, deposito);
    await dopo.servizio.sincronizza();
    finto.richieste.length = 0;
    return dopo;
  }
  const chiave = (segno: string) => finto.invita({ login: SERVIZIO }, segno);

  beforeEach(async () => {
    finto = new GitHubFinto('prova');
    anna = new Telefono(finto);
    await anna.servizio.collega(finto.invita({ login: 'anna', name: 'Anna' }), null);
    await anna.servizio.sincronizza();
    await anna.servizio.impostaChiave(chiave('a'), '2027-12-01');
  });

  it('chi era entrato con un invito continua senza ricollegarsi, e la chiave si rinnova', async () => {
    const marco = new Telefono(finto);
    const { id, nome } = await anna.servizio.invita('Marco');
    await marco.entra(await anna.servizio.invitoPer(id, nome));
    await marco.archivio.salva('libri', creaLibro({ titolo: 'Suo' }, id));

    finto.trasloca();
    await marco.servizio.sincronizza();
    expect(marco.stato.errore).toMatchObject({ motivo: 'ramo-mancante' });
    const { testo = '' } = marco.stato.errore ?? {};
    expect(testo).toMatch(/Aggiorna l’app.*al sicuro su questo dispositivo/);
    expect(testo).not.toMatch(/github|token|repository|sincronizz|account|ramo|chiave/i);

    const annaDopo = await aggiornato(anna);
    const marcoDopo = await aggiornato(marco);
    await annaDopo.servizio.sincronizza();
    await annaDopo.servizio.rinnovaChiave(chiave('b'), '2028-12-01');
    await marcoDopo.servizio.sincronizza();
    expect(marcoDopo.stato).toMatchObject({ errore: null, conteggi: { daInviare: 0 } });
    expect(await marcoDopo.token()).toBe(chiave('b'));
    expect(libriSuGitHub()).toHaveLength(1);
  });

  it('una persona nuova entra con un invito preparato prima o dopo', async () => {
    const prima = await anna.servizio.invita('Bea');
    const codice = await anna.servizio.invitoPer(prima.id, prima.nome);
    finto.trasloca();
    const dopo = await aggiornato(anna);
    const terza = await dopo.servizio.invita('Dino');
    for (const [id, invito] of [
      [prima.id, codice],
      [terza.id, await dopo.servizio.invitoPer(terza.id, terza.nome)],
    ] as const) {
      const nuova = new Telefono(finto);
      await nuova.entra(invito);
      await nuova.archivio.salva('libri', creaLibro({ titolo: `Di ${id}` }, id));
      await nuova.servizio.sincronizza();
      expect(nuova.stato).toMatchObject({ errore: null, io: id, conteggi: { daInviare: 0 } });
    }
    expect(libriSuGitHub()).toHaveLength(2);
  });

  it('chi amministra può farlo come prima cosa dopo l’aggiornamento', async () => {
    finto.trasloca();
    const dopo = await aggiornato(anna);
    await dopo.servizio.invita('Marco');
    expect(finto.file).toHaveProperty(['utenti/marco.json']);
  });

  it('se il ramo non è quello giusto nessuna azione scrive, e l’archivio resta com’è', async () => {
    const { id } = await anna.servizio.invita('Marco');
    const circolo = finto.file['circolo.json'] ?? '';
    const usciti = { ...JSON.parse(circolo), usciti: ['zoe'] };
    finto.scriviAMano({ 'circolo.json': JSON.stringify(usciti) });
    await anna.servizio.sincronizza();
    // Stessi file, altra cronologia: il file del circolo c'è, ma non è quello di questo telefono.
    const file = finto.file;
    finto.ramo = 'main';
    finto.scriviAMano(file);
    const testa = finto.testa;
    const dopo = await aggiornato(anna);
    await dopo.servizio.sincronizza();
    expect(dopo.stato.errore).toMatchObject({ motivo: 'altro-ramo' });

    const prima = await tutto(dopo);
    const { servizio } = dopo;
    const azioni = [
      () => servizio.invita('Lia'),
      () => servizio.riammetti('zoe'),
      () => servizio.annullaInvito(id),
      () => servizio.rinnovaChiave(chiave('c'), '2028-12-01'),
      () => servizio.impostaChiave(chiave('d'), '2028-12-01', { nuova: true }),
      () => servizio.rimuovi(id, chiave('e'), '2028-12-01'),
    ];
    for (const azione of azioni) {
      await expect(azione()).rejects.toThrow(new ErroreSync('altro-ramo').message);
    }
    expect(finto.testa).toBe(testa);
    expect(scritture().filter((r) => /trees|commits|refs/.test(r))).toEqual([]);
    expect(await tutto(dopo)).toEqual(prima);
  });
});
