import { beforeEach, describe, expect, it } from 'vitest';
import {
  conCopertina,
  creaLettura,
  creaLibro,
  creaUtente,
  giaDritta,
  modificaLibro,
} from '../dominio/crea';
import { leggi } from '../dominio/formato';
import type { Dati, Libro, Tipo } from '../dominio/schemi';
import { z } from '../dominio/zod';
import { Archivio, ErroreNonTuo, REGISTRO } from './archivio';
import type { Voce } from './deposito';
import { DepositoMemoria } from './depositoMemoria';
import { COLORI, DepositoOsservato } from './depositoOsservato';
import { ACCESSO, ULTIMO_LOGIN } from './identita';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 4, 1, 2, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9]);
const JPEG_PULITO = [0xff, 0xd8, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9];

const libro = creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, 'anna');
const mia = creaLettura({ libroId: libro.id, utente: 'anna', stato: 'letto' });
const diBruno = creaLibro(
  { titolo: 'Mare interno', autori: ['Ada Moro'], copertina: true },
  'bruno',
);
const sua = creaLettura({ libroId: diBruno.id, utente: 'bruno', stato: 'letto', voto: 2 });

let deposito: DepositoMemoria;
let archivio: Archivio;
const entra = (login: string) => archivio.scriviMeta(ACCESSO, { login });
beforeEach(async () => {
  deposito = new DepositoMemoria();
  archivio = new Archivio(deposito);
  await entra('anna');
});

/** Come li mette la sincronizzazione: un libro di Bruno con copertina e lettura, e il suo profilo. */
async function arrivaDaBruno() {
  const pari = { modificato: false, cancellato: false };
  const riga = <D>(id: string, dati: D) => ({ id, dati, base: { sha: id, dati }, ...pari });
  await deposito.transazione('scrittura', async (t) => {
    await t.libri.scrivi(riga(diBruno.id, diBruno));
    await t.letture.scrivi(riga(sua.id, sua));
    await t.utenti.scrivi(riga('bruno', creaUtente('bruno', 'Bruno', [diBruno.id])));
    await t.copertine.scrivi({ id: diBruno.id, dati: null, base: { sha: 'foto' }, ...pari });
  });
}
/** Tutte le righe di Bruno, com'è nell'archivio. */
const righeDiBruno = () =>
  deposito.transazione('lettura', async (t) => [
    await t.libri.leggi(diBruno.id),
    await t.letture.leggi(sua.id),
    await t.utenti.leggi('bruno'),
    await t.copertine.leggi(diBruno.id),
  ]);

/** Come farà la sincronizzazione: segna la versione attuale come già presente su GitHub. */
async function sincronizza<T extends Tipo>(tipo: T, id: string) {
  await deposito.transazione('scrittura', async (t) => {
    const tabella = t[tipo] as unknown as {
      leggi(id: string): Promise<Voce<Dati[T]>>;
      scrivi(voce: Voce<Dati[T]>): Promise<void>;
    };
    const voce = await tabella.leggi(id);
    await tabella.scrivi({ ...voce, base: { sha: 'abc', dati: voce.dati }, modificato: false });
  });
}

const voceLibro = async () => (await archivio.voci('libri'))[0];

describe('modifiche da inviare', () => {
  it('un oggetto nuovo è da inviare e non ha base', async () => {
    await archivio.salva('libri', libro);
    expect(await archivio.leggi('libri', libro.id)).toEqual(libro);
    expect(await voceLibro()).toMatchObject({ base: null, modificato: true, cancellato: false });
  });

  it('una modifica conserva la base; annullarla la rende di nuovo pari', async () => {
    await archivio.salva('libri', libro);
    await sincronizza('libri', libro.id);
    await archivio.salva('libri', modificaLibro(libro, { titolo: 'Altro' }, 'anna'));
    expect(await voceLibro()).toMatchObject({
      modificato: true,
      base: { sha: 'abc', dati: libro },
    });
    await archivio.salva('libri', libro);
    expect(await voceLibro()).toMatchObject({ modificato: false });
  });

  it('una cancellazione resta segnata e salvare di nuovo ripristina', async () => {
    await archivio.salva('libri', libro);
    await archivio.salva('letture', mia);
    await sincronizza('letture', mia.id);
    await archivio.cancellaLettura(mia.id);
    expect(await archivio.leggi('letture', mia.id)).toBeNull();
    expect((await archivio.elenca('letture')).dati).toEqual([]);
    const [voce] = await archivio.voci('letture');
    expect(voce).toMatchObject({ cancellato: true, modificato: true, base: { sha: 'abc' } });
    await archivio.salva('letture', mia);
    expect(await archivio.leggi('letture', mia.id)).toEqual(mia);
  });
});

