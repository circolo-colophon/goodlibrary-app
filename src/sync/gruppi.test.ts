import { beforeEach, describe, expect, it, vi } from 'vitest';
import { creaLibro } from '../dominio/crea';
import { leggi, scriviJson } from '../dominio/formato';
import { descrivi } from '../ui/IndicatoreSync';
import { oraDi } from '../ui/ora';
import { circoloInventato, personaInventata } from './circoloInventato';
import { Dispositivo } from './dispositivoDiProva';
import { GitHubFinto } from './githubFinto';
import { RISERVA, SOGLIA_GRUPPI } from './gruppi';
import { scriviInvito } from './invito';
import { Telefono } from './telefonoDiProva';

vi.mock('../ui/dati', () => ({ useSync: () => {} }));

let finto: GitHubFinto;
beforeEach(() => {
  finto = new GitHubFinto();
});

const quante = (inizio: string) => finto.richieste.filter((r) => r.startsWith(inizio)).length;
const aGruppi = () => quante('POST /graphql');
const unoPerUno = () => quante('GET /git/blobs/');
/** Libri, letture, citazioni e profili del ramo, come li scrive l'app. */
const nelRamo = () =>
  Object.fromEntries(
    Object.entries(finto.file).filter(([nome]) => /^(libri|letture|citazioni|utenti)\//.test(nome)),
  );
/** Ciò che c'è sul dispositivo è ciò che c'è nel ramo, byte per byte. */
const tuttoUguale = async (d: Dispositivo) => expect(await d.contenuto()).toEqual(nelRamo());
const risposta = (stato: number, corpo: unknown = {}, headers: Record<string, string> = {}) =>
  new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), {
    status: stato,
    headers,
  });
/** GraphQL risponde così, il resto funziona. */
const graphqlRisponde = (come: (volta: number) => Response | null) => {
  let volta = 0;
  finto.intercetta = (_, percorso) => (percorso === '/graphql' ? come(++volta) : null);
};
const fraUnOra = () => Math.floor(Date.now() / 1000) + 3_600;
const limiti = (core: number, graphql: number) => ({ core, graphql, azzeramento: fraUnOra() });
const motivo = (lavoro: Promise<unknown>) =>
  lavoro.then(
    () => 'riuscito',
    (errore) => errore.motivo ?? errore,
  );
/** 60 libri, 60 letture e 3 profili: 123 file, due gruppi. */
const MEDIO = circoloInventato({ persone: 3, libri: 60 });
const FILE_MEDIO = 123;
const invito = (segno = 'x') =>
  scriviInvito({
    token: finto.invita({ login: 'circolo-bot' }, segno),
    id: 'nina',
    nome: 'Nina',
    gestore: null,
  });

