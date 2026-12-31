import { describe, expect, it } from 'vitest';
import type { Svuotata, Unione } from '../archivio/archivio';
import { confronta } from '../dominio/confronta';
import {
  creaCitazione,
  creaLettura,
  creaLibro,
  modificaLettura,
  modificaLibro,
} from '../dominio/crea';
import type { Libro } from '../dominio/schemi';
import type { ScelteUnione } from '../dominio/unisci';
import { daDecidere } from '../dominio/unisci';
import { Dispositivo, profiliDiPrima } from './dispositivoDiProva';
import { GitHubFinto } from './githubFinto';

// Sequenze casuali ma ripetibili: il seme è nel nome del test che fallisce.

/** Per cercare più a fondo: `VITE_DAL=1000 VITE_SEMI=2000 npx vitest run casuale`. */
const DAL = Number(import.meta.env.VITE_DAL ?? 1);
const SEMI = Number(import.meta.env.VITE_SEMI ?? 150);
const PASSI = 100;

/** Generatore mulberry32. */
function generatore(seme: number): () => number {
  let stato = seme;
  return () => {
    stato = (stato + 0x6d2b79f5) | 0;
    let t = Math.imul(stato ^ (stato >>> 15), 1 | stato);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function prova(seme: number) {
  const caso = generatore(seme);
  const intero = (n: number) => Math.floor(caso() * n);
  const scegli = <V>(voci: V[]): V | undefined => voci[intero(voci.length)];
  let secondi = Date.parse('2026-12-01T00:00:00Z');
  const adesso = () => {
    secondi += 1000;
    return new Date(secondi);
  };

  const finto = new GitHubFinto();
  // Anna e Bruno usavano l'app prima delle amicizie; Carla arriva dopo, e deve chiederle.
  finto.scriviAMano(profiliDiPrima('anna', 'bruno'));
  // Due dispositivi della stessa persona, uno di un amico e uno di un'altra.
  const dispositivi = ['anna', 'anna', 'bruno', 'carla'].map(
    (login) => new Dispositivo(finto, login),
  );
  let allarmi = 0;
  for (const d of dispositivi) {
    // Molte cancellazioni insieme: a volte si risponde «sono stato io», a volte si rimette tutto.
    d.risponde = async () => {
      allarmi++;
      if (caso() < 0.7) return 'toglili';
      for (const id of (await d.locale.allarme())?.libri ?? []) tenuti.add(id);
      return 'rimetti';
    };
  }
  const mai = {
    libriCancellati: new Set<string>(),
    lettureCancellate: new Set<string>(),
    citazioniCancellate: new Set<string>(),
  };
  /** Cancellati con tutta la libreria, e tornati perché qualcuno lo ha deciso. */
  const [spariti, tenuti] = [new Set<string>(), new Set<string>()];
  const svuotate = new Map<Dispositivo, Svuotata>();
  let [svuotamenti, sospesi] = [0, 0];
  const creati = {
    libri: new Set<string>(),
    letture: new Set<string>(),
    citazioni: new Set<string>(),
  };
  let conflitti = 0;
  let copie = 0;
  let unioni = 0;
  let corrette = 0;
  const unite = new Map<Dispositivo, Unione>();
  /** In quali libri è stato unito ognuno. */
  const confluiti = new Map<string, string[]>();
  let amicizie = 0;

  async function agisci(d: Dispositivo) {
    const { archivio, login } = d;
    if (caso() < 0.1) {
      const [altro, relazione] = scegli([...(await d.visibili.relazioni())]) ?? [];
      if (altro && (await d.visibili.mioProfilo())) {
        const si = caso() < 0.65;
        await archivio.decidiAmicizia(altro, si);
        const { libri, letture, citazioni } = await d.visibili.tutto();
        // Dopo un «no» i suoi libri spariscono subito.
        if (!si) expect(libri.some(({ creatoDa }) => creatoDa === altro)).toBe(false);
        if (!si) expect(letture.some(({ utente }) => utente === altro)).toBe(false);
        if (!si) expect(citazioni.some(({ utente }) => utente === altro)).toBe(false);
        if (si && relazione === 'ricevuta') amicizie++;
      }
      return;
    }
    const { libri } = await d.visibili.tutto();
    const mieiLibri = libri.filter(({ creatoDa }) => creatoDa === login);
    const libro = scegli(mieiLibri);
    const lettura = scegli(
      (await archivio.elenca('letture')).dati.filter(({ utente }) => utente === login),
    );
    const citazioni = (await archivio.elenca('citazioni')).dati.filter(
      ({ utente }) => utente === login,
    );
    const citazione = scegli(citazioni);
    if (caso() < 0.12 && libro) {
      const testo = `Passo ${intero(1000)}`;
      const dati = { libroId: libro.id, utente: login, testo, pagina: 1 + intero(300) };
      const nuova = creaCitazione(dati, adesso());
      creati.citazioni.add(nuova.id);
      await archivio.confermaCitazione(nuova, null, []);
      return;
    }
    if (caso() < 0.08 && citazione) {
      const { id, testo } = citazione;
      const pagina = 1 + intero(300);
      if (caso() < 0.6) {
        await archivio.correggiCitazione(id, { testo: `${testo}!`, pagina }, adesso());
        corrette++;
      } else {
        const tolta = await archivio.cancellaCitazione(id);
        if (caso() < 0.3) await archivio.salva('citazioni', tolta);
        else mai.citazioniCancellate.add(id);
      }
      return;
    }
    const dado = intero(100);
    const suo = scegli(libri.filter(({ creatoDa }) => creatoDa !== login));
    const gia = suo && mieiLibri.some((m) => confronta(m, suo).classe === 'stessa-edizione');
    const altro = scegli(mieiLibri);
    if (caso() < 0.02 && libro) {
      try {
        const svuotata = await archivio.cancellaLibreria();
        svuotate.set(d, svuotata);
        svuotamenti++;
        for (const { id } of svuotata.libri) {
          mai.libriCancellati.add(id);
          spariti.add(id);
          tenuti.delete(id);
        }
        for (const { id } of svuotata.letture) mai.lettureCancellate.add(id);
        for (const { id } of svuotata.citazioni) mai.citazioniCancellate.add(id);
      } catch (errore) {
        expect(String(errore)).toContain('scelte rimaste');
      }
    } else if (caso() < 0.1 && svuotate.has(d)) {
      const svuotata = svuotate.get(d) as Svuotata;
      await archivio.annullaCancellaLibreria(svuotata);
      for (const { id } of svuotata.libri) tenuti.add(id);
      svuotate.delete(d);
    } else if (caso() < 0.06 && libro && altro && libro !== altro) {
      // Anche in versi opposti sui due dispositivi, e libri che non c'entrano nulla.
      const lato = () => (caso() < 0.5 ? 'tieni' : 'togli');
      const { diversi } = daDecidere(libro, altro);
      const scelte: ScelteUnione = Object.fromEntries(diversi.map((campo) => [campo, lato()]));
      scelte.copertina = lato();
      try {
        const unione = await archivio.unisci({ tieni: libro, togli: altro }, scelte, adesso());
        confluiti.set(altro.id, [...(confluiti.get(altro.id) ?? []), libro.id]);
        unite.set(d, unione);
        unioni++;
      } catch (errore) {
        // La copertina scelta non è ancora stata scaricata.
        expect(String(errore)).toContain('Riprova quando c’è rete');
      }
    } else if (caso() < 0.04 && unite.has(d)) {
      try {
        const unione = unite.get(d) as Unione;
        await archivio.annullaUnione(unione, adesso());
        tenuti.add(unione.tolto.id);
      } catch (errore) {
        expect(String(errore)).toContain('intanto è stato cancellato');
      }
      unite.delete(d);
    } else if (dado >= 90 && suo && !gia) {
      const copia = await archivio.copiaLibro(suo.id, { stato: 'da-leggere' }, adesso());
      creati.libri.add(copia.libro.id);
      creati.letture.add(copia.lettura.id);
      copie++;
    } else if (dado < 20 || !libro) {
      const nuovo = creaLibro({ titolo: `Libro ${seme}-${intero(1000)}` }, login, adesso());
      creati.libri.add(nuovo.id);
      await archivio.salva('libri', nuovo);
      if (caso() < 0.4) await archivio.salvaCopertina(nuovo.id, jpeg(intero(200)));
    } else if (dado < 40) {
      const campi = [
        { titolo: `Titolo ${intero(5)}` },
        { editore: `Editore ${intero(3)}` },
        { pagine: 1 + intero(3) },
        { generi: ['a', 'b', 'c'].filter(() => caso() < 0.5) },
      ];
      const nuovi = scegli(campi) ?? {};
      await archivio.salva('libri', modificaLibro(libro, nuovi, login, adesso()));
    } else if (dado < 48) await archivio.salvaCopertina(libro.id, jpeg(intero(200)));
    else if (dado < 60) {
      const nuova = creaLettura({ libroId: libro.id, utente: login, stato: 'letto' }, adesso());
      creati.letture.add(nuova.id);
      await archivio.salva('letture', nuova);
    } else if (dado < 68 && lettura) {
      const campi = scegli([
        { voto: 1 + intero(4) },
        { inizio: `2026-0${1 + intero(8)}` },
        { fine: `2026-0${1 + intero(8)}` },
      ]);
      try {
        await archivio.salva('letture', modificaLettura(lettura, campi ?? {}, adesso()));
      } catch {
        // una fine prima dell'inizio: l'app la rifiuta
      }
    } else if (dado < 72 && lettura) {
      mai.lettureCancellate.add(lettura.id);
      await archivio.cancellaLettura(lettura.id);
    } else if (dado < 78) {
      const mie = (await archivio.elenca('letture')).dati.filter(
        ({ libroId, utente }) => libroId === libro.id && utente === login,
      );
      const cancellato = await archivio.cancellaLibro(libro.id);
      mai.libriCancellati.add(libro.id);
      for (const { id } of cancellato.citazioni) mai.citazioniCancellate.add(id);
      for (const { id } of mie) mai.lettureCancellate.add(id);
    } else if (dado < 82) {
      const profilo = await archivio.leggi('utenti', login);
      if (profilo) {
        await archivio.salva('utenti', { ...profilo, copie: [...profilo.copie, libro.id] });
      }
    } else if (dado < 87) await risolvi(d);
    else await conRete(d, caso() < 0.35 ? intero(25) : Number.POSITIVE_INFINITY);
  }

  /** La rete cade dopo `richieste`, a volte quando GitHub ha già eseguito l'ultima. */
  async function conRete(d: Dispositivo, richieste: number) {
    const eseguita = caso() < 0.5;
    let fatte = 0;
    d.rete = async (richiesta) => {
      if (fatte++ < richieste) return finto.fetch(richiesta);
      if (fatte === richieste + 1 && eseguita) await finto.fetch(richiesta);
      throw new TypeError('Failed to fetch');
    };
    // A volte un altro dispositivo sincronizza proprio nel mezzo.
    const lavori = [d, ...(caso() < 0.3 ? dispositivi.filter((altro) => altro !== d) : [])];
    for (const altro of lavori.slice(1)) altro.rete = finto.fetch;
    const esiti = await Promise.allSettled(lavori.map((altro) => altro.sincronizza()));
    for (const esito of esiti) {
      if (esito.status === 'rejected' && esito.reason.motivo !== 'rete') throw esito.reason;
    }
    d.rete = finto.fetch;
  }

  async function risolvi(d: Dispositivo) {
    for (const { id } of await d.locale.sospesi()) {
      const tieni = caso() < 0.5;
      sospesi++;
      if (tieni) tenuti.add(id);
      else {
        mai.libriCancellati.add(id);
        for (const { dati } of await d.archivio.voci('letture')) {
          if (dati.libroId === id) mai.lettureCancellate.add(dati.id);
        }
        for (const { dati } of await d.archivio.voci('citazioni')) {
          if (dati.libroId === id) mai.citazioniCancellate.add(dati.id);
        }
      }
      await d.archivio.decidiSospesi([id], tieni);
    }
    for (const conflitto of await d.locale.conflitti()) {
      conflitti++;
      const lato = (): 'locale' | 'remoto' => (caso() < 0.5 ? 'locale' : 'remoto');
      const { tipo, id } = conflitto;
      // Per una citazione non si chiede mai nulla.
      expect(tipo).not.toBe('citazioni');
      if (tipo === 'copertine') {
        await d.locale.risolvi(conflitto, lato(), adesso());
        continue;
      }
      const intere = conflitto.locale === null || conflitto.remoto === null;
      let scelta = lato();
      if (intere && conflitto[scelta] === null) {
        if (tipo === 'libri') mai.libriCancellati.add(id);
        if (tipo === 'letture') mai.lettureCancellate.add(id);
      } else if (intere && tipo === 'libri') tenuti.add(id);
      if (intere) {
        await d.locale.risolvi(conflitto, scelta, adesso());
        continue;
      }
      const scelte = Object.fromEntries(conflitto.campi.map(({ campo }) => [campo, lato()]));
      try {
        await d.locale.risolvi(conflitto, scelte, adesso());
      } catch {
        // combinazione di date impossibile: si prende una versione intera
        scelta = 'remoto';
        await d.locale.risolvi(conflitto, scelta, adesso());
      }
    }
  }

  for (let passo = 0; passo < PASSI; passo++) {
    const d = scegli(dispositivi);
    if (d) await agisci(d);
  }

  // Tutti tornano in rete e decidono i conflitti rimasti, finché nessuno ha più nulla da fare.
  let giri = 0;
  for (let fermi = 0; fermi < dispositivi.length; ) {
    const d = dispositivi[giri % dispositivi.length] as Dispositivo;
    const prima = finto.testa;
    await d.sincronizza();
    await risolvi(d);
    const { daInviare, conflitti: aperti } = await d.conteggi();
    fermi = finto.testa === prima && !daInviare && !aperti ? fermi + 1 : 0;
    if (++giri > 60) throw new Error('non converge');
  }

  const remoti = Object.fromEntries(
    Object.entries(finto.file).filter(([percorso]) =>
      /^(libri|letture|citazioni|utenti)\//.test(percorso),
    ),
  );
  for (const d of dispositivi) {
    expect(await d.contenuto()).toEqual(remoti);
    expect((await d.locale.stato())?.scarti).toEqual([]);
    const copertine = (await d.archivio.vociCopertine()).filter((voce) => !voce.cancellato);
    expect(copertine.map(({ id }) => `copertine/${id}.jpg`)).toEqual(
      Object.keys(finto.file).filter((percorso) => percorso.startsWith('copertine/')),
    );
  }
  // Ognuno vede i propri libri e quelli degli amici, e i due lati concordano.
  const amici = new Map<string, Set<string>>();
  for (const { login, visibili } of dispositivi) {
    const { libri, relazioni } = await visibili.tutto();
    const suoi = new Set(
      [...relazioni].filter(([, relazione]) => relazione === 'amici').map(([altro]) => altro),
    );
    expect(suoi).toEqual(amici.get(login) ?? suoi);
    amici.set(login, suoi);
    const attesi = Object.entries(remoti)
      .filter(([percorso]) => percorso.startsWith('libri/'))
      .map(([, testo]) => JSON.parse(testo) as Libro)
      .filter(({ creatoDa }) => creatoDa === login || suoi.has(creatoDa ?? ''));
    expect(libri.map(({ id }) => id).sort()).toEqual(attesi.map(({ id }) => id).sort());
  }
  for (const [login, suoi] of amici) {
    for (const altro of suoi) expect(amici.get(altro)).toContain(login);
  }
  // Un libro cancellato con tutta la libreria torna solo se qualcuno ha deciso di tenerlo.
  for (const id of spariti) {
    if (!tenuti.has(id)) expect(remoti, id).not.toHaveProperty([`libri/${id}.json`]);
  }
  // Nulla sparisce se nessuno l'ha cancellato, e ogni lettura ha ancora il suo libro.
  // Un doppione può mancare solo se c'è ancora il libro in cui è confluito, o se si è cancellato quello.
  const spiegato = (id: string, visti: string[] = []): boolean =>
    `libri/${id}.json` in remoti ||
    mai.libriCancellati.has(id) ||
    (confluiti.get(id) ?? []).some(
      (altro) => !visti.includes(altro) && spiegato(altro, [...visti, id]),
    );
  for (const id of creati.libri) expect(spiegato(id), id).toBe(true);
  const letture = (await (dispositivi[0] as Dispositivo).archivio.elenca('letture')).dati;
  const presenti = new Set(letture.map(({ id }) => id));
  for (const id of creati.letture) {
    if (!mai.lettureCancellate.has(id)) expect(presenti.has(id)).toBe(true);
  }
  for (const { libroId } of letture) expect(remoti).toHaveProperty([`libri/${libroId}.json`]);
  const { dati: citazioni } = await (dispositivi[0] as Dispositivo).archivio.elenca('citazioni');
  const copiate = new Set(citazioni.map(({ id }) => id));
  for (const id of creati.citazioni) {
    if (!mai.citazioniCancellate.has(id)) expect(copiate.has(id), id).toBe(true);
  }
  for (const { libroId } of citazioni) expect(remoti).toHaveProperty([`libri/${libroId}.json`]);
  // Nessuno ha mai scritto, nemmeno per un momento, in una libreria che non è la sua.
  const diChi = new Map<string, string | null>();
  for (const { autore, percorso, testo } of finto.scritture) {
    if (!autore) continue; // i profili messi all'inizio
    const [cartella, nome = ''] = percorso.split('/');
    if (cartella === 'libri') {
      const { id, creatoDa } = JSON.parse(testo) as Libro;
      expect(creatoDa).toBe(autore);
      diChi.set(id, creatoDa);
    } else if (cartella === 'letture' || cartella === 'citazioni') {
      expect(nome).toBe(autore);
    } else if (cartella === 'utenti') expect(nome).toBe(`${autore}.json`);
  }
  for (const { autore, percorso } of finto.scritture) {
    const id = /^copertine\/(.*)\.jpg$/.exec(percorso)?.[1];
    if (id) expect(diChi.get(id)).toBe(autore);
  }
  for (const { libroId, utente } of [...letture, ...citazioni]) {
    expect(diChi.get(libroId)).toBe(utente);
  }
  return { conflitti, copie, amicizie, unioni, corrette, svuotamenti, sospesi, allarmi };
}

const jpeg = (n: number) =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, n, 0xff, 0xd9])]);