describe('cambiare la copertina', () => {
  const leggi = () => archivio.leggi('libri', libro.id);
  const byte = async () => (await archivio.leggiCopertina(libro.id))?.size ?? null;
  beforeEach(() => archivio.salva('libri', libro));

  it('scrive insieme libro e immagine, senza metadati', async () => {
    const con = conCopertina(libro, true, 'Bea', new Date('2027-01-05T10:00:00Z'));
    await archivio.cambiaCopertina(con, new Blob([JPEG]));
    expect(await leggi()).toMatchObject({
      copertina: true,
      copertinaDa: 'bea',
      modificatoDa: 'bea',
      modificatoIl: '2027-01-05T10:00:00Z',
    });
    expect(await byte()).toBe(JPEG_PULITO.length);

    await archivio.cambiaCopertina(conCopertina(con, false, 'anna'), null);
    expect(await leggi()).toMatchObject({ copertina: false, copertinaDa: null });
    expect(await byte()).toBeNull();

    await archivio.cambiaCopertina(con, 'precedente');
    expect(await leggi()).toMatchObject({ copertina: true, copertinaDa: 'bea' });
    expect(await byte()).toBe(JPEG_PULITO.length);
  });

  it('se l’immagine non va bene, o il libro non c’è più, non cambia nulla', async () => {
    const con = conCopertina(libro, true, 'anna');
    await expect(archivio.cambiaCopertina(con, new Blob(['png']))).rejects.toThrow('JPEG');
    expect(await leggi()).toEqual(libro);
    await archivio.cancellaLibro(libro.id);
    await expect(archivio.cambiaCopertina(con, new Blob([JPEG]))).rejects.toThrow('cancellato');
    expect(await leggi()).toBeNull();
    expect(await byte()).toBeNull();
  });

  it('più copertine si cambiano insieme, saltando quelle diverse da come si erano viste', async () => {
    const altro = creaLibro({ titolo: 'Mare', copertina: true }, 'anna');
    const terzo = creaLibro({ titolo: 'Vento', copertina: true }, 'anna');
    const [vecchia, nuova] = [
      new Blob([JPEG]),
      new Blob([new Uint8Array(JPEG_PULITO.with(6, 6))], { type: 'image/jpeg' }),
    ];
    for (const l of [altro, terzo]) await archivio.salva('libri', l);
    for (const l of [libro, altro]) await archivio.salvaCopertina(l.id, vecchia);
    await archivio.salvaCopertina(terzo.id, nuova);
    const cambi = [libro, altro, terzo].map(({ id }) => ({ id, da: vecchia, a: nuova }));
    const dritta = (l: Libro) => conCopertina(l, true, 'anna');

    const prima = await archivio.cambiaCopertine(cambi, dritta);
    expect(prima.map(({ id }) => id)).toEqual([libro.id, altro.id]);
    expect(prima[1]).toEqual(altro);
    expect(await archivio.leggiCopertina(altro.id)).toEqual(nuova);
    expect(await archivio.leggi('libri', altro.id)).toMatchObject({ copertinaDritta: true });
    expect(await archivio.leggi('libri', terzo.id)).toEqual(terzo);

    // Una sola immagine sbagliata e non cambia nulla, nemmeno le altre.
    const indietro = { id: altro.id, da: nuova, a: vecchia };
    const rotta = { id: libro.id, da: nuova, a: new Blob(['png']) };
    await expect(archivio.cambiaCopertine([indietro, rotta], dritta)).rejects.toThrow('JPEG');
    expect(await archivio.leggiCopertina(altro.id)).toEqual(nuova);
  });

  it('si sa quali copertine sono già dritte, anche nei libri di prima', () => {
    expect(giaDritta(creaLibro({ titolo: 'A', copertina: true }, 'anna'))).toBe(false);
    expect(giaDritta(conCopertina(libro, true, 'anna'))).toBe(true);
    const vecchio = { ...libro, copertina: true, copertinaDritta: null, copertinaDa: null };
    expect(giaDritta(vecchio)).toBe(false);
    expect(giaDritta({ ...vecchio, copertinaDa: 'anna' })).toBe(true);
  });
});

