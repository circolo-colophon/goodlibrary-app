import { describe, expect, it } from 'vitest';
import { CASI, pagina } from './colophonInventati';
import { estrai, precompila, SOGLIA } from './estrai';
import { isbnValido, leggiIsbn } from './isbn';
import { leggiPersona, leggiPersone } from './nomi';
import type { Pagine } from './tipi';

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
    const limite = 200 * Number(import.meta.env.VITE_LENTEZZA ?? 1);
    expect((performance.now() - inizio) / CASI.length).toBeLessThan(limite);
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

const valoriDi = (pagine: Pagine) => precompila(estrai(pagine)).valori;

describe('titolo di sole cifre', () => {
  const autore = ['Peter Holloway', 180, 34] as const;

  it('si riconosce sul frontespizio e in copertina', () => {
    const frontespizio = pagina([...autore], ['2071', 250, 40], ['Garzanti', 870, 18]);
    const copertina = pagina(['PETER HOLLOWAY', 700, 34], ['2071', 750, 34], ['GARZANTI', 900, 14]);
    for (const pagine of [{ frontespizio }, { copertina }, { frontespizio, copertina }]) {
      expect(valoriDi(pagine)).toEqual({
        titolo: '2071',
        autori: ['Peter Holloway'],
        editore: 'Garzanti',
      });
    }
  });

  it('vale anche per date, titoli misti e titoli su più righe', () => {
    const titolo = (...righe: Parameters<typeof pagina>) =>
      valoriDi({ frontespizio: pagina([...autore], ...righe) }).titolo;
    expect(titolo(['12/9/43', 250, 40])).toBe('12/9/43');
    expect(titolo(['3P70', 250, 40])).toBe('3P70');
    expect(titolo(['2071', 250, 40], ['L’ANNO DEL SALE', 295, 40])).toBe("2071 L'anno del sale");
  });

  it('un anno, un prezzo, un codice o un numero di collana non sono titoli', () => {
    const frontespizio = pagina(
      ['115', 90, 14],
      [...autore],
      ['La barca ferma', 250, 40],
      ['Garzanti', 850, 30],
      ['1987', 890, 30],
    );
    const copertina = pagina(
      ['PETER HOLLOWAY', 200, 34],
      ['LA BARCA FERMA', 260, 40],
      ['9 788899 999018', 850, 40],
      ['12,50', 900, 40],
    );
    for (const pagine of [{ frontespizio }, { copertina }]) {
      const { titolo, autori } = valoriDi(pagine);
      expect({ titolo, autori }).toEqual({ titolo: 'La barca ferma', autori: ['Peter Holloway'] });
    }
  });
});

describe('titolo originale', () => {
  const originale = (riga: string) =>
    valoriDi({ colophon: `Titolo originale dell’opera: ${riga}` }).titoloOriginale;

  it('si ferma prima di un anno o di un editore, anche senza ©', () => {
    for (const seguito of [
      ' 1950 Arnoldo Mondadori Editore S.p.A., Milano',
      ' © 1950 Arnoldo Mondadori Editore S.p.A., Milano',
      ' Arnoldo Mondadori Editore S.p.A., Milano 1950',
      ', 1950 by Peter Holloway',
      ' 1950 Hollow & Pike, London',
      ', Hollow Books, London 1950',
      ' - Garzanti, Milano',
      ' (1950)',
      ', 1950',
    ]) {
      expect(originale(`The Quiet Lake${seguito}`), seguito).toBe('The Quiet Lake');
    }
  });

  it('un anno o una virgola che fanno parte del titolo restano', () => {
    for (const titolo of [
      'Summer 1950 in the Valley',
      '2071',
      'Salt, Bread and Ashes',
      'The Little House of Books',
      'The Press of Time',
    ]) {
      expect(originale(titolo)).toBe(titolo);
    }
  });
});

describe('sottotitolo', () => {
  it('non ripete il titolo, nemmeno se il titolo si è portato dietro altro', () => {
    const frontespizio = pagina(
      ['COLLETTIVO 70', 180, 40],
      ['LA BARCA', 225, 40],
      ['FERMA', 270, 40],
      ['Garzanti', 870, 18],
    );
    const copertina = pagina(
      ['COLLETTIVO 70', 200, 60],
      ['LA BARCA FERMA', 280, 24],
      ['GARZANTI', 900, 14],
    );
    for (const pagine of [{ copertina }, { copertina, frontespizio }]) {
      const { titolo, sottotitolo } = estrai(pagine);
      const intero = titolo?.[0]?.valore.toLowerCase() ?? '';
      expect(intero).toContain('collettivo 70');
      for (const s of sottotitolo ?? []) expect(intero).not.toContain(s.valore.toLowerCase());
    }
  });

  it('resta se comincia come il titolo ma dice altro', () => {
    const frontespizio = pagina(
      ['Nives Cadorin', 180, 26],
      ['La barca', 250, 40],
      ['La barca ferma e altre storie di lago', 310, 20],
    );
    expect(valoriDi({ frontespizio }).sottotitolo).toBe('La barca ferma e altre storie di lago');
  });
});

