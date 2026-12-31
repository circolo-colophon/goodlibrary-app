import { beforeEach, describe, expect, it } from 'vitest';
import { creaLettura, creaLibro, modificaLettura, modificaLibro } from '../dominio/crea';
import { PESO_MASSIMO_COPERTINA } from '../dominio/jpeg';
import { SOGLIA } from './allarme';
import { Dispositivo, profiliDiPrima } from './dispositivoDiProva';
import { GitHubFinto } from './githubFinto';

// Chi ha la chiave del circolo cancella o riscrive tutto: i miei libri non devono sparire da qui
// senza che io lo sappia.

const jpeg = (n: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, n, 0xff, 0xd9])]);
const TITOLI = ['Il faro di carta', 'Quello che resta', 'Mare interno', 'La salita', 'Sette porte'];

let finto: GitHubFinto;
let telefono: Dispositivo;
let computer: Dispositivo;
let libri: ReturnType<typeof creaLibro>[];
let letture: ReturnType<typeof creaLettura>[];
/** Com'era il circolo prima. */
let prima: { file: Record<string, string>; testa: string };

const FERMO = { motivo: 'cancellazioni' };
const miei = (tipo = '') =>
  Object.keys(finto.file).filter(
    (percorso) => /^(libri|letture|copertine)\//.test(percorso) && percorso.startsWith(tipo),
  );
/** Un altro, con la stessa chiave, cancella i file dal sito. */
const cancellano = (percorsi: string[]) =>
  finto.scriviAMano(Object.fromEntries(percorsi.map((percorso) => [percorso, null])));
const quanti = async (d: Dispositivo) => (await d.visibili.tutto()).libri.length;
const copertine = async (d: Dispositivo) =>
  (await Promise.all(libri.map(({ id }) => d.archivio.leggiCopertina(id)))).filter(Boolean).length;
/** Tutto ciò che c'è sul dispositivo, riga per riga, tranne la domanda stessa. */
const righe = (d: Dispositivo) =>
  d.deposito.transazione('lettura', async (t) => ({
    dati: [
      await t.libri.tutte(),
      await t.letture.tutte(),
      await t.utenti.tutte(),
      await t.copertine.tutte(),
    ],
    meta: (await t.meta.tutte()).filter(({ id }) => id !== 'allarme'),
  }));
/** Si ferma, chiede, e non ha toccato né l'archivio né GitHub. */
async function siFerma(d: Dispositivo) {
  const [com, testa] = [await righe(d), finto.testa];
  await expect(d.sincronizza()).rejects.toMatchObject(FERMO);
  expect(await righe(d)).toEqual(com);
  expect(finto.testa).toBe(testa);
  return d.locale.allarme();
}

beforeEach(async () => {
  finto = new GitHubFinto();
  finto.scriviAMano(profiliDiPrima('anna', 'bea'));
  telefono = new Dispositivo(finto, 'anna');
  computer = new Dispositivo(finto, 'anna');
  libri = TITOLI.map((titolo) => creaLibro({ titolo, copertina: true }, 'anna'));
  letture = libri.map(({ id }) =>
    creaLettura({ libroId: id, utente: 'anna', stato: 'letto', recensione: 'Bello.' }),
  );
  for (const [i, libro] of libri.entries()) {
    await telefono.archivio.salva('libri', libro);
    await telefono.archivio.salvaCopertina(libro.id, jpeg(i));
    await telefono.archivio.salva('letture', letture[i] as (typeof letture)[number]);
  }
  await telefono.sincronizza();
  await computer.sincronizza();
  prima = { file: finto.file, testa: finto.testa };
});