describe('numeri di pagina', () => {
  const [faro, mare, cancellato, cambiato, pieno] = ['A', 'B', 'C', 'D', 'E'].map((titolo) =>
    creaLibro({ titolo, isbn: '9788800000017' }, 'anna', new Date('2026-12-28T10:00:00Z')),
  ) as [Libro, Libro, Libro, Libro, Libro];
  const DOPO = new Date('2026-12-30T10:00:00Z');
  const numero = ({ id, modificatoIl }: Libro, pagine = 120) => ({ id, modificatoIl, pagine });
  const leggiLibro = ({ id }: Libro) => archivio.leggi('libri', id);
  beforeEach(async () => {
    for (const uno of [faro, mare, cancellato]) await archivio.salva('libri', uno);
    await archivio.salva('libri', modificaLibro(cambiato, { titolo: 'D nuovo' }, 'anna', DOPO));
    await archivio.salva('libri', { ...pieno, pagine: 7 });
    await archivio.cancellaLibro(cancellato.id);
    await arrivaDaBruno();
  });

  it('riempie solo i miei libri vuoti e non cambiati, e solo quel campo', async () => {
    const altrui = await righeDiBruno();
    const tutti = [faro, mare, cancellato, cambiato, pieno, diBruno];
    const esito = await archivio.riempiPagine(
      tutti.map((uno) => numero(uno)),
      DOPO,
    );
    expect(esito.fatti.map(({ prima }) => prima)).toEqual([faro, mare]);
    expect(esito.saltati).toEqual([
      { id: cancellato.id, perche: 'assente' },
      { id: cambiato.id, perche: 'cambiato' },
      { id: pieno.id, perche: 'pieno' },
      { id: diBruno.id, perche: 'assente' },
    ]);
    const scritto = { ...faro, pagine: 120, modificatoIl: '2026-12-30T10:00:00Z' };
    expect(await leggiLibro(faro)).toEqual(scritto);
    expect(await leggiLibro(cancellato)).toBeNull();
    expect((await leggiLibro(cambiato))?.pagine).toBeNull();
    expect((await leggiLibro(pieno))?.pagine).toBe(7);
    expect(await righeDiBruno()).toEqual(altrui);
  });

  it('un numero scritto a mano cambia solo le pagine, e solo di un libro mio', async () => {
    const completare = modificaLibro(faro, { daCompletare: true }, 'anna');
    await archivio.salva('libri', completare);
    await archivio.scriviPagine(faro.id, 312, DOPO);
    const scritto = { ...completare, pagine: 312, modificatoIl: '2026-12-30T10:00:00Z' };
    expect(await leggiLibro(faro)).toEqual(scritto);
    // Lo stesso numero non è una modifica.
    await archivio.scriviPagine(faro.id, 312);
    expect(await leggiLibro(faro)).toEqual(scritto);
    await archivio.scriviPagine(faro.id, null, DOPO);
    expect((await leggiLibro(faro))?.pagine).toBeNull();
    await expect(archivio.scriviPagine(faro.id, 0)).rejects.toThrow();
    await expect(archivio.scriviPagine(diBruno.id, 9)).rejects.toBeInstanceOf(ErroreNonTuo);
    await expect(archivio.scriviPagine(cancellato.id, 9)).rejects.toThrow('cancellato');
  });

  it('i generi toccati cambiano solo quelli, e solo di un libro mio', async () => {
    await archivio.salva('libri', modificaLibro(faro, { generi: ['romanzo'] }, 'anna'));
    const prima = await leggiLibro(faro);
    await archivio.cambiaGeneri(
      faro.id,
      [
        ['Romanzo', true],
        ['Storia', true],
        ['Teatro', false],
      ],
      DOPO,
    );
    const scritto = {
      ...prima,
      generi: ['romanzo', 'Storia'],
      modificatoIl: '2026-12-30T10:00:00Z',
    };
    expect(await leggiLibro(faro)).toEqual(scritto);
    // Ripetere le stesse scelte non è una modifica.
    await archivio.cambiaGeneri(faro.id, [['Storia', true]]);
    expect(await leggiLibro(faro)).toEqual(scritto);
    const gotico: [string, boolean][] = [['Gotico', true]];
    await expect(archivio.cambiaGeneri(diBruno.id, gotico)).rejects.toBeInstanceOf(ErroreNonTuo);
    await expect(archivio.cambiaGeneri(cancellato.id, gotico)).rejects.toThrow('cancellato');
  });

  it('un numero non valido non ne scrive nessuno', async () => {
    const riempi = archivio.riempiPagine([numero(faro), numero(mare, -1)]);
    await expect(riempi).rejects.toThrow();
    expect(await leggiLibro(faro)).toEqual(faro);
  });

  it('annullando tutto torna identico, e lo stesso file si può ricaricare', async () => {
    await sincronizza('libri', faro.id);
    const esito = await archivio.riempiPagine([numero(faro), numero(mare)], DOPO);
    await sincronizza('libri', mare.id);
    expect(await archivio.annullaPagine(esito)).toBe(2);
    expect(await leggiLibro(faro)).toEqual(faro);
    expect(await leggiLibro(mare)).toEqual(mare);
    // Quello mai partito non ha più nulla da inviare; quello già su GitHub sì.
    const righe = new Map((await archivio.voci('libri')).map((riga) => [riga.id, riga.modificato]));
    expect([righe.get(faro.id), righe.get(mare.id)]).toEqual([false, true]);
    expect((await archivio.riempiPagine([numero(faro)], DOPO)).fatti).toHaveLength(1);
  });

  it('annullando resta ciò che si è cambiato dopo', async () => {
    const esito = await archivio.riempiPagine(
      [faro, mare].map((uno) => numero(uno)),
      DOPO,
    );
    const [a, b] = esito.fatti.map(({ dopo }) => dopo) as [Libro, Libro];
    await archivio.salva('libri', modificaLibro(a, { titolo: 'A nuovo' }, 'anna'));
    await archivio.salva('libri', modificaLibro(b, { pagine: 121 }, 'anna'));
    expect(await archivio.annullaPagine(esito)).toBe(1);
    expect(await leggiLibro(faro)).toMatchObject({ titolo: 'A nuovo', pagine: null });
    expect(await leggiLibro(mare)).toMatchObject({ pagine: 121 });
    await entra('bruno');
    await expect(archivio.annullaPagine(esito)).rejects.toBeInstanceOf(ErroreNonTuo);
  });
});

