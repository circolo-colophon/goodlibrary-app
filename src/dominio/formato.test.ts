import { describe, expect, it } from 'vitest';
import { creaLettura, creaLibro, creaUtente, modificaLettura, modificaLibro } from './crea';
import { ErroreDati, leggi, leggiJson, migra, scriviJson, solaLettura } from './formato';
import type { Lettura } from './schemi';

const QUANDO = new Date('2026-12-28T19:10:00Z');
const ID = 'verdi-il-faro-di-carta-1994-k7x2m9';

const libro = creaLibro(
  {
    titolo: 'Il faro di carta',
    autori: ['Anna Verdi'],
    annoEdizione: 1994,
    ristampa: 5,
    generi: ['Romanzo', 'Mare'],
  },
  'Anna-V',
  QUANDO,
);
const lettura = creaLettura(
  {
    libroId: ID,
    utente: 'anna-v',
    stato: 'letto',
    inizio: '2026-11',
    fine: '2026-12-20',
    voto: 4.5,
    recensione: 'Bello.\n\nÈ da rileggere 🙂 ',
    etichette: ['da rileggere'],
  },
  QUANDO,
);
const utente = creaUtente('Anna-V', 'Anna', [ID]);

describe('scrittura e lettura', () => {
  it('ogni oggetto scritto e riletto è identico byte per byte', () => {
    const minimo = creaLibro({ titolo: 'Senza altro' }, null, QUANDO);
    for (const uno of [libro, minimo]) {
      const testo = scriviJson('libri', uno);
      expect(leggiJson('libri', testo)).toEqual(uno);
      expect(scriviJson('libri', leggiJson('libri', testo))).toBe(testo);
    }
    const testoLettura = scriviJson('letture', lettura);
    expect(leggiJson('letture', testoLettura)).toEqual(lettura);
    expect(scriviJson('letture', leggiJson('letture', testoLettura))).toBe(testoLettura);
    const testoUtente = scriviJson('utenti', utente);
    expect(leggiJson('utenti', testoUtente)).toEqual(utente);
    expect(scriviJson('utenti', leggiJson('utenti', testoUtente))).toBe(testoUtente);
  });

  it('il formato è quello del piano', () => {
    expect(scriviJson('utenti', utente)).toBe(
      `{\n  "schema": 1,\n  "login": "anna-v",\n  "nome": "Anna",\n  "copie": [\n    "${ID}"\n  ],\n  "dispositivi": [],\n  "svuotata": []\n}\n`,
    );
  });

  it('l’ordine dei campi in arrivo non conta', () => {
    const rovesciato = Object.fromEntries(Object.entries(libro).reverse());
    expect(scriviJson('libri', leggi('libri', rovesciato))).toBe(scriviJson('libri', libro));
  });

  it('conserva i campi sconosciuti, in ordine fisso', () => {
    const a = { ...libro, zeta: 1, alfa: { d: [{ y: 1, x: 2 }], c: null } };
    const b = { alfa: { c: null, d: [{ x: 2, y: 1 }] }, ...libro, zeta: 1 };
    const testo = scriviJson('libri', leggi('libri', a));
    expect(JSON.parse(testo)).toEqual(a);
    expect(Object.keys(JSON.parse(testo)).slice(-2)).toEqual(['alfa', 'zeta']);
    expect(scriviJson('libri', leggi('libri', b))).toBe(testo);
    const modificato = modificaLibro(leggi('libri', a), { titolo: 'Nuovo' }, null);
    expect(modificato).toMatchObject({ titolo: 'Nuovo', zeta: 1, alfa: { c: null } });
  });
});

