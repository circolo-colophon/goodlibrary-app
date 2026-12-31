import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Archivio, REGISTRO } from '../../archivio/archivio';
import { DepositoMemoria } from '../../archivio/depositoMemoria';
import { ACCESSO } from '../../archivio/identita';
import { creaLettura, creaLibro } from '../../dominio/crea';
import { oggi } from '../../dominio/date';
import { type Angoli, giraAngoli, RIENTRATI, sposta } from '../../dominio/prospettiva';
import type { TipoFoto } from '../../estrazione/tipi';
import { Lettore } from '../../ocr/lettore';
import type { RigaOcr } from '../../ocr/motore';
import type { Ritocco } from '../copertina/ritocco';
import { riassumi, SCHEMA_REGISTRO } from './registro';
import { Sessione, type Strumenti } from './sessione';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9]);
const riga = (testo: string): RigaOcr => ({
  testo,
  confidenza: 0.98,
  box: { x: 0.1, y: 0.1, w: 0.5, h: 0.02 },
  altezza: 0.02,
});

let archivio: Archivio;
/** Le letture in attesa di risposta: ogni test decide quando e come finiscono. */
let letture: { foto: Blob; verso: number | undefined; finisci: (testo: string) => void }[];
let rotazione: 0 | 90 | 180 | 270;
let rompi: string | null;
let ultima: number;
let bordi: Angoli | null;
let sicuri: boolean;
let ritocchi: Ritocco[];

function strumenti(): Strumenti {
  const foto = (nome: string) => ({
    jpeg: new Blob([JPEG, nome], { type: 'image/jpeg' }),
    larghezza: 1200,
    altezza: 1600,
  });
  return {
    archivio,
    lettore: {
      riposa: () => {},
      leggi: (blob, opzioni = {}) =>
        new Promise((risolvi, rifiuta) => {
          opzioni.segnale?.addEventListener('abort', () => rifiuta(new Error('annullata')));
          opzioni.avanza?.('lettura');
          if (rompi) return rifiuta(new Error(rompi));
          letture.push({
            foto: blob,
            verso: opzioni.verso,
            finisci: (testo) =>
              risolvi({
                righe: testo.split('\n').map(riga),
                rotazione,
                tentativi: [{ rotazione, credibile: 50 }],
                ms: 4200,
                avvio: null,
              }),
          });
        }),
    },
    normalizza: async (file) => {
      if ((await file.text()) === 'rotta') throw new Error('Questa immagine non si può aprire.');
      return { ...foto(`n${++ultima}`), avvisi: ['sfocata'] };
    },
    giraFoto: async (_, gradi) => foto(`g${gradi}`),
    ritagliaFoto: async () => foto('r'),
    cercaBordi: async () => bordi && { angoli: bordi, affidabile: sicuri },
    preparaCopertina: async (_, ritocco) => {
      ritocchi.push(ritocco);
      return new Blob([JPEG], { type: 'image/jpeg' });
    },
  };
}

const nuova = async () => {
  const sessione = new Sessione(strumenti());
  await sessione.carica();
  return sessione;
};
const scatta = (s: Sessione, tipo: TipoFoto, contenuto = 'foto') =>
  s.aggiungiFoto(tipo, new Blob([contenuto]));
const fotoDi = (s: Sessione, tipo: TipoFoto) => s.leggiStato().bozza.foto[tipo];
const letta = (s: Sessione, tipo: TipoFoto) =>
  vi.waitFor(() => expect(fotoDi(s, tipo)?.stato).toBe('letta'));

beforeEach(() => {
  archivio = new Archivio(new DepositoMemoria());
  void archivio.scriviMeta(ACCESSO, { login: 'anna' });
  letture = [];
  rotazione = 0;
  rompi = null;
  ultima = 0;
  bordi = null;
  sicuri = true;
  ritocchi = [];
});