describe('eredi citati nel ©', () => {
  const frontespizio = pagina(
    ['Peter Holloway', 180, 26],
    ['La barca ferma', 250, 40],
    ['Garzanti', 870, 18],
  );
  const forme = [
    'The Estate of the late Clara Benson Holloway',
    'Heirs of Clara Benson',
    'Eredi di Clara Benson',
    'Clara Benson Estate',
  ];

  it('non sono proposti, nemmeno tra i suggerimenti, se le pagine indicano un altro nome', () => {
    for (const chi of forme) {
      const { autori } = estrai({ frontespizio, colophon: `© 1987 by ${chi}` });
      expect(autori?.map((a) => a.valore)).toEqual([['Peter Holloway']]);
    }
  });

  it('restano, da controllare, se nessuna pagina dice chi è l’autore', () => {
    for (const chi of forme) {
      const { valori, incerti } = precompila(estrai({ colophon: `© 1987 by ${chi}` }));
      expect(valori.autori?.[0]).toMatch(/^Clara Benson/);
      expect(incerti).toContain('autori');
    }
  });

  it('confermano l’autore se portano il suo nome', () => {
    const punti = (colophon: string) =>
      estrai({ frontespizio, colophon }).autori?.[0]?.punteggio ?? 0;
    expect(punti('© 1987 by The Estate of Peter Holloway')).toBeGreaterThan(punti(''));
  });
});