describe('campi', () => {
  it('di un libro basta il titolo', () => {
    const { id } = libro;
    const letto = leggi('libri', { schema: 1, id, titolo: 'Anonimo' });
    expect(letto).toMatchObject({ autori: [], generi: [], annoEdizione: null, creatoDa: null });
    for (const titolo of [undefined, null, '', '  ']) {
      expect(() => leggi('libri', { schema: 1, id, titolo })).toThrow(ErroreDati);
    }
  });

  it('i campi facoltativi vuoti hanno una sola forma', () => {
    const vuoto = creaLibro(
      { titolo: 'T', editore: ' ', generi: ['', ' Giallo ', 'Giallo'] },
      null,
    );
    expect(vuoto).toMatchObject({ editore: null, generi: ['Giallo'] });
    const { etichette, ...senza } = lettura;
    expect(leggi('letture', senza).etichette).toEqual([]);
    expect(creaUtente('anna').copie).toEqual([]);
  });

  it('una tiratura chiamata edizione tiene il testo stampato e il suo numero', () => {
    const tiratura = {
      annoEdizione: 2007,
      annoPrimaEdizione: 1987,
      edizione: 'Tredicesima edizione',
      ristampa: 13,
      annoStampa: 2025,
    };
    expect(creaLibro({ titolo: 'T', ...tiratura }, null)).toMatchObject(tiratura);
  });

  it('le copie sono un insieme di id validi', () => {
    const altro = 'bianchi-altro-000000';
    expect(creaUtente('a', 'A', [ID, altro, ID]).copie).toEqual([altro, ID]);
    expect(() => creaUtente('a', 'A', ['../segreto'])).toThrow(ErroreDati);
  });

  it('rifiuta anni implausibili', () => {
    const prossimo = new Date().getFullYear() + 1;
    expect(creaLibro({ titolo: 'T', annoEdizione: prossimo }, null).annoEdizione).toBe(prossimo);
    for (const annoEdizione of [1449, prossimo + 1, 1994.5, Number.NaN]) {
      expect(() => creaLibro({ titolo: 'T', annoEdizione }, null)).toThrow(ErroreDati);
    }
  });

  it('accetta voti da 0,5 a 5 a passi di 0,5', () => {
    for (let voto = 0.5; voto <= 5; voto += 0.5) {
      expect(modificaLettura(lettura, { voto }).voto).toBe(voto);
    }
    for (const voto of [0, 0.25, 4.7, 5.5, -1]) {
      expect(() => modificaLettura(lettura, { voto })).toThrow(ErroreDati);
    }
  });

  it('la fine non può precedere l’inizio, per quanto se ne sa', () => {
    const con = (inizio: string, fine: string) => () => modificaLettura(lettura, { inizio, fine });
    expect(con('2026-12-20', '2026')).not.toThrow();
    expect(con('2026-12-20', '2026-12-20')).not.toThrow();
    expect(con('2026-12-20', '2026-11')).toThrow('la fine precede l’inizio');
    expect(con('2026', '2025-12-31')).toThrow(ErroreDati);
  });
});

describe('modifiche', () => {
  it('id, autore e data di creazione non cambiano mai', () => {
    const intruso = { titolo: 'Altro', id: 'altro-000000', creatoDa: 'x' };
    const dopo = modificaLibro(libro, intruso, 'Bruno', new Date('2027-01-01T00:00:00Z'));
    expect(dopo).toEqual({
      ...libro,
      titolo: 'Altro',
      modificatoDa: 'bruno',
      modificatoIl: '2027-01-01T00:00:00Z',
    });
    const spostata = modificaLettura(lettura, { utente: 'x' } as Partial<Lettura>);
    expect(spostata.utente).toBe('anna-v');
  });
});

describe('versioni', () => {
  it('uno schema più recente si legge ma non si modifica', () => {
    const futuro = leggi('libri', { ...libro, schema: 2, novita: true });
    expect(solaLettura(futuro)).toBe(true);
    expect(JSON.parse(scriviJson('libri', futuro))).toMatchObject({ schema: 2, novita: true });
    expect(() => modificaLibro(futuro, { titolo: 'X' }, null)).toThrow('aggiorna l’app');
  });

  it('distingue ciò che è illeggibile perché futuro da ciò che è rovinato', () => {
    const motivo = (grezzo: unknown) => {
      try {
        leggi('libri', grezzo);
      } catch (errore) {
        return errore instanceof ErroreDati ? errore.motivo : errore;
      }
      return null;
    };
    expect(motivo({ ...libro, schema: 2, titolo: { it: 'Diverso' } })).toBe('versione-futura');
    expect(motivo({ ...libro, titolo: { it: 'Diverso' } })).toBe('non-valido');
    for (const rovinato of [null, [], 'testo', {}, { ...libro, schema: '1' }]) {
      expect(motivo(rovinato)).toBe('non-valido');
    }
    expect(() => leggiJson('libri', '{')).toThrow(ErroreDati);
  });

  it('le migrazioni si applicano una alla volta', () => {
    const passi = {
      1: (d: Record<string, unknown>) => ({ ...d, nomi: [d.nome] }),
      2: ({ nome, ...d }: Record<string, unknown>) => d,
    };
    expect(migra({ schema: 1, nome: 'a', x: 9 }, passi, 3)).toEqual({
      schema: 3,
      nomi: ['a'],
      x: 9,
    });
    expect(migra({ schema: 4 }, passi, 3)).toEqual({ schema: 4 });
    expect(() => migra({ schema: 1 }, {}, 2)).toThrow('Manca la migrazione');
  });
});