describe('lettura', () => {
  it('parte da sola sulla foto originale e conserva righe e tempo', async () => {
    const s = await nuova();
    await scatta(s, 'colophon', 'originale');
    expect(await letture[0]?.foto.text()).toBe('originale');
    expect(fotoDi(s, 'colophon')).toMatchObject({ stato: 'lettura', avvisi: ['sfocata'] });
    letture[0]?.finisci('© 1998 Garzanti');
    await letta(s, 'colophon');
    expect(fotoDi(s, 'colophon')).toMatchObject({ ms: 4200, tentativi: 1, dritta: true });
    expect(fotoDi(s, 'colophon')?.righe[0]?.testo).toBe('© 1998 Garzanti');
  });

  it('raddrizza la foto nel verso trovato, con gli angoli scelti per la copertina', async () => {
    rotazione = 90;
    const s = await nuova();
    await scatta(s, 'copertina');
    const prima = fotoDi(s, 'copertina')?.id;
    const angoli = sposta(RIENTRATI, 'alto-destra', -0.2, 0.05);
    s.imposta({ ritocco: { angoli, coloriOriginali: true } });
    letture[0]?.finisci('Il faro');
    await letta(s, 'copertina');
    expect(fotoDi(s, 'copertina')?.id).not.toBe(prima);
    expect(await s.leggiStato().immagini.copertina?.text()).toContain('g90');
    expect(s.leggiStato().bozza.ritocco).toEqual({
      angoli: giraAngoli(angoli),
      coloriOriginali: true,
    });
    expect(letture).toHaveLength(1);
  });

  it('propone i bordi della copertina, e li ricerca se la foto cambia o manca la proposta', async () => {
    bordi = RIENTRATI;
    const s = await nuova();
    await scatta(s, 'colophon');
    expect(s.leggiStato().bozza.ritocco).toBeNull();
    await scatta(s, 'copertina');
    expect(s.leggiStato().bozza.ritocco).toEqual({
      angoli: RIENTRATI,
      coloriOriginali: false,
      dubbi: false,
    });
    sicuri = false;
    await scatta(s, 'copertina', 'dubbia');
    expect(s.leggiStato().bozza.ritocco?.dubbi).toBe(true);
    // Resta detto anche riaprendo l'app.
    await s.conservata();
    expect((await nuova()).leggiStato().bozza.ritocco?.dubbi).toBe(true);
    bordi = null;
    await scatta(s, 'copertina', 'altra');
    expect(s.leggiStato().bozza.ritocco?.angoli).toBeNull();

    // Una bozza scritta da una versione che non aveva ancora il ritocco.
    await s.conservata();
    const { ritocco: _, ...vecchia } = s.leggiStato().bozza;
    await archivio.aggiornaBozze({ nuovo: { ...vecchia, ritaglio: null } }, []);
    bordi = RIENTRATI;
    const dopo = await nuova();
    expect(dopo.leggiStato().bozza.ritocco?.angoli).toEqual(RIENTRATI);
    s.togli('copertina');
    expect(s.leggiStato().bozza.ritocco).toBeNull();
  });

  it('una foto girata a mano si rilegge solo in quel verso', async () => {
    const s = await nuova();
    await scatta(s, 'frontespizio');
    await s.gira('frontespizio');
    expect(letture.map((l) => l.verso)).toEqual([undefined, 0]);
    letture[0]?.finisci('vecchia');
    letture[1]?.finisci('nuova');
    await letta(s, 'frontespizio');
    expect(fotoDi(s, 'frontespizio')?.righe[0]?.testo).toBe('nuova');
  });

  it('rifare la foto scarta la lettura di prima', async () => {
    const s = await nuova();
    await scatta(s, 'colophon', 'prima');
    await scatta(s, 'colophon', 'seconda');
    letture[0]?.finisci('prima');
    letture[1]?.finisci('seconda');
    await letta(s, 'colophon');
    expect(fotoDi(s, 'colophon')?.righe[0]?.testo).toBe('seconda');
  });

  it('si annulla e si può riprendere; un errore lascia la foto', async () => {
    const s = await nuova();
    await scatta(s, 'colophon');
    s.annulla('colophon');
    expect(fotoDi(s, 'colophon')?.stato).toBe('annullata');
    rompi = 'Motore rotto.';
    s.rileggi('colophon');
    await vi.waitFor(() => expect(fotoDi(s, 'colophon')?.stato).toBe('errore'));
    expect(fotoDi(s, 'colophon')?.errore).toBe('Motore rotto.');
    expect(s.leggiStato().immagini.colophon).toBeDefined();
  });

  it('una foto illeggibile dal browser non toglie quella di prima', async () => {
    const s = await nuova();
    await scatta(s, 'colophon');
    await scatta(s, 'colophon', 'rotta');
    expect(s.leggiStato().rifiutate.colophon).toContain('non si può aprire');
    expect(s.leggiStato().inArrivo).toEqual([]);
    letture.at(-1)?.finisci('testo');
    await letta(s, 'colophon');
  });
});