describe('un circolo di 30 persone e 3.300 libri', () => {
  const GRANDE = circoloInventato();

  it('chi entra con un invito fa meno di 100 richieste', async () => {
    finto.scriviAMano(GRANDE);
    const nina = new Telefono(finto);
    await nina.entra(invito());
    expect(nina.stato).toMatchObject({ errore: null, pausa: null, scarti: [] });
    expect(finto.richieste.length).toBeLessThan(100);
    expect(aGruppi()).toBe(67);
    expect(unoPerUno()).toBe(0);
    expect((await nina.archivio.elenca('libri')).dati).toHaveLength(3_300);
    expect((await nina.archivio.elenca('letture')).dati).toHaveLength(3_300);
    expect(Object.keys(finto.file)).toContain('utenti/nina.json');
  });

  it('un dispositivo nuovo di chi c’è già riceve tutto, identico', async () => {
    finto.scriviAMano(GRANDE);
    const altro = new Dispositivo(finto, personaInventata(0));
    await altro.sincronizza();
    expect(finto.richieste.length).toBeLessThan(100);
    await tuttoUguale(altro);
    expect(await altro.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });

  it('dieci persone salvano nello stesso momento: non si perde nulla', async () => {
    // Provato anche con 3.300 libri: cambia solo quanto dura.
    finto.scriviAMano(circoloInventato({ libri: 330 }));
    const dieci = Array.from({ length: 10 }, (_, n) => new Dispositivo(finto, personaInventata(n)));
    await Promise.all(dieci.map((d) => d.sincronizza()));
    const nuovi = dieci.map(({ login }, n) => creaLibro({ titolo: `Nuovo ${n}` }, login));
    for (const [n, d] of dieci.entries()) await d.archivio.salva('libri', nuovi[n] as never);

    const esiti = await Promise.all(dieci.map((d) => motivo(d.sincronizza())));
    // Chi trova sempre qualcuno davanti si arrende senza perdere nulla, e riprova più tardi.
    expect(esiti.every((esito) => esito === 'riuscito' || esito === 'occupato')).toBe(true);
    for (const d of dieci) await d.sincronizza();
    for (const d of dieci) await d.sincronizza();
    expect(Object.keys(finto.file).filter((nome) => nome.startsWith('libri/'))).toHaveLength(340);
    for (const { id } of nuovi) expect(finto.file).toHaveProperty([`libri/${id}.json`]);
    for (const d of dieci) {
      expect(await d.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    }
    await tuttoUguale(dieci[0] as Dispositivo);
    await tuttoUguale(dieci[9] as Dispositivo);
  });
});

describe('quando si chiede a gruppi', () => {
  const conLibri = (libri: number) =>
    finto.scriviAMano(
      Object.fromEntries(
        Object.entries(circoloInventato({ persone: 1, libri })).filter(
          ([nome]) => !nome.startsWith('letture/'),
        ),
      ),
    );

  it('fino a 20 file una richiesta per ognuno, da 21 in su a gruppi', async () => {
    conLibri(SOGLIA_GRUPPI - 1);
    await new Dispositivo(finto, 'nina').sincronizza();
    expect([aGruppi(), unoPerUno()]).toEqual([0, SOGLIA_GRUPPI]);
    conLibri(SOGLIA_GRUPPI);
    finto.richieste.length = 0;
    await new Dispositivo(finto, 'ugo').sincronizza();
    // Un libro in più, e il profilo che Nina ha creato entrando.
    expect([aGruppi(), unoPerUno()]).toEqual([1, 0]);
  });

  it('le copertine non si scaricano, e l’avanzamento arriva in fondo', async () => {
    const copertina = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 1, 0xff, 0xd9]);
    finto.scriviAMano(circoloInventato({ persone: 3, libri: 60, copertina }));
    const passi: { fatti: number; totali: number }[] = [];
    await new Dispositivo(finto, 'nina').sincronizza((passo) => passi.push(passo));
    expect([aGruppi(), unoPerUno()]).toEqual([2, 0]);
    expect(passi).toEqual([0, 100, FILE_MEDIO].map((fatti) => ({ fatti, totali: FILE_MEDIO })));
  });
});

describe('nessun dato sbagliato', () => {
  it('ciò che manca, è troncato, è binario o non coincide si riscarica come sempre', async () => {
    finto.scriviAMano(MEDIO);
    const guasti = new Set<string>();
    finto.ritocca = (sha, voce) => {
      const n = guasti.size;
      if (n >= 6) return voce;
      guasti.add(sha);
      if (n === 0) return null;
      if (n === 1) return { ...voce, isTruncated: true };
      if (n === 2) return { ...voce, isBinary: true, text: null };
      if (n === 3) return { ...voce, text: voce.text?.replace('inventato', 'inventata') ?? null };
      if (n === 4) return { ...voce, text: '' };
      // Ancora un JSON valido, con il solo a capo finale in meno.
      return { ...voce, text: voce.text?.trimEnd() ?? null };
    };
    const nina = new Dispositivo(finto, 'nina');
    await nina.sincronizza();
    expect(aGruppi()).toBe(2);
    const riscaricati = finto.richieste.flatMap((r) => r.split('GET /git/blobs/')[1] ?? []);
    expect(new Set(riscaricati)).toEqual(guasti);
    expect(riscaricati).toHaveLength(6);
    await tuttoUguale(nina);
  });

  it('file rovinati in mezzo a un gruppo si elencano, e gli altri arrivano', async () => {
    const [primo = '', secondo = '', terzo = '', quarto = ''] = Object.keys(MEDIO).filter((nome) =>
      nome.startsWith('libri/'),
    );
    finto.scriviAMano({
      ...MEDIO,
      [primo]: '{ non è JSON',
      [secondo]: new Uint8Array([0x7b, 0x22, 0xe8, 0x22, 0x7d]),
      [terzo]: new Uint8Array([0xff, 0xd8, 0, 1]),
      // Con il segno che alcuni programmi mettono all'inizio, e gli a capo di Windows, è valido.
      [quarto]: `\ufeff${String(MEDIO[quarto]).replaceAll('\n', '\r\n')}`,
    });
    const nina = new Dispositivo(finto, 'nina');
    await nina.sincronizza();
    expect((await nina.locale.stato())?.scarti.map(({ percorso }) => percorso)).toEqual(
      [primo, secondo, terzo].sort(),
    );
    const presenti = Object.keys(await nina.contenuto());
    expect(presenti).toHaveLength(FILE_MEDIO - 3 + 1);
    expect(presenti).toContain(quarto);
  });

  it('un file lunghissimo si chiede da solo, e quelli pesanti in gruppi più piccoli', async () => {
    const lettura = (i: number) => {
      const nome = Object.keys(MEDIO).filter((uno) => uno.startsWith('letture/'))[i] ?? '';
      return { nome, dati: leggi('letture', JSON.parse(String(MEDIO[nome]))) };
    };
    const conTesto = (i: number, recensione: string, altro = {}) => {
      const { nome, dati } = lettura(i);
      return { [nome]: scriviJson('letture', { ...dati, recensione, ...altro }) };
    };
    finto.scriviAMano({
      ...MEDIO,
      // Un campo che questa versione non conosce può essere lungo quanto si vuole.
      ...conTesto(0, '', { nuovo: 'è'.repeat(300_000) }),
      ...Object.assign({}, ...[1, 2, 3, 4, 5, 6].map((i) => conTesto(i, 'è'.repeat(95_000)))),
    });
    const nina = new Dispositivo(finto, 'nina');
    await nina.sincronizza();
    expect(unoPerUno()).toBe(1);
    expect(aGruppi()).toBeGreaterThan(2);
    await tuttoUguale(nina);
  });
});

