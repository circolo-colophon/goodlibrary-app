import { beforeEach, describe, expect, it } from 'vitest';
import {
  autoreCopertina,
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
import { Archivio, ErroreLibroInUso, REGISTRO } from './archivio';
import type { Voce } from './deposito';
import { DepositoMemoria } from './depositoMemoria';
import { COLORI, DepositoOsservato } from './depositoOsservato';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 4, 1, 2, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9]);
const JPEG_PULITO = [0xff, 0xd8, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9];

const libro = creaLibro({ titolo: 'Il faro di carta', autori: ['Anna Verdi'] }, 'anna');
const mia = creaLettura({ libroId: libro.id, utente: 'anna', stato: 'letto' });
const sua = creaLettura({ libroId: libro.id, utente: 'bruno', stato: 'da-leggere' });

let deposito: DepositoMemoria;
let archivio: Archivio;
beforeEach(() => {
  deposito = new DepositoMemoria();
  archivio = new Archivio(deposito);
});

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
    await archivio.cancellaLibro(libro.id, 'anna');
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

  it('nei libri di prima l’autore della copertina è chi li ha aggiunti', () => {
    const vecchio = { ...libro, copertina: true, copertinaDa: null, creatoDa: 'anna' };
    expect(autoreCopertina(vecchio)).toBe('anna');
    expect(autoreCopertina({ ...vecchio, copertinaDa: 'bea' })).toBe('bea');
    expect(autoreCopertina({ ...vecchio, copertina: false })).toBeNull();
  });
});

describe('cancellazione di un libro', () => {
  beforeEach(async () => {
    await archivio.salva('libri', libro);
    await archivio.salva('letture', mia);
    await archivio.salva('utenti', creaUtente('anna', 'Anna', [libro.id]));
    await archivio.salvaCopertina(libro.id, new Blob([JPEG]));
  });

  it('segnaCopia tocca solo la copia di chi la segna, e non su un libro cancellato', async () => {
    const copie = async () => (await archivio.leggi('utenti', 'anna'))?.copie;
    await archivio.segnaCopia('anna', libro.id, false);
    expect(await copie()).toEqual([]);
    await archivio.segnaCopia('Anna', libro.id, true);
    await archivio.segnaCopia('anna', libro.id, true);
    expect(await copie()).toEqual([libro.id]);
    await expect(archivio.segnaCopia('bea', libro.id, true)).rejects.toThrow('sincronizzazione');
    await archivio.cancellaLibro(libro.id, 'anna');
    await expect(archivio.segnaCopia('anna', libro.id, true)).rejects.toThrow('cancellato');
  });

  it('cambiaNome tocca solo il nome di chi lo cambia', async () => {
    const prima = await archivio.leggi('utenti', 'anna');
    await archivio.cambiaNome('Anna', 'Annina');
    expect(await archivio.leggi('utenti', 'anna')).toEqual({ ...prima, nome: 'Annina' });
    await expect(archivio.cambiaNome('anna', ' ')).rejects.toThrow();
    await expect(archivio.cambiaNome('bea', 'Bea')).rejects.toThrow('sincronizzazione');
  });

  it('porta con sé le proprie letture, la propria copia e la copertina', async () => {
    await archivio.cancellaLibro(libro.id, 'Anna');
    expect(await archivio.leggi('libri', libro.id)).toBeNull();
    expect(await archivio.leggi('letture', mia.id)).toBeNull();
    expect(await archivio.leggiCopertina(libro.id)).toBeNull();
    expect((await archivio.leggi('utenti', 'anna'))?.copie).toEqual([]);
  });

  it('si annulla per intero', async () => {
    const prima = await archivio.leggiCopertina(libro.id);
    const tolto = await archivio.cancellaLibro(libro.id, 'anna');
    await expect(archivio.cancellaLibro(libro.id, 'anna')).rejects.toThrow('già stato cancellato');
    await archivio.annullaCancellazione(tolto, 'anna');
    expect(await archivio.leggi('libri', libro.id)).toEqual(libro);
    expect(await archivio.leggi('letture', mia.id)).toEqual(mia);
    expect((await archivio.leggi('utenti', 'anna'))?.copie).toEqual([libro.id]);
    expect(await archivio.leggiCopertina(libro.id)).toEqual(prima);
  });

  it('annullandola prima dell’invio non resta nulla da inviare', async () => {
    await sincronizza('libri', libro.id);
    await sincronizza('letture', mia.id);
    await archivio.annullaCancellazione(await archivio.cancellaLibro(libro.id, 'anna'), 'anna');
    expect(await voceLibro()).toMatchObject({ modificato: false, cancellato: false });
    expect((await archivio.voci('letture'))[0]).toMatchObject({ modificato: false });
  });

  it('senza un account si cancella solo ciò che nessuno ha letto', async () => {
    await expect(archivio.cancellaLibro(libro.id, null)).rejects.toThrow(ErroreLibroInUso);
    const altro = creaLibro({ titolo: 'Mare' }, null);
    await archivio.salva('libri', altro);
    await archivio.cancellaLibro(altro.id, null);
    expect(await archivio.leggi('libri', altro.id)).toBeNull();
  });

  it('è impedita se altri l’hanno letto o lo possiedono, e non tocca nulla', async () => {
    const prova = () => archivio.cancellaLibro(libro.id, 'anna');
    await archivio.salva('letture', sua);
    await expect(prova()).rejects.toThrow(ErroreLibroInUso);
    expect(await archivio.leggi('letture', mia.id)).toEqual(mia);

    await archivio.cancellaLettura(sua.id);
    await archivio.salva('utenti', creaUtente('carla', 'Carla', [libro.id]));
    await expect(prova()).rejects.toMatchObject({ utenti: ['carla'] });
    expect(await archivio.leggi('libri', libro.id)).toEqual(libro);

    await archivio.salva('utenti', creaUtente('carla', 'Carla'));
    await prova();
    expect(await archivio.leggi('libri', libro.id)).toBeNull();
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
    await expect(archivio.cancellaLibro(libro.id, 'anna')).rejects.toThrow('aggiorna l’app');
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