describe('cancellazione di un libro', () => {
  beforeEach(async () => {
    await archivio.salva('libri', libro);
    await archivio.salva('letture', mia);
    await archivio.salva('utenti', creaUtente('anna', 'Anna', [libro.id]));
    await archivio.salvaCopertina(libro.id, new Blob([JPEG]));
  });

  it('cambiaNome tocca solo il nome: `copie` resta, anche se l’app non lo usa più', async () => {
    const prima = await archivio.leggi('utenti', 'anna');
    await archivio.cambiaNome('Annina');
    expect(await archivio.leggi('utenti', 'anna')).toEqual({ ...prima, nome: 'Annina' });
    expect(prima?.copie).toEqual([libro.id]);
    await expect(archivio.cambiaNome(' ')).rejects.toThrow();
    await entra('bea');
    await expect(archivio.cambiaNome('Bea')).rejects.toThrow('sincronizzazione');
  });

  it('cambiaEmblema tocca solo l’emblema, una parte per volta', async () => {
    const prima = await archivio.leggi('utenti', 'anna');
    await archivio.cambiaEmblema({ simbolo: 'volpe', colore: 'mare' });
    await archivio.cambiaEmblema({ sfondo: 'stelle' });
    const emblema = { simbolo: 'volpe', colore: 'mare', sfondo: 'stelle' };
    expect(await archivio.leggi('utenti', 'anna')).toEqual({ ...prima, emblema });
    await entra('bea');
    await expect(archivio.cambiaEmblema({ simbolo: null })).rejects.toThrow('sincronizzazione');
  });

  it('cambiaObiettivo tocca solo quell’anno; lo stesso numero non è una modifica', async () => {
    const prima = await archivio.leggi('utenti', 'anna');
    await archivio.cambiaObiettivo(2026, 24);
    await archivio.cambiaObiettivo(2027, 12);
    const obiettivi = { 2026: 24, 2027: 12 };
    expect(await archivio.leggi('utenti', 'anna')).toEqual({ ...prima, obiettivi });
    await expect(archivio.cambiaObiettivo(2027, 400)).rejects.toThrow('da 1 a 365');
    await archivio.cambiaObiettivo(2026, null);
    await archivio.cambiaObiettivo(2027, null);
    expect(await archivio.leggi('utenti', 'anna')).toEqual(prima);
    await entra('bea');
    await expect(archivio.cambiaObiettivo(2027, 1)).rejects.toThrow('sincronizzazione');
  });

  it('nella propria pagina vanno solo i propri libri', async () => {
    const prima = await archivio.leggi('utenti', 'anna');
    await archivio.scegliCinque([libro.id]);
    await archivio.cambiaExLibris({ disegno: 'timbro' });
    expect(await archivio.leggi('utenti', 'anna')).toEqual({
      ...prima,
      cinque: [libro.id],
      exlibris: { disegno: 'timbro', mostra: false },
    });
    await expect(archivio.scegliCinque(['non-esiste-aaaaaa'])).rejects.toThrow(ErroreNonTuo);
    await entra('bea');
    await expect(archivio.scegliCinque([libro.id])).rejects.toThrow(ErroreNonTuo);
  });

  it('porta con sé le proprie letture, la propria copia e la copertina', async () => {
    await archivio.cancellaLibro(libro.id);
    expect(await archivio.leggi('libri', libro.id)).toBeNull();
    expect(await archivio.leggi('letture', mia.id)).toBeNull();
    expect(await archivio.leggiCopertina(libro.id)).toBeNull();
    expect((await archivio.leggi('utenti', 'anna'))?.copie).toEqual([]);
  });

  it('si annulla per intero', async () => {
    const prima = await archivio.leggiCopertina(libro.id);
    const tolto = await archivio.cancellaLibro(libro.id);
    await expect(archivio.cancellaLibro(libro.id)).rejects.toThrow('già stato cancellato');
    await archivio.annullaCancellazione(tolto);
    expect(await archivio.leggi('libri', libro.id)).toEqual(libro);
    expect(await archivio.leggi('letture', mia.id)).toEqual(mia);
    expect((await archivio.leggi('utenti', 'anna'))?.copie).toEqual([libro.id]);
    expect(await archivio.leggiCopertina(libro.id)).toEqual(prima);
  });

  it('annullandola prima dell’invio non resta nulla da inviare', async () => {
    await sincronizza('libri', libro.id);
    await sincronizza('letture', mia.id);
    await archivio.annullaCancellazione(await archivio.cancellaLibro(libro.id));
    expect(await voceLibro()).toMatchObject({ modificato: false, cancellato: false });
    expect((await archivio.voci('letture'))[0]).toMatchObject({ modificato: false });
  });

  it('le copie e le letture degli altri non la impediscono, e restano', async () => {
    await arrivaDaBruno();
    const prima = await righeDiBruno();
    await archivio.cancellaLibro(libro.id);
    expect(await archivio.leggi('libri', libro.id)).toBeNull();
    expect(await righeDiBruno()).toEqual(prima);
  });
});