describe('file cancellati da altri', () => {
  it('si ferma prima di toccare l’archivio e dice quanti libri sono', async () => {
    cancellano(miei());
    const allarme = await siFerma(telefono);
    expect(allarme).toMatchObject({ riscritta: false, toccati: [], scelta: 'chiedi' });
    expect(allarme?.libri.sort()).toEqual(libri.map(({ id }) => id).sort());
    // Riprovando non cambia nulla, e non passa.
    await siFerma(telefono);
  });

  it('«non sono stato io»: resta tutto qui, e non parte nulla da solo', async () => {
    cancellano(miei());
    await siFerma(telefono);
    await telefono.rispondi('tieni');
    await telefono.archivio.salva('libri', creaLibro({ titolo: 'Aggiunto dopo' }, 'anna'));
    for (let giro = 0; giro < 3; giro++) {
      expect((await siFerma(telefono))?.scelta).toBe('tieni');
    }
    expect(miei()).toEqual([]);
    expect(await quanti(telefono)).toBe(6);
    expect(await copertine(telefono)).toBe(5);
    expect((await telefono.archivio.elenca('letture')).dati).toHaveLength(5);
  });

  it('poi si rimette tutto nel circolo, uguale a prima, e l’altro dispositivo è in pari', async () => {
    cancellano([...miei(), 'utenti/anna.json']);
    await siFerma(computer);
    await siFerma(telefono);
    await telefono.rispondi('rimetti');
    await telefono.sincronizza();
    expect(finto.file).toEqual(prima.file);
    expect(await telefono.locale.allarme()).toBeNull();
    expect(await telefono.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
    await computer.sincronizza();
    expect(await computer.locale.allarme()).toBeNull();
    expect(await quanti(computer)).toBe(5);
    expect(finto.file).toEqual(prima.file);
  });

  it('se tornano da sé si riparte, ma non se ne manca anche uno solo', async () => {
    cancellano(miei());
    await siFerma(telefono);
    const manca = `libri/${libri[0]?.id}.json`;
    finto.scriviAMano({ ...prima.file, [manca]: null });
    expect((await siFerma(telefono))?.libri).toHaveLength(1);
    finto.scriviAMano({ [manca]: prima.file[manca] ?? null });
    await telefono.sincronizza();
    expect(await telefono.locale.allarme()).toBeNull();
    expect(await quanti(telefono)).toBe(5);
  });

  it('conta anche chi perde solo le letture o la copertina', async () => {
    // Quattro libri diversi: scelti a caso potevano essere due soli, meno della soglia.
    const scelti = [...letture.slice(0, 2), ...libri.slice(3, 5)].map(({ id }) => id);
    cancellano(
      [...miei('letture/'), ...miei('copertine/')].filter((percorso) =>
        scelti.some((id) => percorso.includes(id)),
      ),
    );
    const allarme = await siFerma(telefono);
    expect(allarme?.libri).toEqual([]);
    expect(allarme?.toccati).toHaveLength(4);
  });

  it('chiede anche se nel profilo c’è il segno di una libreria cancellata', async () => {
    const profilo = JSON.parse(prima.file['utenti/anna.json'] as string);
    cancellano(miei());
    finto.scriviAMano({
      'utenti/anna.json': `${JSON.stringify({ ...profilo, svuotata: ['12345678'] }, null, 2)}\n`,
    });
    await siFerma(telefono);
    await telefono.rispondi('rimetti');
    await telefono.sincronizza();
    expect(await telefono.locale.sospesi()).toEqual([]);
    expect(await quanti(telefono)).toBe(5);
    expect(miei('libri/')).toHaveLength(5);
    // E il segno finto non fa danni nemmeno dopo.
    await computer.sincronizza();
    await telefono.sincronizza();
    expect(await quanti(computer)).toBe(5);
  });

  it('un libro non passa a un’altra persona cambiandogli nome', async () => {
    finto.scriviAMano(
      Object.fromEntries(
        miei('libri/').map((p) => [p, (prima.file[p] as string).replaceAll('"anna"', '"bea"')]),
      ),
    );
    await telefono.sincronizza();
    const { libri: visti } = await telefono.visibili.tutto();
    expect(visti.map(({ creatoDa }) => creatoDa)).toEqual(Array(5).fill('anna'));
    expect((await telefono.locale.stato())?.scarti).toHaveLength(5);
  });

  it('i libri degli altri non fanno scattare nulla', async () => {
    const bea = new Dispositivo(finto, 'bea');
    for (const titolo of TITOLI) await bea.archivio.salva('libri', creaLibro({ titolo }, 'bea'));
    await bea.sincronizza();
    await telefono.sincronizza();
    expect(await quanti(telefono)).toBe(10);
    await bea.archivio.cancellaLibreria();
    await bea.sincronizza();
    await telefono.sincronizza();
    expect(await quanti(telefono)).toBe(5);
  });
});

describe('cancellazione voluta da un altro mio dispositivo', () => {
  it('uno o due libri spariscono senza domande', async () => {
    for (const { id } of libri.slice(0, SOGLIA - 1)) await computer.archivio.cancellaLibro(id);
    await computer.sincronizza();
    await telefono.sincronizza();
    expect(await quanti(telefono)).toBe(5 - (SOGLIA - 1));
    expect(await telefono.locale.allarme()).toBeNull();
  });

  it('su questo dispositivo cancellarne quanti si vuole non chiede nulla', async () => {
    await telefono.archivio.cancellaLibreria();
    await telefono.sincronizza();
    await telefono.sincronizza();
    expect(miei()).toEqual([]);
  });

  it('tutta la libreria: con «sono stato io» sparisce anche qui, una domanda sola', async () => {
    await computer.archivio.cancellaLibreria();
    await computer.sincronizza();
    await siFerma(telefono);
    await telefono.rispondi('toglili');
    await telefono.sincronizza();
    expect(await quanti(telefono)).toBe(0);
    expect(await telefono.locale.allarme()).toBeNull();
    await telefono.sincronizza();
    expect(miei()).toEqual([]);
  });

  it('il sì vale solo per i libri che si sono visti', async () => {
    cancellano(
      miei().filter(
        (p) => libri.slice(0, 3).some(({ id }) => p.includes(id)) || p.startsWith('letture/'),
      ),
    );
    await siFerma(telefono);
    await telefono.rispondi('toglili');
    const altri = Array.from({ length: 3 }, (_, i) => creaLibro({ titolo: `Altro ${i}` }, 'anna'));
    // Prima del giro dopo ne spariscono altri tre, che qui c'erano da poco.
    const nuovo = new Dispositivo(finto, 'anna');
    await nuovo.sincronizza();
    for (const libro of altri) await nuovo.archivio.salva('libri', libro);
    await nuovo.sincronizza();
    await telefono.sincronizza();
    expect(await quanti(telefono)).toBe(5);
    cancellano(altri.map(({ id }) => `libri/${id}.json`));
    expect((await siFerma(telefono))?.libri).toHaveLength(3);
  });
});

describe('cronologia riscritta', () => {
  it('il ramo riportato indietro: si ferma anche se non sparirebbe nulla', async () => {
    finto.scriviAMano({ 'note.txt': 'altro' });
    await telefono.sincronizza();
    finto.riscrivi(prima.testa);
    expect(await siFerma(telefono)).toMatchObject({ riscritta: true, libri: [], toccati: [] });
    await telefono.rispondi('toglili');
    await telefono.sincronizza();
    expect(await quanti(telefono)).toBe(5);
    // La risposta vale anche per chi continua da lì.
    finto.scriviAMano({ 'note.txt': 'di nuovo' });
    await telefono.sincronizza();
  });

  it('le modifiche più recenti di qui non si perdono, rimettendole', async () => {
    const [libro, lettura] = [libri[0] as (typeof libri)[0], letture[1] as (typeof letture)[0]];
    const dopo = new Date(Date.now() + 60_000);
    const cambiato = modificaLibro(libro, { titolo: 'Titolo corretto' }, 'anna', dopo);
    await telefono.archivio.cambiaCopertina(cambiato, jpeg(99));
    await telefono.archivio.salva('letture', modificaLettura(lettura, { voto: 5 }, dopo));
    await telefono.sincronizza();
    const ultima = finto.file;
    finto.riscrivi(prima.testa);
    expect((await siFerma(telefono))?.toccati).toHaveLength(2);
    await telefono.rispondi('rimetti');
    await telefono.sincronizza();
    expect(finto.file).toEqual(ultima);
    expect((await telefono.conteggi()).conflitti).toBe(0);
  });

  it('il ramo cancellato ferma tutto; ricreato vuoto, chiede', async () => {
    finto.rami.delete(finto.ramo);
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'ramo-mancante' });
    expect(await quanti(telefono)).toBe(5);
    finto.daZero({ 'README.md': 'nuovo' });
    finto.faiPulizia();
    const allarme = await siFerma(telefono);
    expect(allarme).toMatchObject({ riscritta: true });
    expect(allarme?.libri).toHaveLength(5);
    await telefono.rispondi('rimetti');
    await telefono.sincronizza();
    for (const percorso of Object.keys(prima.file)) {
      // Bea non c'è: il suo profilo lo può rimettere solo lei.
      if (/^(libri|letture|copertine|utenti\/anna)/.test(percorso)) {
        expect(finto.file[percorso], percorso).toEqual(prima.file[percorso]);
      }
    }
  });

  it('ricreato com’era, non c’è nulla da chiedere', async () => {
    finto.rami.delete(finto.ramo);
    await expect(telefono.sincronizza()).rejects.toMatchObject({ motivo: 'ramo-mancante' });
    finto.riscrivi(prima.testa);
    await telefono.sincronizza();
    expect(await telefono.locale.allarme()).toBeNull();
  });
});