describe('bozza', () => {
  it('riaprendo l’app si riprende da dove si era, letture interrotte comprese', async () => {
    const s = await nuova();
    await scatta(s, 'frontespizio');
    letture[0]?.finisci('Il faro');
    await letta(s, 'frontespizio');
    await scatta(s, 'colophon');
    s.scegli('titolo', { testo: 'Il faro di carta', fonte: null });
    s.imposta({ passo: 'scheda' });
    await s.conservata();

    letture = [];
    const dopo = await nuova();
    const { bozza, immagini, ripresa } = dopo.leggiStato();
    expect(ripresa).toBe(true);
    expect(bozza).toMatchObject({ passo: 'scheda' });
    expect(bozza.scelte.titolo?.testo).toBe('Il faro di carta');
    expect(bozza.foto.frontespizio?.righe[0]?.testo).toBe('Il faro');
    expect(immagini.colophon?.size).toBeGreaterThan(0);
    expect(letture).toHaveLength(1);
    letture[0]?.finisci('© 1998');
    await letta(dopo, 'colophon');
  });

  it('una bozza illeggibile non blocca la pagina', async () => {
    await archivio.aggiornaBozze({ nuovo: { versione: 99 } });
    const s = await nuova();
    expect(s.leggiStato()).toMatchObject({ fase: 'aperta', ripresa: false });
  });

  it('ricominciare e togliere una foto cancellano anche dal dispositivo', async () => {
    const s = await nuova();
    await scatta(s, 'frontespizio');
    await scatta(s, 'colophon');
    s.togli('colophon');
    await s.conservata();
    const id = async () => (await archivio.elencaBozze()).map((b) => b.id);
    expect(await id()).toEqual(['nuovo', 'nuovo/frontespizio']);
    const inRitardo = scatta(s, 'colophon');
    await s.ricomincia();
    await inRitardo;
    await s.conservata();
    expect(await id()).toEqual([]);
    expect(s.leggiStato().bozza.foto).toEqual({});
  });

  it('cambiando foto i valori scelti restano, ma senza un ritaglio sbagliato', async () => {
    const s = await nuova();
    await scatta(s, 'colophon');
    s.scegli('editore', { testo: 'Garzanti', fonte: { foto: 'colophon', righe: [0] } });
    await scatta(s, 'colophon');
    expect(s.leggiStato().bozza.scelte.editore).toEqual({ testo: 'Garzanti', fonte: null });
  });
});

describe('cominciare un libro nuovo', () => {
  it('non si comincia finché non si sa se ce n’è uno a metà, né se c’è', async () => {
    const s = await nuova();
    s.scegli('titolo', { testo: 'Il faro', fonte: null });
    await s.conservata();
    expect(s.daCapo()).toBe(false);

    const dopo = new Sessione(strumenti());
    expect(dopo.daCapo()).toBe(false);
    await dopo.guarda();
    expect(dopo.leggiStato().fase).toBe('carico');
    expect(dopo.daCapo()).toBe(false);
    await dopo.carica();
    expect(dopo.daCapo()).toBe(false);
    expect(dopo.leggiStato().bozza.scelte.titolo?.testo).toBe('Il faro');
  });

  it('una foto ancora in preparazione è già un libro a metà', async () => {
    const s = await nuova();
    const foto = scatta(s, 'copertina');
    expect(s.daCapo()).toBe(false);
    await foto;
    expect(s.daCapo()).toBe(false);
  });

  it('aver aperto la fotocamera e averla chiusa non lascia nulla da riprendere', async () => {
    const s = await nuova();
    s.imposta({ passo: 'scheda' });
    await s.conservata();
    const dopo = new Sessione(strumenti());
    await dopo.guarda();
    expect(dopo.daCapo()).toBe(true);
    await dopo.carica();
    expect(dopo.leggiStato().ripresa).toBe(false);
    expect(dopo.daCapo()).toBe(true);
    expect(dopo.leggiStato().bozza).toMatchObject({ passo: 'foto', iniziata: null });
    // Una foto fatta subito dopo non si perde.
    await scatta(dopo, 'copertina');
    await dopo.conservata();
    expect((await nuova()).leggiStato().immagini.copertina).toBeDefined();
  });

  it('dopo un salvataggio la schermata di quel libro se ne va', async () => {
    const s = await nuova();
    await s.salva({ titolo: 'Il faro' }, null, { proposti: 0, correzioni: [] });
    expect(s.leggiStato().fase).toBe('salvato');
    expect(s.daCapo()).toBe(true);
    expect(s.leggiStato()).toMatchObject({ fase: 'aperta', salvato: null });
  });
});