describe('ognuno scrive solo nella propria libreria', () => {
  const foto = new Blob([JPEG]);
  beforeEach(async () => {
    await arrivaDaBruno();
    await archivio.salva('libri', libro);
    await archivio.salva('utenti', creaUtente('anna', 'Anna'));
  });

  it('ogni scrittura su ciò che è di un altro è rifiutata, e non cambia nulla', async () => {
    const prima = await righeDiBruno();
    const mie = await archivio.elenca('libri');
    const { id } = diBruno;
    const conMioNome = { ...diBruno, creatoDa: 'anna' };
    const tentativi: Record<string, () => Promise<unknown>> = {
      modificare: () => archivio.salva('libri', modificaLibro(diBruno, { titolo: 'X' }, 'anna')),
      appropriarsi: () => archivio.salva('libri', conMioNome),
      'nuovo a suo nome': () => archivio.salva('libri', creaLibro({ titolo: 'X' }, 'bruno')),
      confermare: () => archivio.conferma({ libro: conMioNome }, []),
      cancellare: () => archivio.cancellaLibro(id),
      ricoprire: () => archivio.salvaCopertina(id, foto),
      'cambiare copertina': () =>
        archivio.cambiaCopertina(conCopertina(diBruno, true, 'anna'), foto),
      'togliere copertina': () => archivio.cambiaCopertina(conMioNome, null),
      'leggere il suo libro': () =>
        archivio.salva('letture', creaLettura({ libroId: id, utente: 'anna', stato: 'letto' })),
      'leggere a suo nome': () =>
        archivio.salva('letture', creaLettura({ libroId: id, utente: 'bruno', stato: 'letto' })),
      'cambiare la lettura': () => archivio.salva('letture', { ...sua, voto: 5 }),
      'prendersi la lettura': () =>
        archivio.salva('letture', { ...sua, utente: 'anna', libroId: libro.id }),
      'cancellare la lettura': () => archivio.cancellaLettura(sua.id),
      'cambiare il profilo': () => archivio.salva('utenti', creaUtente('bruno', 'Altro')),
      'annullare la sua cancellazione': () =>
        archivio.annullaCancellazione({ libro: diBruno, letture: [], citazioni: [], copia: false }),
    };
    for (const [quale, prova] of Object.entries(tentativi)) {
      await expect(prova(), quale).rejects.toBeInstanceOf(ErroreNonTuo);
    }
    expect(await righeDiBruno()).toEqual(prima);
    expect(await archivio.elenca('libri')).toEqual(mie);
  });

  it('anche cambiando più copertine insieme', async () => {
    await deposito.transazione('scrittura', async (t) => {
      const voce = await t.copertine.leggi(diBruno.id);
      if (voce) await t.copertine.scrivi({ ...voce, dati: new Uint8Array(JPEG_PULITO) });
    });
    const cambi = [{ id: diBruno.id, da: foto, a: foto }];
    const cambia = archivio.cambiaCopertine(cambi, (l) => conCopertina(l, true, 'anna'));
    await expect(cambia).rejects.toBeInstanceOf(ErroreNonTuo);
  });

  it('chi si scollega resta padrone dei suoi libri, non di quelli degli altri', async () => {
    await archivio.scriviMeta(ULTIMO_LOGIN, 'anna');
    await archivio.eliminaMeta(ACCESSO);
    await archivio.salva('libri', modificaLibro(libro, { titolo: 'Da scollegata' }, 'anna'));
    await expect(archivio.cancellaLibro(diBruno.id)).rejects.toBeInstanceOf(ErroreNonTuo);
  });

  it('chi non si è mai collegato gestisce i libri senza nome', async () => {
    await archivio.eliminaMeta(ACCESSO);
    const senza = creaLibro({ titolo: 'Vento' }, null);
    await archivio.salva('libri', senza);
    await archivio.salvaCopertina(senza.id, foto);
    await archivio.cancellaLibro(senza.id);
    await expect(archivio.cancellaLibro(libro.id)).rejects.toBeInstanceOf(ErroreNonTuo);
  });
});