describe('sequenze casuali su quattro dispositivi', () => {
  const fatti = {
    conflitti: 0,
    copie: 0,
    amicizie: 0,
    unioni: 0,
    corrette: 0,
    svuotamenti: 0,
    sospesi: 0,
    allarmi: 0,
  };
  for (let seme = DAL; seme < DAL + SEMI; seme++) {
    it(`convergono allo stesso stato (seme ${seme})`, async () => {
      const esito = await prova(seme);
      for (const nome of Object.keys(fatti) as (keyof typeof fatti)[]) fatti[nome] += esito[nome];
    });
  }
  it('tutto ciò che si vuole provare è capitato davvero', () => {
    expect(fatti.conflitti).toBeGreaterThan(SEMI / 3);
    expect(fatti.copie).toBeGreaterThan(SEMI / 3);
    expect(fatti.unioni).toBeGreaterThan(SEMI / 3);
    expect(fatti.corrette).toBeGreaterThan(SEMI / 3);
    expect(fatti.amicizie).toBeGreaterThan(SEMI / 15);
    expect(fatti.svuotamenti).toBeGreaterThan(SEMI / 3);
    expect(fatti.sospesi).toBeGreaterThan(SEMI / 15);
    expect(fatti.allarmi).toBeGreaterThan(SEMI / 15);
  });
});