describe('se GraphQL non va', () => {
  it.each<[string, () => Response]>([
    ['non c’è', () => risposta(404, { message: 'Not Found' })],
    ['rifiuta la chiave', () => risposta(403, { message: 'Resource not accessible' })],
    ['dà sempre errore', () => risposta(502)],
    ['risponde altro', () => risposta(200, '<html>')],
    ['dice che la domanda è sbagliata', () => risposta(200, { errors: [{ message: 'Parse' }] })],
    ['non vede la repository', () => risposta(200, { data: { repository: null } })],
    ['risponde senza nessun testo', () => risposta(200, { data: { repository: {} } })],
  ])('%s: tutto arriva un file per volta', async (_, come) => {
    finto.scriviAMano(MEDIO);
    graphqlRisponde(come);
    const nina = new Dispositivo(finto, 'nina');
    await nina.sincronizza();
    expect(aGruppi()).toBeLessThanOrEqual(3);
    expect(unoPerUno()).toBe(FILE_MEDIO);
    await tuttoUguale(nina);
  });

  it('non risponde affatto: tutto arriva un file per volta', async () => {
    finto.scriviAMano(MEDIO);
    const nina = new Dispositivo(finto, 'nina');
    nina.rete = (r) =>
      r.url.endsWith('/graphql') ? Promise.reject(new TypeError('rete')) : finto.fetch(r);
    await nina.sincronizza();
    expect(unoPerUno()).toBe(FILE_MEDIO);
    await tuttoUguale(nina);
  });

  it('smette a metà: il resto arriva un file per volta', async () => {
    finto.scriviAMano(MEDIO);
    graphqlRisponde((volta) => (volta === 1 ? null : risposta(404)));
    const nina = new Dispositivo(finto, 'nina');
    await nina.sincronizza();
    expect(unoPerUno()).toBe(FILE_MEDIO - 100);
    await tuttoUguale(nina);
  });

  it('troppi file insieme: il gruppo si dimezza', async () => {
    finto.scriviAMano(MEDIO);
    const gruppi: number[] = [];
    const nina = new Dispositivo(finto, 'nina');
    nina.rete = async (richiesta) => {
      if (!richiesta.url.endsWith('/graphql')) return finto.fetch(richiesta);
      const quanti = (await richiesta.clone().text()).split('object(').length - 1;
      gruppi.push(quanti);
      return quanti > 50 ? risposta(504) : finto.fetch(richiesta);
    };
    await nina.sincronizza();
    expect(gruppi).toEqual([100, 50, 50, 23]);
    expect(unoPerUno()).toBe(0);
    await tuttoUguale(nina);
  });

  it('ne dà solo una parte perché erano troppi: gli altri da soli, poi gruppi più piccoli', async () => {
    finto.scriviAMano(MEDIO);
    const gruppi: number[] = [];
    const nina = new Dispositivo(finto, 'nina');
    nina.rete = async (richiesta) => {
      const esito = await finto.fetch(richiesta.clone());
      if (!richiesta.url.endsWith('/graphql')) return esito;
      const { data } = (await esito.json()) as { data: { repository: Record<string, unknown> } };
      const voci = Object.entries(data.repository);
      gruppi.push(voci.length);
      if (voci.length <= 50) return risposta(200, { data });
      const repository = Object.fromEntries(voci.map(([n, v], i) => [n, i < 90 ? v : null]));
      const errors = [{ type: 'RESOURCE_LIMITS_EXCEEDED', message: 'Resource limits' }];
      return risposta(200, { data: { repository }, errors });
    };
    await nina.sincronizza();
    expect(gruppi).toEqual([100, 23]);
    expect(unoPerUno()).toBe(10);
    await tuttoUguale(nina);
  });

  it('una risposta lenta fa dimezzare il gruppo dopo', async () => {
    finto.scriviAMano(circoloInventato({ persone: 3, libri: 120 }));
    const gruppi: number[] = [];
    const nina = new Dispositivo(finto, 'nina');
    let ora = 0;
    const orologio = vi.spyOn(performance, 'now').mockImplementation(() => ora);
    nina.rete = async (richiesta) => {
      if (richiesta.url.endsWith('/graphql')) {
        gruppi.push((await richiesta.clone().text()).split('object(').length - 1);
        ora += 9_000;
      }
      return finto.fetch(richiesta);
    };
    await nina.sincronizza();
    orologio.mockRestore();
    expect(gruppi).toEqual([100, 50, 25, 25, 25, 18]);
  });
});