describe('«Anch’io»', () => {
  beforeEach(async () => {
    await arrivaDaBruno();
    // Tutti e due usavano l'app prima delle amicizie.
    const amicizie = { diPrima: true, verso: {} };
    await archivio.salva('utenti', { ...creaUtente('anna'), amicizie });
  });
  const copia = () =>
    archivio.copiaLibro(diBruno.id, { stato: 'in-lettura', inizio: '2026-12-29' });
  const copertina = (id: string) => deposito.transazione('lettura', (t) => t.copertine.leggi(id));

  it('copia dati e copertina, non la lettura, e non tocca l’originale', async () => {
    const prima = await righeDiBruno();
    const { libro: mio, lettura } = await copia();
    expect(mio).toMatchObject({
      titolo: 'Mare interno',
      autori: ['Ada Moro'],
      copertina: true,
      copiaDi: diBruno.id,
      creatoDa: 'anna',
      copertinaDa: 'anna',
      modificatoDa: 'anna',
    });
    expect(mio.id).not.toBe(diBruno.id);
    expect(lettura).toMatchObject({
      libroId: mio.id,
      utente: 'anna',
      stato: 'in-lettura',
      inizio: '2026-12-29',
      voto: null,
      recensione: '',
    });
    expect(await archivio.leggi('libri', mio.id)).toEqual(mio);
    expect(await archivio.leggi('letture', lettura.id)).toEqual(lettura);
    // L'immagine non è ancora qui: basta sapere quale è.
    expect(await copertina(mio.id)).toMatchObject({
      dati: null,
      base: { sha: 'foto', tolta: true },
      modificato: true,
    });
    expect(await righeDiBruno()).toEqual(prima);
  });

  it('se ce l’ho già non ne fa un’altra; tolta la mia, si può rifare', async () => {
    const { libro: mio } = await copia();
    await expect(copia()).rejects.toThrow('già tra i tuoi');
    await archivio.cancellaLibro(mio.id);
    expect((await archivio.elenca('letture')).dati).toEqual([sua]);
    await copia();
  });

  it('non si copia il libro di chi non è più un amico', async () => {
    await archivio.decidiAmicizia('bruno', false);
    await expect(copia()).rejects.toThrow('cancellato');
  });

  it('non si copia un libro cancellato, né senza sapere chi si è', async () => {
    await expect(archivio.copiaLibro('altro-000000', { stato: 'letto' })).rejects.toThrow(
      'cancellato',
    );
    await archivio.eliminaMeta(ACCESSO);
    await expect(copia()).rejects.toThrow('collegati');
  });
});

