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

describe('la prova comprende tutte le righe usate', () => {
  const testo = (righe: string[], campo: { prova: { righe: number[] } }[] | undefined) =>
    campo?.[0]?.prova.righe.map((i) => righe[i]);

  it('titolo, sottotitolo e autori su più righe', () => {
    const righe = pagina(
      ['Davide Montecchi', 180, 26],
      ['e Nives Cadorin', 208, 26],
      ['QUELLO CHE', 260, 42],
      ['RESTA', 307, 42],
      ['DELLA NEVE', 354, 42],
      ['Viaggio a piedi', 420, 22],
      ['nelle Alpi orientali', 444, 22],
      ['Ponte alle Grazie', 870, 18],
    );
    const testi = righe.map((r) => r.testo);
    const e = estrai({ frontespizio: righe });
    expect(testo(testi, e.titolo)).toEqual(['QUELLO CHE', 'RESTA', 'DELLA NEVE']);
    expect(testo(testi, e.sottotitolo)).toEqual(['Viaggio a piedi', 'nelle Alpi orientali']);
    expect(testo(testi, e.editore)).toEqual(['Ponte alle Grazie']);
  });

  it('formule del colophon che continuano sulla riga dopo', () => {
    const righe = [
      'Titolo originale:',
      'The Paper Lighthouse',
      'Traduzione dall’inglese di',
      'Livia Pasini',
      '© 1998 Garzanti Libri s.r.l., Milano',
      'Prima edizione nella collana',
      'Gli Elefanti',
      'marzo 2004',
      'Finito di stampare',
      'nel mese di maggio 2011',
      'Ristampa',
      '3 4 5 6 7',
      '2011 2012 2013',
    ];
    const e = estrai({ colophon: righe.join('\n') });
    expect(testo(righe, e.titoloOriginale)).toEqual(righe.slice(0, 2));
    expect(testo(righe, e.traduttori)).toEqual(righe.slice(2, 4));
    expect(testo(righe, e.annoEdizione)).toEqual(righe.slice(5, 8));
    expect(testo(righe, e.ristampa)).toEqual(righe.slice(10, 13));
    expect(testo(righe, e.annoStampa)?.length).toBeGreaterThan(1);
  });

  it('una riga che l’OCR ha spezzato in più pezzi', () => {
    const pezzo = (t: string, x: number, w: number, y: number) => ({
      testo: t,
      confidenza: 0.98,
      box: { x, y, w, h: 0.02 },
    });
    const colophon = [
      pezzo('marzo 2004', 0.42, 0.15, 0.5),
      pezzo('© 2004 Garzanti Libri s.r.l., Milano', 0.1, 0.5, 0.4),
      pezzo('Prima edizione:', 0.1, 0.3, 0.5),
    ];
    const prova = estrai({ colophon }).annoEdizione?.[0]?.prova;
    expect(prova?.righe.toSorted()).toEqual([0, 2]);
  });

  it('nome e cognome ai due lati del titolo', () => {
    const copertina = pagina(['NIVES', 150, 40], ['LA BARCA FERMA', 300, 60], ['CADORIN', 500, 40]);
    const e = estrai({ copertina, colophon: '© 2004 Nives Cadorin' });
    const { foto, righe } = e.autori?.[0]?.prova ?? {};
    expect({ foto, righe }).toEqual({ foto: 'copertina', righe: [0, 2] });
  });

  it.each(CASI)('$nome: ogni valore ha almeno una riga, la prima è quella principale', (caso) => {
    for (const candidati of Object.values(estrai(caso.pagine))) {
      for (const { prova } of candidati) {
        const pagina = caso.pagine[prova.foto] ?? [];
        const quante = typeof pagina === 'string' ? pagina.split('\n').length : pagina.length;
        expect(prova.righe).toContain(prova.riga);
        expect(new Set(prova.righe).size).toBe(prova.righe.length);
        for (const r of prova.righe) expect(r).toBeLessThan(quante);
      }
    }
  });
});

describe('cura editoriale', () => {
  const curatori = (riga: string) => precompila(estrai({ colophon: riga })).valori.curatori;

  it('non indica un curatore', () => {
    expect(curatori('Cura editoriale di Livia Pasini')).toBeUndefined();
    expect(curatori('Cura editoriale: Livia Pasini')).toBeUndefined();
    expect(curatori('CURA EDITORIALE DI LIVIA PASINI')).toBeUndefined();
  });

  it('non toglie il traduttore né il vero curatore dalla stessa pagina', () => {
    const { valori } = precompila(
      estrai({
        colophon: `Traduzione e cura editoriale di Livia Pasini
A cura di Dario Benassi`,
      }),
    );
    expect(valori).toMatchObject({ traduttori: ['Livia Pasini'], curatori: ['Dario Benassi'] });
  });

  it('"A cura di" e "Edizione a cura di" continuano a valere', () => {
    expect(curatori('A cura di Dario Benassi')).toEqual(['Dario Benassi']);
    expect(curatori('Edizione a cura di Dario Benassi')).toEqual(['Dario Benassi']);
  });

  it('sul frontespizio non diventa né titolo né autore', () => {
    const frontespizio = pagina(
      ['Nives Cadorin', 180, 26],
      ['La barca ferma', 250, 40],
      ['Cura editoriale di Livia Pasini', 400, 20],
    );
    expect(precompila(estrai({ frontespizio })).valori).toEqual({
      titolo: 'La barca ferma',
      autori: ['Nives Cadorin'],
    });
  });
});

describe('ristampa ed edizione', () => {
  const letti = (colophon: string) => {
    const { edizione, ristampa, annoStampa } = precompila(estrai({ colophon })).valori;
    return { edizione, ristampa, annoStampa };
  };

  it('il numero di una "Ristampa" non finisce in edizione, ovunque sia la parola "edizione"', () => {
    const attesi = { edizione: undefined, ristampa: 20, annoStampa: 2024 };
    expect(letti('Edizione\nRistampa\n20 21 22 23   2024 2025 2026')).toEqual(attesi);
    expect(letti('Ristampa\n20 21 22 23   2024 2025 2026\nEdizione')).toEqual(attesi);
    expect(letti('Edizione\nAnno 2024 - Ristampa 20')).toEqual(attesi);
    expect(letti('20 21 22 23\nRistampa\nEdizione\n2024 2025 2026')).toEqual(attesi);
  });

  it('una sequenza sotto la parola "Edizione" riempie entrambi', () => {
    expect(letti('Edizione\n20 21 22 23   2024 2025 2026')).toEqual({
      edizione: '20',
      ristampa: 20,
      annoStampa: 2024,
    });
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