describe('anno di edizione e collane', () => {
  const con = (inCopertina: string, colophon: string) => {
    const copertina = pagina(
      ['NIVES CADORIN', 200, 34],
      ['LA BARCA FERMA', 260, 40],
      [inCopertina, 80, 16],
      ['MONDADORI', 900, 14],
    );
    const { valori, incerti } = precompila(estrai({ copertina, colophon }));
    return {
      collana: valori.collana,
      anno: valori.annoEdizione,
      incerto: incerti.includes('annoEdizione'),
    };
  };

  it('una collana ribattezzata della stessa linea compila l’anno, da controllare', () => {
    expect(con('OSCAR CULT', 'I edizione Oscar classici greci e latini marzo 1991')).toEqual({
      collana: 'Oscar Cult',
      anno: 1991,
      incerto: true,
    });
  });

  it('vince comunque l’edizione della collana in copertina', () => {
    const colophon = 'I edizione Oscar Classici marzo 1991\nI edizione Oscar Cult maggio 2017';
    expect(con('OSCAR CULT', colophon)).toMatchObject({ anno: 2017, incerto: false });
  });

  it('una collana davvero diversa lascia il campo vuoto', () => {
    expect(con('OSCAR CULT', 'I edizione Lo Specchio marzo 1991').anno).toBeUndefined();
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

  it('accetta le particelle straniere, anche tutto in maiuscolo', () => {
    for (const nome of [
      'Martí Serra i Vidal',
      'Joaquín Robles y Luna',
      'Clara de Winterfeld',
      'Joost van der Velde',
      'Otto von Lindenau',
      'Vasco da Ribeira',
      'Sven af Klinteberg',
      'Hanna zu Rabenau',
      'Rui dos Santos',
      'Pieter ter Horst',
    ]) {
      expect(leggiPersona(nome)?.nome).toBe(nome);
      const maiuscolo = leggiPersona(nome.toUpperCase())?.nome;
      // `DE` e `DA` in maiuscolo sono ambigui: in italiano `De Rossi`, in spagnolo `de Rossi`.
      expect(maiuscolo?.toLowerCase()).toBe(nome.toLowerCase());
      if (!/ d[ea] /.test(nome)) expect(maiuscolo).toBe(nome);
    }
  });

  it('una "i" in mezzo a parole comuni non fa un nome', () => {
    for (const testo of ['Vento i Canti', 'Amici i Nemici', 'Marco i', 'Anna Verdi i mari']) {
      expect(leggiPersona(testo)).toBeNull();
    }
  });

  it('un autore con particella non finisce nel titolo', () => {
    const frontespizio = pagina(
      ['Martí Serra i Vidal', 180, 40],
      ['LUPO', 230, 40],
      ['E LA LANTERNA', 275, 40],
      ['CAMMINATRICE', 320, 40],
      ['Garzanti', 870, 18],
    );
    expect(precompila(estrai({ frontespizio })).valori).toEqual({
      titolo: 'Lupo e la lanterna camminatrice',
      autori: ['Martí Serra i Vidal'],
      editore: 'Garzanti',
    });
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

describe('titolo incompleto', () => {
  const titoloDi = (pagine: Pagine) => {
    const estrazione = estrai(pagine);
    const { valori, incerti } = precompila(estrazione);
    const altri = (estrazione.titolo ?? []).slice(1).map((c) => c.valore);
    return { titolo: valori.titolo, daControllare: incerti.includes('titolo'), altri };
  };
  const autrice: [string, number, number] = ['NIVES CADORIN', 80, 60];

  it('una parola che è anche il nome di un editore resta nel titolo', () => {
    const copertina = pagina(autrice, ['SE', 330, 90], ['LA NEVE', 440, 90], ['TACE', 550, 90]);
    expect(titoloDi({ copertina }).titolo).toBe('Se la neve tace');
    expect(estrai({ copertina }).editore).toBeUndefined();
    // In piccolo, in fondo alla pagina, è l'editore.
    const marchio = pagina(autrice, ['LA NEVE TACE', 330, 60], ['SE', 900, 20]);
    expect(precompila(estrai({ copertina: marchio })).valori).toMatchObject({
      titolo: 'La neve tace',
      editore: 'SE',
    });
  });

  it('se una riga grande vicina resta fuori, il titolo è da controllare', () => {
    // La prima riga è letta male: da sola non basta per entrare nel titolo.
    const righe = pagina(autrice, ['QUANDO LA NEVE', 380, 70], ['TACE', 480, 100]);
    const copertina = righe.map((r, i) => (i === 1 ? { ...r, confidenza: 0.6 } : r));
    expect(titoloDi({ copertina })).toMatchObject({ titolo: 'Tace', daControllare: true });
    expect(titoloDi({ copertina }).altri[0]).toBe('Quando la neve tace');
    const prova = estrai({ copertina }).titolo?.[1]?.prova;
    expect(prova).toMatchObject({ foto: 'copertina', righe: [1, 2], regola: 'titolo-intero' });
  });

  it('basta una delle due pagine, anche se il titolo viene dall’altra', () => {
    const frontespizio = pagina(['Nives Cadorin', 180, 26], ['Tace', 300, 40]);
    const righe = pagina(autrice, ['QUANDO LA NEVE', 380, 70], ['TACE', 480, 80]);
    const copertina = righe.map((r, i) => (i === 1 ? { ...r, confidenza: 0.6 } : r));
    expect(titoloDi({ frontespizio, copertina })).toMatchObject({
      titolo: 'Tace',
      daControllare: true,
    });
    expect(titoloDi({ frontespizio, copertina }).altri[0]).toBe('Quando la neve tace');
  });

  it('autore, sottotitolo, collana, slogan e righe piccole o lontane non contano', () => {
    const pagine: Pagine[] = [
      { copertina: pagina(['NIVES CADORIN', 300, 70], ['LA NEVE TACE', 390, 70]) },
      {
        copertina: pagina(autrice, ['LA NEVE TACE', 390, 70], ['Un inverno in montagna', 480, 45]),
        frontespizio: pagina(
          ['Nives Cadorin', 180, 26],
          ['La neve tace', 300, 40],
          ['Un inverno in montagna', 350, 26],
        ),
      },
      { copertina: pagina(autrice, ['LA NEVE TACE', 390, 70], ['UN MILIONE DI COPIE', 470, 50]) },
      { copertina: pagina(autrice, ['LA NEVE TACE', 390, 70], ['ROMANZO', 470, 50]) },
      { copertina: pagina(autrice, ['LA NEVE TACE', 390, 70], ['Edizioni del Molo', 900, 45]) },
    ];
    for (const p of pagine) {
      const { titolo } = estrai(p);
      expect(titolo?.[0]?.valore).toBe('La neve tace');
      expect(titolo?.map((c) => c.prova.regola)).not.toContain('titolo-intero');
    }
  });

  it('senza posizioni non si può sapere, e non si segnala nulla', () => {
    const testo = 'NIVES CADORIN\nLA NEVE\nTACE';
    const regole = estrai({ copertina: testo }).titolo?.map((c) => c.prova.regola);
    expect(regole).not.toContain('titolo-intero');
  });
});