describe('copertine che sono solo su GitHub', () => {
  it('il computer non le ha mai aperte: cancellati i file, si recuperano ancora', async () => {
    expect(await copertine(computer)).toBe(0);
    cancellano(miei());
    expect((await siFerma(computer))?.copertineMancanti).toBe(5);
    await computer.rispondi('rimetti');
    await computer.sincronizza();
    expect(await copertine(computer)).toBe(5);
    expect(finto.file).toEqual(prima.file);
  });

  it('se la cronologia è riscritta e GitHub ha fatto pulizia sono perse, ma il resto parte', async () => {
    finto.daZero({ 'README.md': 'nuovo' });
    finto.faiPulizia();
    await siFerma(computer);
    await computer.rispondi('rimetti');
    await computer.sincronizza();
    expect(miei('libri/')).toHaveLength(5);
    expect(miei('letture/')).toHaveLength(5);
    expect(miei('copertine/')).toEqual([]);
    expect((await computer.visibili.tutto()).libri.some(({ copertina }) => copertina)).toBe(false);
    expect(await computer.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });
});

describe('modifiche non inviate', () => {
  const modifica = async () => {
    const [uno, due] = libri as [(typeof libri)[0], (typeof libri)[0]];
    await telefono.archivio.salva('libri', modificaLibro(uno, { pagine: 9 }, 'anna'));
    await telefono.archivio.salvaCopertina(due.id, jpeg(77));
    await telefono.archivio.salva(
      'letture',
      creaLettura({ libroId: due.id, utente: 'anna', stato: 'letto' }),
    );
    await telefono.archivio.salva('libri', creaLibro({ titolo: 'Mai partito' }, 'anna'));
  };

  it('restano, e partono con il resto se si rimette tutto', async () => {
    await modifica();
    cancellano(miei());
    await siFerma(telefono);
    await telefono.rispondi('rimetti');
    await telefono.sincronizza();
    expect(miei('libri/')).toHaveLength(6);
    expect(miei('letture/')).toHaveLength(6);
    expect(finto.file[`libri/${libri[0]?.id}.json`]).toContain('"pagine": 9');
    expect(finto.byte(`copertine/${libri[1]?.id}.jpg`)?.[6]).toBe(77);
    expect(await telefono.conteggi()).toEqual({ daInviare: 0, conflitti: 0, soloQui: 0 });
  });

  it('con «sono stato io» per quelle si chiede ancora, e non si ripete la domanda di prima', async () => {
    await modifica();
    cancellano(miei());
    await siFerma(telefono);
    await telefono.rispondi('toglili');
    await telefono.sincronizza();
    expect((await telefono.conteggi()).conflitti).toBeGreaterThan(0);
    expect(await telefono.titolo(libri[0]?.id ?? '')).toBe(TITOLI[0]);
    finto.scriviAMano({ 'note.txt': 'altro' });
    await telefono.sincronizza();
    expect(await telefono.locale.allarme()).toBeNull();
  });

  it('la rete può cadere in ogni punto mentre si rimettono i libri', async () => {
    for (let punto = 0; punto < 40; punto++) {
      cancellano(miei());
      await siFerma(telefono);
      await telefono.rispondi('rimetti');
      let fatte = 0;
      telefono.rete = async (richiesta) => {
        if (fatte++ >= punto) throw new TypeError('Failed to fetch');
        return finto.fetch(richiesta);
      };
      const finita = await telefono.sincronizza().then(
        () => true,
        () => false,
      );
      telefono.rete = finto.fetch;
      await telefono.sincronizza();
      expect(finto.file).toEqual(prima.file);
      expect(await quanti(telefono)).toBe(5);
      if (finita) return;
    }
    throw new Error('non finisce mai');
  });
});

describe('file enormi messi da chi ha la chiave', () => {
  it('una copertina troppo pesante non sostituisce quella che c’è, e non si propone ad altri', async () => {
    const [mia, altra] = [libri[0]?.id, libri[1]?.id];
    const enorme = new Uint8Array(PESO_MASSIMO_COPERTINA + 1);
    finto.scriviAMano({ [`copertine/${mia}.jpg`]: enorme });
    await telefono.sincronizza();
    expect(await copertine(telefono)).toBe(5);
    expect((await telefono.locale.stato())?.scarti).toMatchObject([
      { percorso: `copertine/${mia}.jpg`, motivo: 'Copertina troppo pesante.' },
    ]);
    const nuovo = new Dispositivo(finto, 'bea');
    await nuovo.sincronizza();
    expect(await nuovo.locale.copertinaMancante(mia ?? '')).toBeNull();
    expect(await nuovo.locale.copertinaMancante(altra ?? '')).not.toBeNull();
  });

  it('un titolo o una recensione lunghissimi si saltano, il resto si aggiorna', async () => {
    const lungo = 'a'.repeat(900_000);
    const [uno, due] = libri as [(typeof libri)[0], (typeof libri)[0]];
    const sua = letture[0] as (typeof letture)[0];
    finto.scriviAMano({
      [`libri/${uno.id}.json`]: JSON.stringify({ ...uno, titolo: lungo }),
      [`letture/anna/${sua.id}.json`]: JSON.stringify({ ...sua, recensione: lungo }),
      [`libri/${due.id}.json`]: JSON.stringify({ ...due, pagine: 12 }),
    });
    await telefono.sincronizza();
    expect(await telefono.titolo(uno.id)).toBe(uno.titolo);
    expect((await telefono.archivio.leggi('letture', sua.id))?.recensione).toBe('Bello.');
    expect((await telefono.archivio.leggi('libri', due.id))?.pagine).toBe(12);
    expect((await telefono.locale.stato())?.scarti).toHaveLength(2);
  });
});
