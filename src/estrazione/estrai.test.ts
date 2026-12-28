import { describe, expect, it } from 'vitest';
import { CASI, pagina } from './colophonInventati';
import { estrai, precompila, SOGLIA } from './estrai';
import { isbnValido, leggiIsbn } from './isbn';
import { leggiPersona, leggiPersone } from './nomi';

describe('colophon inventati', () => {
  it('coprono i casi rari nei campioni veri', () => {
    const quanti = (tipo: 'italiano' | 'vecchio' | 'piccolo') =>
      CASI.filter((c) => c.tipo?.includes(tipo));
    expect(CASI.length).toBeGreaterThanOrEqual(25);
    expect(quanti('italiano').length).toBeGreaterThanOrEqual(8);
    expect(quanti('italiano').every((c) => !c.atteso.traduttori)).toBe(true);
    expect(quanti('vecchio').length).toBeGreaterThanOrEqual(4);
    expect(quanti('vecchio').every((c) => !c.atteso.isbn)).toBe(true);
    expect(quanti('piccolo').length).toBeGreaterThanOrEqual(4);
  });

  it.each(CASI)('$nome', ({ pagine, atteso, incerti }) => {
    const { valori, incerti: segnalati } = precompila(estrai(pagine));
    expect(valori).toEqual(atteso);
    for (const campo of incerti ?? []) expect(segnalati).toContain(campo);
  });
});

describe('estrai', () => {
  it('senza testo non inventa nulla', () => {
    expect(estrai({})).toEqual({});
    expect(estrai({ copertina: [], colophon: '' })).toEqual({});
    expect(precompila(estrai({ colophon: 'zxq wvk 12\n|||' })).valori).toEqual({});
  });

  it('conserva le alternative scartate e la prova di ogni valore', () => {
    const { ristampa, annoPrimaEdizione, editore } = estrai({
      colophon: `© 2007 Garzanti Libri s.r.l., Milano
Prima edizione: marzo 2007
Tricesima edizione: maggio 2025`,
    });
    expect(ristampa?.[0]?.valore).toBe(13);
    expect(ristampa?.[0]?.punteggio).toBeLessThan(SOGLIA);
    expect(annoPrimaEdizione?.[0]?.prova).toMatchObject({ foto: 'colophon', riga: 1 });
    expect(editore?.[0]?.prova).toMatchObject({ foto: 'colophon', riga: 0 });
  });

  it('due fonti concordi valgono più di una', () => {
    const frontespizio = pagina(['Nives Cadorin', 180, 26], ['La barca ferma', 250, 40]);
    const sola = estrai({ frontespizio });
    const doppia = estrai({ frontespizio, copertina: frontespizio });
    const punti = (e: typeof sola) => e.titolo?.[0]?.punteggio ?? 0;
    expect(punti(doppia)).toBeGreaterThan(punti(sola));
  });

  it('un autore già in libreria pesa di più e corregge la grafia', () => {
    const frontespizio = pagina(['Zdrenka Quovic', 180, 26], ['La barca ferma', 250, 40]);
    const senza = estrai({ frontespizio }).autori?.[0];
    const con = estrai({ frontespizio }, { autori: ['Zdrenka Quović'] }).autori?.[0];
    expect(con?.valore).toEqual(['Zdrenka Quović']);
    expect(con?.punteggio).toBeGreaterThan(senza?.punteggio ?? 1);
  });

  it('riconosce editori e collane già in libreria', () => {
    const frontespizio = pagina(
      ['I Lumicini', 100, 16],
      ['Nives Cadorin', 180, 26],
      ['La barca ferma', 250, 40],
      ['Vetrospino', 870, 18],
    );
    const { valori } = precompila(
      estrai({ frontespizio }, { editori: ['Vetrospino'], collane: ['I Lumicini'] }),
    );
    expect(valori).toMatchObject({ editore: 'Vetrospino', collana: 'I Lumicini' });
    expect(valori.titolo).toBe('La barca ferma');
  });

  it('la pagina accanto, entrata nella foto dal bordo, non disturba', () => {
    const accanto = ['ndo la', 'vecchia', 'ne di un', 'sul far', 'lontano'].map((testo, i) => ({
      testo,
      confidenza: 0.95,
      box: { x: 0, y: 0.15 + i * 0.03, w: 0.12, h: 0.02 },
    }));
    const vere = pagina(['Nives Cadorin', 180, 26], ['La barca ferma', 250, 40]);
    const { valori } = precompila(estrai({ frontespizio: [...accanto, ...vere] }));
    expect(valori).toEqual({ titolo: 'La barca ferma', autori: ['Nives Cadorin'] });
  });

  it('un libro richiede meno di 200 ms', () => {
    const inizio = performance.now();
    for (const { pagine } of CASI) estrai(pagine);
    expect((performance.now() - inizio) / CASI.length).toBeLessThan(200);
  });
});

describe('isbn', () => {
  it('accetta solo quelli con la cifra di controllo giusta', () => {
    expect(isbnValido('9788899999018')).toBe(true);
    expect(isbnValido('9788899999019')).toBe(false);
    expect(isbnValido('883390007X')).toBe(true);
    expect(isbnValido('123')).toBe(false);
  });

  it('tollera spazi, etichette diverse e lettere al posto delle cifre', () => {
    expect(leggiIsbn('ISBN 978-88- 99999-01- 8')?.valore).toBe('978-88-99999-01-8');
    expect(leggiIsbn('ISBN-13: 978 88 99999 01 8')?.valore).toBe('9788899999018');
    expect(leggiIsbn('EAN 978-88-99999-O1-8')?.valore).toBe('978-88-99999-01-8');
    expect(leggiIsbn('9788899999018')).toEqual({ valore: '9788899999018', conEtichetta: false });
    expect(leggiIsbn('tel. 02 9788899')).toBeNull();
  });
});

describe('nomi di persona', () => {
  it('sistema le maiuscole e distingue i nomi dai titoli', () => {
    expect(leggiPersona('ANNA M. DE ROSSI')).toEqual({ nome: 'Anna M. De Rossi', sicurezza: 1 });
    expect(leggiPersona('Ludwig van Holten')?.nome).toBe('Ludwig van Holten');
    expect(leggiPersona("Gabriele D'Amico")?.nome).toBe("Gabriele D'Amico");
    for (const titolo of ['La Notte', 'Racconti Romani', 'il faro', 'Anna', 'Edizioni Verdi']) {
      expect(leggiPersona(titolo)).toBeNull();
    }
  });

  it('separa più persone, e rinuncia se una non lo è', () => {
    expect(leggiPersone('Anna Verdi, Carlo Neri ed Elio Bruni').map((p) => p.nome)).toEqual([
      'Anna Verdi',
      'Carlo Neri',
      'Elio Bruni',
    ]);
    expect(leggiPersone('Anna Verdi e il mare')).toEqual([]);
  });
});

describe('confini del modulo', () => {
  it('non importa nulla da React, dal DOM, dalla rete o dalle altre cartelle', () => {
    const file = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(file).length).toBeGreaterThan(8);
    for (const testo of Object.values(file)) {
      for (const [, da] of testo.matchAll(/from '([^']+)'/g)) {
        expect(da).toMatch(/^(\.\/|\.\.\/dominio\/)/);
      }
      expect(testo).not.toMatch(/\b(document|window|fetch|navigator|localStorage)\b[.(]/);
    }
  });
});