describe('le richieste finiscono a metà', () => {
  it('ciò che è arrivato resta, e si riprende da lì', async () => {
    finto.scriviAMano(MEDIO);
    finto.limiti = limiti(5_000, 1);
    const nina = new Dispositivo(finto, 'nina');
    expect(await motivo(nina.sincronizza())).toBe('limite');
    expect(Object.keys(await nina.contenuto())).toHaveLength(100);
    // Ricezione non finita: nessuno può credere di conoscere il ramo, né che il resto sia cancellato.
    expect(await nina.locale.stato()).toBeNull();
    expect(unoPerUno()).toBe(0);

    finto.limiti = limiti(5_000, 5_000);
    const passi: number[] = [];
    await nina.sincronizza(({ totali }) => passi.push(totali));
    expect(passi[0]).toBe(FILE_MEDIO - 100);
    expect(aGruppi()).toBe(3);
    await tuttoUguale(nina);
  });

  it('un limite di pochi secondi si aspetta e basta', async () => {
    finto.scriviAMano(MEDIO);
    graphqlRisponde((volta) =>
      volta === 1
        ? risposta(403, { message: 'secondary rate limit' }, { 'retry-after': '5' })
        : null,
    );
    const nina = new Dispositivo(finto, 'nina');
    await nina.sincronizza();
    expect(unoPerUno()).toBe(0);
    await tuttoUguale(nina);
  });

  it('chi entra legge che i libri stanno arrivando e a che ora si riprende', async () => {
    finto.scriviAMano(MEDIO);
    const nina = new Telefono(finto);
    finto.limiti = limiti(5_000, 1);
    const ora = finto.limiti.azzeramento * 1_000;
    await nina.entra(invito());
    expect(nina.stato.errore?.motivo).toBe('limite');
    expect(Math.abs(Date.parse(nina.stato.pausa ?? '') - ora)).toBeLessThan(2_000);
    expect(descrivi(nina.stato)).toMatchObject({
      testo: expect.stringMatching(/^Riprendo alle \d\d:\d\d$/),
      tono: 'attesa',
    });
    expect((await nina.archivio.elenca('libri')).dati.length).toBeGreaterThan(0);

    // Intanto può aggiungere un libro suo, che parte alla ripresa.
    const suo = creaLibro({ titolo: 'Il primo di Nina' }, 'nina');
    await nina.archivio.salva('libri', suo);
    finto.limiti = limiti(5_000, 5_000);
    await nina.servizio.sincronizza();
    expect(nina.stato).toMatchObject({ errore: null, pausa: null });
    expect(descrivi(nina.stato).testo).toBe('Aggiornato');
    expect((await nina.archivio.elenca('libri')).dati).toHaveLength(61);
    expect(finto.file).toHaveProperty([`libri/${suo.id}.json`]);
  });

  it('chi è già entrato non vede nessuna pausa, e i suoi libri restano', async () => {
    finto.scriviAMano(MEDIO);
    const p01 = new Telefono(finto);
    await p01.servizio.collega(finto.invita({ login: 'p01' }));
    await p01.servizio.sincronizza();
    finto.scriviAMano(circoloInventato({ persone: 3, libri: 200 }));
    finto.limiti = limiti(5_000, 1);
    await p01.servizio.sincronizza();
    expect(p01.stato).toMatchObject({ errore: { motivo: 'limite' }, pausa: null });
    expect((await p01.archivio.elenca('libri')).dati.length).toBeGreaterThanOrEqual(60);
  });

  it('senza GraphQL ci si ferma prima di togliere le richieste agli altri', async () => {
    const p01 = new Dispositivo(finto, 'p01');
    finto.scriviAMano(MEDIO);
    await p01.sincronizza();
    graphqlRisponde(() => risposta(404));
    finto.limiti = limiti(RISERVA + 50, 5_000);
    const nina = new Dispositivo(finto, 'nina');
    const errore = await nina.sincronizza().catch((e) => e);
    expect(errore).toMatchObject({
      motivo: 'limite',
      riprovaDopo: finto.limiti.azzeramento * 1_000,
    });
    // Sei alla volta: qualcuna era già partita.
    expect(finto.limiti.core).toBeGreaterThan(RISERVA - 6);
    expect(Object.keys(await nina.contenuto()).length).toBeGreaterThan(30);

    // Un altro salva come sempre.
    const libro = creaLibro({ titolo: 'Intanto' }, 'p01');
    await p01.archivio.salva('libri', libro);
    await p01.sincronizza();
    expect(finto.file).toHaveProperty([`libri/${libro.id}.json`]);

    finto.limiti = limiti(5_000, 5_000);
    await nina.sincronizza();
    await tuttoUguale(nina);
  });
});