describe('salvataggio', () => {
  const esito = { proposti: 3, correzioni: [] };

  it('salva libro e copertina e non lascia le foto delle pagine interne', async () => {
    const s = await nuova();
    for (const tipo of ['copertina', 'frontespizio', 'colophon'] as const) await scatta(s, tipo);
    for (const l of letture) l.finisci('testo');
    await letta(s, 'colophon');
    await s.salva({ titolo: 'Il faro', autori: ['Anna Verdi'] }, 'anna', esito);

    const [libro] = (await archivio.elenca('libri')).dati;
    expect(libro).toMatchObject({ titolo: 'Il faro', copertina: true, creatoDa: 'anna' });
    expect(await archivio.leggiCopertina(libro?.id ?? '')).not.toBeNull();
    expect(await archivio.elencaBozze()).toEqual([]);
    expect(s.leggiStato()).toMatchObject({ fase: 'salvato', immagini: {} });
    const registro = await archivio.leggiMeta(REGISTRO, SCHEMA_REGISTRO);
    expect(registro?.[0]?.foto.map((f) => f.ms)).toEqual([4200, 4200, 4200]);
    expect(riassumi(registro ?? [])).toMatchObject({ libri: 1, letturaMassima: 4200 });
  });

  it('dove metterlo si sceglie dopo, si corregge e si può togliere', async () => {
    const s = await nuova();
    const letture = async () => (await archivio.elenca('letture')).dati;
    await s.salva({ titolo: 'Il faro' }, 'Anna', esito);
    expect(await letture()).toEqual([]);
    const { libroId } = s.leggiStato().salvato ?? {};
    // Due scelte senza aspettare la prima: resta una lettura sola, con l'ultimo valore.
    void s.colloca('in-lettura', 'Anna');
    expect(s.leggiStato().salvato?.lettura).toMatchObject({ inizio: oggi(), fine: null });
    await s.colloca('letto', 'Anna', { voto: 4.5, fine: '2019' });
    // Dell'inizio di oggi, toccato per sbaglio, non resta nulla.
    expect(await letture()).toMatchObject([
      { libroId, stato: 'letto', voto: 4.5, inizio: null, fine: '2019', utente: 'anna' },
    ]);
    expect(await letture()).toEqual([s.leggiStato().salvato?.lettura]);
    await s.colloca('desiderato', 'Anna');
    expect(await letture()).toMatchObject([{ stato: 'da-leggere', desiderato: true, voto: null }]);
    await s.colloca(null, 'Anna');
    expect(await letture()).toEqual([]);
    await s.colloca('da-leggere', 'Anna');
    expect(await letture()).toMatchObject([{ stato: 'da-leggere', voto: null }]);
    s.prosegui();
    await s.colloca('letto', 'Anna', { voto: 1 });
    expect(await letture()).toMatchObject([{ stato: 'da-leggere' }]);
  });

  it('se la scelta non si salva lo dice, senza toccare il libro', async () => {
    const s = await nuova();
    await s.salva({ titolo: 'Il faro' }, 'anna', esito);
    vi.spyOn(archivio, 'salva').mockRejectedValueOnce(new Error('Spazio finito.'));
    await s.colloca('letto', 'anna');
    expect(s.leggiStato().errore).toBe('La scelta non è salvata. Spazio finito.');
    await s.colloca('letto', 'anna', { voto: 3 });
    expect(s.leggiStato().errore).toBeNull();
    expect((await archivio.elenca('letture')).dati).toMatchObject([{ voto: 3 }]);
  });

  it('il numero di pagine va nel libro giusto, anche se intanto se ne comincia un altro', async () => {
    const s = await nuova();
    const pagine = async () =>
      Object.fromEntries((await archivio.elenca('libri')).dati.map((l) => [l.titolo, l.pagine]));
    await s.salva({ titolo: 'Il faro' }, 'anna', esito, true);
    const faro = s.leggiStato().salvato;
    expect(faro?.pagine).toBeNull();
    const scritture = [3, 31, 312].map((n) => s.scriviPagine(faro?.libroId ?? '', n));
    s.prosegui();
    await s.salva({ titolo: 'Il vento', pagine: 90 }, 'anna', esito);
    expect(s.leggiStato().salvato?.pagine).toBe(90);
    await Promise.all(scritture);
    expect(await pagine()).toEqual({ 'Il faro': 312, 'Il vento': 90 });
    // Una scrittura fallita si dice, e non ferma la successiva.
    const id = faro?.libroId ?? '';
    vi.spyOn(archivio, 'scriviPagine').mockRejectedValueOnce(new Error('Spazio finito.'));
    const [prima, dopo] = [s.scriviPagine(id, 1), s.scriviPagine(id, 200)];
    await expect(prima).rejects.toThrow('Spazio finito.');
    await dopo;
    expect(await pagine()).toEqual({ 'Il faro': 200, 'Il vento': 90 });
  });

  it('i generi vanno nel libro giusto, e se una scrittura fallisce ci pensa la successiva', async () => {
    const s = await nuova();
    const generi = async () =>
      Object.fromEntries((await archivio.elenca('libri')).dati.map((l) => [l.titolo, l.generi]));
    await s.salva({ titolo: 'Il faro', autori: ['Ada Moro'] }, 'anna', esito, true);
    expect(s.leggiStato().salvato).toMatchObject({ autori: ['Ada Moro'], generi: [] });
    const faro = s.leggiStato().salvato?.libroId ?? '';
    const prima = s.cambiaGeneri(faro, [['Romanzo', true]]);
    s.prosegui();
    await s.salva({ titolo: 'Il vento' }, 'anna', esito);
    const vento = s.leggiStato().salvato?.libroId ?? '';
    await Promise.all([prima, s.cambiaGeneri(vento, [['Storia', true]])]);
    expect(await generi()).toEqual({ 'Il faro': ['Romanzo'], 'Il vento': ['Storia'] });
    vi.spyOn(archivio, 'cambiaGeneri').mockRejectedValueOnce(new Error('Spazio finito.'));
    await expect(s.cambiaGeneri(vento, [['Viaggi', true]])).rejects.toThrow('Spazio finito.');
    await s.cambiaGeneri(vento, [
      ['Viaggi', true],
      ['Storia', false],
    ]);
    expect(await generi()).toEqual({ 'Il faro': ['Romanzo'], 'Il vento': ['Viaggi'] });
  });

  it('separa il tempo delle foto da quello del controllo, anche tornando indietro', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const passano = (secondi: number) => vi.setSystemTime(Date.now() + secondi * 1000);
      const s = await nuova();
      s.imposta({ testo: '© 1998 Garzanti' });
      passano(30);
      s.imposta({ passo: 'scheda' });
      passano(20);
      s.imposta({ passo: 'foto' });
      passano(10);
      // La bozza si riprende con il cronometro giusto.
      await s.conservata();
      const dopo = await nuova();
      dopo.imposta({ passo: 'scheda' });
      passano(5);
      await dopo.salva({ titolo: 'Il faro' }, null, esito);
      const tempi = { secondi: 65, secondiFoto: 40, secondiControllo: 25 };
      expect(dopo.leggiStato().salvato).toMatchObject(tempi);
      const registro = (await archivio.leggiMeta(REGISTRO, SCHEMA_REGISTRO)) ?? [];
      expect(riassumi(registro)).toMatchObject(tempi);
    } finally {
      vi.useRealTimers();
    }
  });

  it('bozze e registro della versione precedente si leggono ancora', async () => {
    const s = await nuova();
    s.imposta({ testo: '© 1998 Garzanti' });
    await s.conservata();
    const [riga] = await archivio.elencaBozze();
    const { tempoFoto, fotoDal, ...vecchia } = (riga?.contenuto ?? {}) as Record<string, unknown>;
    expect([tempoFoto, typeof fotoDal]).toEqual([0, 'number']);
    await archivio.aggiornaBozze({ nuovo: { ...vecchia, stato: 'letto', voto: 4 } });
    const dopo = await nuova();
    expect(dopo.leggiStato()).toMatchObject({ ripresa: true, bozza: { testo: '© 1998 Garzanti' } });
    dopo.imposta({ passo: 'scheda' });
    await dopo.salva({ titolo: 'Il faro' }, null, esito);
    // Quanto sono durate le foto non si sa: meglio nulla che un numero sbagliato.
    expect(dopo.leggiStato().salvato).toMatchObject({ secondiFoto: null, secondiControllo: null });

    const [voce] = (await archivio.leggiMeta(REGISTRO, SCHEMA_REGISTRO)) ?? [];
    const { secondiFoto, secondiControllo, ...diPrima } = voce ?? {};
    expect([secondiFoto, secondiControllo]).toEqual([null, null]);
    expect(SCHEMA_REGISTRO.parse([diPrima])).toEqual([voce]);
  });

  it('ciò che si scrive durante il salvataggio non fa tornare la bozza', async () => {
    const s = await nuova();
    s.scegli('titolo', { testo: 'Il faro', fonte: null });
    const salvataggio = s.salva({ titolo: 'Il faro' }, null, esito);
    s.scegli('titolo', { testo: 'Il faro!', fonte: null });
    await salvataggio;
    await s.conservata();
    expect(await archivio.elencaBozze()).toEqual([]);
    // Scritto a mano, senza foto: nel registro non c'è nulla da imparare.
    expect(await archivio.leggiMeta(REGISTRO, SCHEMA_REGISTRO)).toBeNull();
  });

  it('se non riesce, la bozza resta e lo dice', async () => {
    const s = await nuova();
    s.scegli('titolo', { testo: 'Il faro', fonte: null });
    await s.salva({ titolo: ' ' }, null, esito);
    expect(s.leggiStato().fase).toBe('aperta');
    expect(s.leggiStato().errore).toContain('Non salvato');
    await s.conservata();
    expect(await archivio.elencaBozze()).toHaveLength(1);
  });
});

