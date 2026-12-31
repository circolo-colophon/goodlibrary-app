import { describe, expect, it } from 'vitest';
import type { Voce } from '../archivio/deposito';
import { conCopertina, creaLettura, creaLibro, creaUtente, modificaLettura } from '../dominio/crea';
import { leggi } from '../dominio/formato';
import type { Lettura, Libro } from '../dominio/schemi';
import { shaDiGit } from '../dominio/sha';
import { allinea, allineaCopertina, applicaScelte, fondi } from './fondi';

const ieri = new Date('2026-12-27T10:00:00Z');
const base = creaLibro(
  { titolo: 'Il faro', autori: ['Anna Verdi'], generi: ['A', 'B'] },
  'anna',
  ieri,
);
const cambia = (campi: Partial<Libro>, da = base) => leggi('libri', { ...da, ...campi });

describe('fusione campo per campo', () => {
  it('tiene le modifiche fatte da una parte sola, da entrambi i lati', () => {
    const { dati, conflitti } = fondi(
      'libri',
      base,
      cambia({ editore: 'Edizioni Inventate' }),
      cambia({ annoEdizione: 1994 }),
    );
    expect(conflitti).toEqual([]);
    expect(dati).toEqual(cambia({ editore: 'Edizioni Inventate', annoEdizione: 1994 }));
  });

  it('la stessa modifica da entrambe le parti non è un conflitto', () => {
    const uguale = cambia({ titolo: 'Il faro di carta' });
    expect(fondi('libri', base, uguale, uguale)).toEqual({ dati: uguale, conflitti: [] });
  });

  it('due valori diversi sono un conflitto, e gli altri campi si fondono lo stesso', () => {
    const { dati, conflitti } = fondi(
      'libri',
      base,
      cambia({ titolo: 'Mio', pagine: 100 }),
      cambia({ titolo: 'Suo', editore: 'E' }),
    );
    expect(conflitti).toEqual([{ campo: 'titolo', locale: 'Mio', remoto: 'Suo' }]);
    expect(dati).toMatchObject({ titolo: 'Mio', pagine: 100, editore: 'E' });
  });

  it('due copertine diverse non chiedono anche chi le ha messe: vale la modifica più recente', () => {
    const mia = conCopertina(base, true, 'anna', new Date('2026-12-28T10:00:00Z'));
    const sua = conCopertina(base, true, 'bea', new Date('2026-12-28T11:00:00Z'));
    for (const [l, r] of [
      [mia, sua],
      [sua, mia],
    ] as const) {
      const { dati, conflitti } = fondi('libri', base, l, r);
      expect(conflitti).toEqual([]);
      expect(dati).toMatchObject({ copertina: true, copertinaDa: 'bea', modificatoDa: 'bea' });
    }
  });

  it('completare un libro mentre un altro dispositivo lo modifica non chiede nulla', () => {
    const veloce = { ...base, daCompletare: true };
    const completo = { ...veloce, editore: 'Del Molo', daCompletare: false };
    const altro = { ...veloce, pagine: 100, modificatoIl: '2026-12-28T11:00:00Z' };
    for (const prima of [veloce, null]) {
      const { dati, conflitti } = fondi('libri', prima, completo, altro);
      expect(conflitti.map(({ campo }) => campo)).not.toContain('daCompletare');
      if (prima)
        expect(dati).toMatchObject({ editore: 'Del Molo', pagine: 100, daCompletare: false });
    }
  });

  it('la data della recensione segue la recensione che resta, e non si chiede', () => {
    const prima = creaLettura({ libroId: base.id, utente: 'anna', stato: 'letto' }, ieri);
    const [alle10, alle11] = [new Date('2026-12-28T10:00:00Z'), new Date('2026-12-28T11:00:00Z')];
    const recensita = modificaLettura(prima, { recensione: 'Bello.' }, alle10);
    const votata = modificaLettura(prima, { voto: 4 }, alle11);
    const anche = modificaLettura(prima, { recensione: 'Bello.' }, alle11);
    for (const [l, r] of [
      [recensita, votata],
      [votata, recensita],
      [recensita, anche],
      [anche, recensita],
    ] as const) {
      const { dati, conflitti } = fondi('letture', prima, l, r);
      expect(conflitti).toEqual([]);
      expect(dati).toMatchObject({ recensione: 'Bello.', recensitoIl: '2026-12-28T10:00:00Z' });
    }
    const tolta = modificaLettura(recensita, { recensione: '' }, alle11);
    expect(fondi('letture', recensita, tolta, recensita).dati.recensitoIl).toBeNull();
  });

  it('svuotare un campo è una modifica come le altre', () => {
    const pieno = cambia({ editore: 'E' });
    expect(fondi('libri', pieno, cambia({ editore: null }), pieno).dati.editore).toBeNull();
    const { conflitti } = fondi(
      'libri',
      pieno,
      cambia({ editore: null }),
      cambia({ editore: 'F' }),
    );
    expect(conflitti).toEqual([{ campo: 'editore', locale: null, remoto: 'F' }]);
  });

  it('i generi si fondono voce per voce, gli autori no', () => {
    const locale = cambia({ generi: ['B', 'C'], autori: ['Anna Verdi', 'Bruno Bianchi'] });
    const remoto = cambia({ generi: ['A', 'B', 'D'], autori: ['A. Verdi'] });
    const { dati, conflitti } = fondi('libri', base, locale, remoto);
    expect(dati.generi).toEqual(['B', 'D', 'C']);
    expect(conflitti.map(({ campo }) => campo)).toEqual(['autori']);
  });

  it('riordinare i generi da una parte sola vale', () => {
    expect(fondi('libri', base, cambia({ generi: ['B', 'A'] }), base).dati.generi).toEqual([
      'B',
      'A',
    ]);
  });

  it('le copie si uniscono', () => {
    const [x, y, z] = ['x-000000', 'y-000000', 'z-000000'].map((id) => `libro-${id}`) as [
      string,
      string,
      string,
    ];
    const { dati, conflitti } = fondi(
      'utenti',
      creaUtente('anna', 'Anna', [x]),
      creaUtente('anna', 'Anna', [x, y]),
      creaUtente('anna', 'Anna', [z]),
    );
    expect(conflitti).toEqual([]);
    expect(dati.copie).toEqual([y, z]);
  });

  it('due emblemi scelti su due dispositivi non sono una domanda: resta quello di qui', () => {
    const con = (altro: object) =>
      leggi('utenti', { schema: 1, login: 'anna', nome: 'Anna', ...altro });
    const [volpe, gatto] = [{ simbolo: 'volpe' }, { simbolo: 'gatto' }];
    const diversi = fondi('utenti', con({}), con({ emblema: volpe }), con({ emblema: gatto }));
    expect(diversi).toMatchObject({ conflitti: [], dati: { emblema: volpe } });
    // Se è cambiato solo altrove, arriva; e un nome diverso si chiede ancora.
    const altrove = fondi('utenti', con({}), con({}), con({ emblema: gatto }));
    expect(altrove).toMatchObject({ conflitti: [], dati: { emblema: gatto } });
    const nome = fondi('utenti', con({}), con({ nome: 'A' }), con({ nome: 'B', emblema: gatto }));
    expect(nome.conflitti.map(({ campo }) => campo)).toEqual(['nome']);
  });

  it('gli obiettivi si fondono anno per anno, e non sono mai una domanda', () => {
    const con = (altro: object) =>
      leggi('utenti', { schema: 1, login: 'anna', nome: 'Anna', ...altro });
    const base = con({ obiettivi: { 2025: 10 } });
    const anni = fondi(
      'utenti',
      base,
      con({ obiettivi: { 2025: 10, 2026: 24 } }),
      con({ obiettivi: { 2025: 10, 2027: 12 } }),
    );
    expect(anni).toEqual({
      conflitti: [],
      dati: con({ obiettivi: { 2025: 10, 2026: 24, 2027: 12 } }),
    });
    const tolti = fondi('utenti', base, con({}), base);
    expect(tolti.dati).not.toHaveProperty('obiettivi');
    // Un nome diverso si chiede ancora, e intanto gli obiettivi non si perdono.
    const nome = fondi('utenti', con({}), con({ nome: 'A' }), { ...base, nome: 'B' });
    expect(nome.conflitti.map(({ campo }) => campo)).toEqual(['nome']);
    expect(nome.dati.obiettivi).toEqual({ 2025: 10 });
  });

  it('i libri scelti e l’ex libris non sono mai una domanda', () => {
    const con = (altro: object) =>
      leggi('utenti', { schema: 1, login: 'anna', nome: 'Anna', ...altro });
    const base = con({ cinque: ['a', 'b'] });
    const daUnaParte = fondi(
      'utenti',
      base,
      con({ cinque: ['a', 'b'], exlibris: { disegno: 'alba' } }),
      con({ cinque: ['b'] }),
    );
    expect(daUnaParte).toEqual({
      conflitti: [],
      dati: con({ cinque: ['b'], exlibris: { disegno: 'alba' } }),
    });
    const daDue = fondi('utenti', base, con({ cinque: ['b', 'a'] }), con({ cinque: ['c'] }));
    expect(daDue).toEqual({ conflitti: [], dati: con({ cinque: ['b', 'a'] }) });
    const tolti = fondi('utenti', base, con({}), con({ cinque: ['c'] }));
    expect(tolti.conflitti).toEqual([]);
    expect(tolti.dati).not.toHaveProperty('cinque');
  });

  it('autore e data dell’ultima modifica seguono la più recente, senza conflitti', () => {
    const locale = cambia({
      pagine: 1,
      modificatoDa: 'anna',
      modificatoIl: '2026-12-28T10:00:00Z',
    });
    const remoto = cambia({
      isbn: 'x',
      modificatoDa: 'bruno',
      modificatoIl: '2026-12-28T11:00:00Z',
    });
    for (const [l, r] of [
      [locale, remoto],
      [remoto, locale],
    ] as const) {
      expect(fondi('libri', base, l, r)).toMatchObject({
        conflitti: [],
        dati: { modificatoDa: 'bruno', modificatoIl: '2026-12-28T11:00:00Z', creatoDa: 'anna' },
      });
    }
  });

  it('conserva, aggiunge e toglie i campi che non conosce', () => {
    const conNuovo = leggi('libri', { ...base, futuro: { a: 1 } });
    expect(fondi('libri', base, cambia({ pagine: 9 }), conNuovo).dati).toMatchObject({
      pagine: 9,
      futuro: { a: 1 },
    });
    expect(fondi('libri', conNuovo, conNuovo, base).dati).not.toHaveProperty('futuro');
  });

  it('senza base unisce ciò che è compilato da una parte sola', () => {
    const { dati, conflitti } = fondi(
      'libri',
      null,
      cambia({ editore: 'E' }),
      cambia({ titolo: 'Altro', pagine: 5 }),
    );
    expect(dati).toMatchObject({ editore: 'E', pagine: 5 });
    expect(conflitti.map(({ campo }) => campo)).toEqual(['titolo']);
  });

  it('due modifiche valide che insieme non lo sono diventano un conflitto', () => {
    const lettura = creaLettura({
      libroId: base.id,
      utente: 'anna',
      stato: 'letto',
      inizio: '2026-03',
      fine: '2026-06',
    });
    const locale: Lettura = { ...lettura, inizio: '2026-05' };
    const remoto: Lettura = { ...lettura, fine: '2026-04' };
    const { dati, conflitti } = fondi('letture', lettura, locale, remoto);
    expect(conflitti.map(({ campo }) => campo).sort()).toEqual(['fine', 'inizio']);
    expect(dati).toEqual(locale);
    const scelte = { inizio: 'remoto', fine: 'remoto' } as const;
    expect(applicaScelte('letture', lettura, locale, remoto, scelte)).toEqual(remoto);
    expect(() =>
      applicaScelte('letture', lettura, locale, remoto, { inizio: 'locale', fine: 'remoto' }),
    ).toThrow('la fine precede l’inizio');
  });

  it('un conflitto non lascia mai senza una scelta valida', () => {
    const vuota = creaLettura({ libroId: base.id, utente: 'anna', stato: 'letto' });
    const locale: Lettura = { ...vuota, voto: 1, inizio: '2026-05' };
    const remoto: Lettura = { ...vuota, voto: 2, fine: '2026-04' };
    const { conflitti } = fondi('letture', vuota, locale, remoto);
    expect(conflitti.map(({ campo }) => campo).sort()).toEqual(['fine', 'inizio', 'voto']);
  });

  it('le scelte dell’utente si applicano campo per campo', () => {
    const locale = cambia({ titolo: 'Mio', editore: 'Mio' });
    const remoto = cambia({ titolo: 'Suo', editore: 'Suo', pagine: 7 });
    expect(
      applicaScelte('libri', base, locale, remoto, { titolo: 'locale', editore: 'remoto' }),
    ).toMatchObject({ titolo: 'Mio', editore: 'Suo', pagine: 7 });
    expect(() => applicaScelte('libri', base, locale, remoto, { titolo: 'locale' })).toThrow();
  });
});