describe('un file non ricevuto non è un file cancellato', () => {
  /** Anna ha 30 libri, e un suo amico ne importa 200. */
  async function preparati() {
    finto.scriviAMano(circoloInventato({ persone: 1, libri: 30 }));
    const p01 = new Dispositivo(finto, 'p01');
    await p01.sincronizza();
    const nuovi = circoloInventato({ persone: 2, libri: 400, primo: 30 });
    const diP02 = Object.fromEntries(
      Object.entries(nuovi).filter(([, testo]) => String(testo).includes('"p02"')),
    );
    finto.scriviAMano(diP02);
    return p01;
  }
  const miei = async (d: Dispositivo) =>
    (await d.archivio.elenca('libri')).dati.filter(({ creatoDa }) => creatoDa === 'p01').length;

  it('fermandosi in ogni punto nulla sparisce, e alla fine c’è tutto', async () => {
    const p01 = await preparati();
    const prima = await p01.locale.stato();
    for (let punti = 0; punti < 5; punti++) {
      finto.limiti = limiti(5_000, punti ? 1 : 0);
      const esito = await motivo(p01.sincronizza());
      expect(await miei(p01)).toBe(30);
      if (esito === 'riuscito') break;
      expect(esito).toBe('limite');
      expect(await p01.locale.stato()).toEqual(prima);
    }
    finto.limiti = null;
    await p01.sincronizza();
    await tuttoUguale(p01);
  });

  it('se spariscono davvero molti miei libri si chiede ancora, prima di scaricare', async () => {
    const p01 = await preparati();
    const tolti = Object.keys(finto.file).filter((nome) => /^libri\/inventato-[0-4]-/.test(nome));
    finto.scriviAMano(Object.fromEntries(tolti.map((nome) => [nome, null])));
    finto.richieste.length = 0;
    expect(await motivo(p01.sincronizza())).toBe('cancellazioni');
    expect(aGruppi()).toBe(0);
    expect(await miei(p01)).toBe(30);
  });

  it('da un altro ramo non si scarica nulla', async () => {
    const p01 = await preparati();
    finto.rami.set('altro', finto.testa);
    p01.ramo = 'altro';
    finto.richieste.length = 0;
    expect(await motivo(p01.sincronizza())).toBe('altro-ramo');
    expect(aGruppi() + unoPerUno()).toBe(0);
  });
});

it('l’ora della ripresa si arrotonda al minuto dopo', () => {
  expect(oraDi(new Date(2027, 0, 2, 15, 42, 1).getTime())).toBe('15:43');
  expect(oraDi(new Date(2027, 0, 2, 15, 42, 0).getTime())).toBe('15:42');
});