describe('in fretta', () => {
  const amico = creaLibro(
    { titolo: 'Mare interno', autori: ['Ada Moro'], editore: 'Del Molo', generi: ['romanzo'] },
    'bea',
  );

  it('salva un libro da completare, e non riprende ciò che una versione di prima chiedeva prima', async () => {
    const s = await nuova();
    await scatta(s, 'copertina');
    letture[0]?.finisci('Il faro');
    await letta(s, 'copertina');
    s.imposta({ passo: 'veloce' });
    await s.conservata();
    const vecchia = { ...s.leggiStato().bozza, lettura: { stato: 'letto', voto: 4 } };
    await archivio.aggiornaBozze({ nuovo: vecchia }, []);
    const dopo = await nuova();
    expect(dopo.leggiStato()).toMatchObject({ ripresa: true, bozza: { passo: 'veloce' } });
    await dopo.salva({ titolo: 'Il faro' }, 'anna', { proposti: 1, correzioni: [] }, true);
    const { salvato } = dopo.leggiStato();
    expect(salvato).toMatchObject({ modo: 'veloce', lettura: null, daCompletare: true });
    expect((await archivio.elenca('libri')).dati).toMatchObject([
      { titolo: 'Il faro', daCompletare: true, copertina: true },
    ]);
    expect((await archivio.elenca('letture')).dati).toEqual([]);
  });

  it('un libro della lista dei desideri si sposta: nessun doppione, e la foto fa da copertina', async () => {
    const mio = creaLibro({ titolo: 'Il faro' }, 'anna');
    await archivio.salva('libri', mio);
    const desiderio = { libroId: mio.id, utente: 'anna', stato: 'da-leggere', desiderato: true };
    await archivio.salva('letture', creaLettura(desiderio as Parameters<typeof creaLettura>[0]));
    const s = await nuova();
    await scatta(s, 'copertina');
    await s.sposta(mio);
    expect(s.leggiStato()).toMatchObject({
      fase: 'salvato',
      salvato: { modo: 'spostato', libroId: mio.id, daCompletare: true },
    });
    // «Decido dopo» non lo rimette tra i desideri, e non lo lascia senza un posto.
    await s.colloca(null, 'anna');
    expect((await archivio.elenca('letture')).dati).toMatchObject([{ stato: 'da-leggere' }]);
    await s.colloca('in-lettura', 'anna');
    const letture = (await archivio.elenca('letture')).dati;
    expect(letture).toMatchObject([{ libroId: mio.id, stato: 'in-lettura' }]);
    expect(letture[0]).not.toHaveProperty('desiderato');
    expect((await archivio.elenca('libri')).dati).toMatchObject([{ id: mio.id, copertina: true }]);
    expect(await archivio.elencaBozze()).toEqual([]);
  });

  it('di un’altra edizione riprende solo l’opera, senza toccare ciò che si è scritto', async () => {
    const s = await nuova();
    s.scegli('autori', { testo: 'A. Moro', fonte: null });
    s.altraEdizione(amico);
    const { bozza } = s.leggiStato();
    expect(bozza.risposto).toBe(true);
    expect(bozza.scelte).toEqual({
      titolo: { testo: 'Mare interno', fonte: null, ripreso: true },
      autori: { testo: 'A. Moro', fonte: null },
      generi: { testo: 'romanzo', fonte: null, ripreso: true },
    });
    await s.conservata();
    expect((await nuova()).leggiStato().bozza).toEqual(bozza);
  });

  it('il tempo parte dal tocco che ha aperto la fotocamera', async () => {
    const s = await nuova();
    const prima = Date.now() - 5000;
    await s.aggiungiFoto('copertina', new Blob(['foto']), prima);
    expect(s.leggiStato().bozza).toMatchObject({ iniziata: prima, fotoDal: prima });
  });

  it('un libro da completare ha la sua bozza, separata da quella di uno nuovo', async () => {
    const s = await nuova();
    s.imposta({ testo: '© 1998 Garzanti' });
    await s.conservata();
    const altra = new Sessione(strumenti(), 'completa');
    await altra.carica();
    expect(altra.leggiStato().bozza.iniziata).toBeNull();
    const mio = creaLibro({ titolo: 'Il faro', daCompletare: true }, 'anna');
    await archivio.salva('libri', mio);
    altra.imposta({ libroId: mio.id });
    await altra.completa(mio, (l) => ({ ...l, daCompletare: false }), {
      proposti: 0,
      correzioni: [],
    });
    expect(altra.leggiStato().salvato?.modo).toBe('completamento');
    expect((await archivio.elencaBozze()).map(({ id }) => id)).toEqual(['nuovo']);
  });
});

describe('Lettore', () => {
  it('se il motore non si avvia lo dice, e la volta dopo riprova', async () => {
    let prove = 0;
    const lettore = new Lettore(async () => {
      prove++;
      throw new Error('404');
    });
    await expect(lettore.leggi(new Blob())).rejects.toThrow('La prima volta serve la rete');
    await expect(lettore.leggi(new Blob())).rejects.toThrow('non si è avviato');
    expect(prove).toBe(2);
  });

  it('una lettura annullata prima del suo turno non avvia nulla', async () => {
    const crea = vi.fn();
    const segnale = AbortSignal.abort();
    await expect(new Lettore(crea).leggi(new Blob(), { segnale })).rejects.toThrow();
    expect(crea).not.toHaveBeenCalled();
  });
});