describe('protezione dei dati', () => {
  it('una transazione fallita non lascia tracce', async () => {
    const lavoro = deposito.transazione('scrittura', async (t) => {
      await t.meta.scrivi({ id: 'x', valore: 1 });
      throw new Error('interrotta');
    });
    await expect(lavoro).rejects.toThrow('interrotta');
    expect(await archivio.leggiMeta('x', z.number())).toBeNull();
  });

  it('non scrive dati non validi né di versioni più recenti', async () => {
    await expect(archivio.salva('libri', { ...libro, titolo: '' })).rejects.toThrow();
    const futuro = leggi('libri', { ...libro, schema: 2 });
    await expect(archivio.salva('libri', futuro)).rejects.toThrow('aggiorna l’app');
    expect(await archivio.voci('libri')).toEqual([]);

    // Arrivato dalla sincronizzazione: si legge, ma non si cancella.
    await deposito.transazione('scrittura', (t) =>
      t.libri.scrivi({
        id: libro.id,
        dati: futuro,
        base: null,
        modificato: false,
        cancellato: false,
      }),
    );
    expect(await archivio.leggi('libri', libro.id)).toEqual(futuro);
    await expect(archivio.cancellaLibro(libro.id)).rejects.toThrow('aggiorna l’app');
  });

  it('una riga illeggibile viene segnalata e non nasconde le altre', async () => {
    await archivio.salva('libri', libro);
    const dati = { ...libro, id: 'rotto-000000', titolo: 7 as unknown as string };
    await deposito.transazione('scrittura', (t) =>
      t.libri.scrivi({ id: dati.id, dati, base: null, modificato: false, cancellato: false }),
    );
    expect(await archivio.elenca('libri')).toEqual({ dati: [libro], illeggibili: [dati.id] });
  });

  it('le copertine entrano solo come JPEG e senza metadati', async () => {
    await archivio.salva('libri', libro);
    await archivio.salvaCopertina(libro.id, new Blob([JPEG]));
    const salvata = await archivio.leggiCopertina(libro.id);
    expect(salvata?.type).toBe('image/jpeg');
    expect([...new Uint8Array((await salvata?.arrayBuffer()) ?? [])]).toEqual(JPEG_PULITO);
    await expect(archivio.salvaCopertina(libro.id, new Blob(['png']))).rejects.toThrow('JPEG');
    await expect(archivio.salvaCopertina('../x', new Blob([JPEG]))).rejects.toThrow('Percorso');
  });
});