describe('righe dell’archivio', () => {
  const [s1, s2] = ['1'.repeat(40), '2'.repeat(40)] as [string, string];
  const voce = (altro: Partial<Voce<Libro>>): Voce<Libro> => ({
    id: base.id,
    dati: base,
    base: { sha: s1, dati: base },
    modificato: false,
    cancellato: false,
    ...altro,
  });
  const nuovo = { sha: s2, dati: cambia({ titolo: 'Nuovo' }) };
  const modificata = voce({ dati: cambia({ titolo: 'Mio' }), modificato: true });
  const qui = (v: Voce<Libro> | undefined, r: typeof nuovo | null, mio = true) =>
    allinea('libri', base.id, v, r, mio);

  it('ciò che è intatto segue GitHub, anche nelle cancellazioni', () => {
    expect(qui(undefined, nuovo)).toEqual(voce({ dati: nuovo.dati, base: nuovo }));
    expect(qui(voce({}), nuovo)).toEqual(voce({ dati: nuovo.dati, base: nuovo }));
    expect(qui(voce({}), null)).toMatchObject({ cancellato: true, modificato: false, base: null });
  });

  it('cancellato da una parte e modificato dall’altra: decide l’utente', () => {
    expect(qui(modificata, null)).toEqual({ ...modificata, conflitto: { remoto: null } });
    const cancellata = voce({ cancellato: true, modificato: true });
    expect(qui(cancellata, nuovo)).toEqual({ ...cancellata, conflitto: { remoto: nuovo } });
    expect(qui(cancellata, null)).toMatchObject({ cancellato: true, modificato: false });
  });

  it('una riscrittura con gli stessi dati non cambia nulla per l’utente', () => {
    const stessi = { sha: s2, dati: base };
    expect(qui(modificata, stessi)).toEqual({ ...modificata, base: stessi });
    const cancellata = voce({ cancellato: true, modificato: true });
    expect(qui(cancellata, stessi)).toEqual({ ...cancellata, base: stessi });
  });

  it('per gli oggetti degli altri vale GitHub', () => {
    expect(qui(modificata, nuovo, false)).toEqual(voce({ dati: nuovo.dati, base: nuovo }));
  });

  it('non fonde con dati di un’app più recente', () => {
    const futuro = { sha: s2, dati: leggi('libri', { ...base, schema: 2 }) };
    expect(qui(voce({}), futuro)?.dati.schema).toBe(2);
    expect(() => qui(modificata, futuro)).toThrow('aggiorna l’app');
  });

  it('le copertine si confrontano per contenuto', () => {
    const [a, b] = [new Uint8Array([1]), new Uint8Array([2])];
    const [shaA, shaB] = [shaDiGit(a), shaDiGit(b)];
    const c = { id: 'x', dati: a, base: null, modificato: true, cancellato: false };
    expect(allineaCopertina('x', undefined, shaA)).toMatchObject({
      dati: null,
      base: { sha: shaA },
    });
    expect(allineaCopertina('x', c, shaA)).toMatchObject({ dati: a, modificato: false });
    expect(allineaCopertina('x', c, shaB)).toMatchObject({
      dati: a,
      conflitto: { remoto: { sha: shaB } },
    });
    const tolta = { ...c, base: { sha: shaA }, cancellato: true };
    expect(allineaCopertina('x', tolta, shaA)).toMatchObject({
      cancellato: true,
      modificato: true,
    });
    expect(allineaCopertina('x', tolta, shaB)).toMatchObject({ cancellato: false, dati: null });
    expect(allineaCopertina('x', tolta, null)).toMatchObject({ modificato: false });
  });
});