it('bozze e impostazioni si salvano e si eliminano', async () => {
  await archivio.aggiornaBozze({ nuovo: { titolo: 'A metà' } });
  expect(await archivio.elencaBozze()).toMatchObject([
    { id: 'nuovo', contenuto: { titolo: 'A metà' } },
  ]);
  await archivio.aggiornaBozze({}, ['nuovo']);
  expect(await archivio.elencaBozze()).toEqual([]);

  await archivio.scriviMeta('vista', 'griglia');
  expect(await archivio.leggiMeta('vista', z.enum(['griglia', 'elenco']))).toBe('griglia');
  expect(await archivio.leggiMeta('vista', z.number())).toBeNull();
  await archivio.eliminaMeta('vista');
  expect(await archivio.leggiMeta('vista', z.string())).toBeNull();
});

describe('conferma di un libro nuovo', () => {
  const bozze = ['nuovo', 'nuovo/colophon'];
  beforeEach(() => archivio.aggiornaBozze({ nuovo: 'dati', 'nuovo/colophon': JPEG, altra: 'x' }));

  it('salva tutto ed elimina le bozze da cui viene', async () => {
    for (const registro of ['primo', 'secondo']) {
      await archivio.conferma({ libro, copertina: new Blob([JPEG]), registro }, bozze);
    }
    expect((await archivio.elenca('libri')).dati).toEqual([libro]);
    expect((await archivio.leggiCopertina(libro.id))?.size).toBe(JPEG_PULITO.length);
    expect((await archivio.elencaBozze()).map((b) => b.id)).toEqual(['altra']);
    expect(await archivio.leggiMeta(REGISTRO, z.array(z.string()))).toEqual(['primo', 'secondo']);
  });

  it('se qualcosa non è valido non salva nulla e la bozza resta', async () => {
    const rotto = { ...libro, annoStampa: 3 };
    await expect(archivio.conferma({ libro: rotto }, bozze)).rejects.toThrow();
    await expect(archivio.conferma({ libro, copertina: new Blob(['png']) }, bozze)).rejects.toThrow(
      'JPEG',
    );
    expect((await archivio.elenca('libri')).dati).toEqual([]);
    expect(await archivio.elencaBozze()).toHaveLength(3);
  });
});

it('le bozze non avvisano chi ascolta i dati, i libri sì', async () => {
  const osservato = new DepositoOsservato(deposito);
  const avvisi: string[][] = [];
  osservato.osserva((cambiate) => avvisi.push([...cambiate]));
  const suo = new Archivio(osservato);
  await suo.aggiornaBozze({ nuovo: 1 }, ['altra']);
  await suo.scriviMeta(COLORI, {});
  expect(avvisi).toEqual([]);
  await suo.salva('libri', libro);
  await suo.scriviMeta('altro', 1);
  expect(avvisi).toEqual([['libri'], ['meta']]);
});
