import { describe, expect, it } from 'vitest';
import { estrai } from '../../estrazione/estrai';
import {
  CAMPI_SCHEDA,
  completa,
  componi,
  correzioni,
  daRighe,
  IN_EVIDENZA,
  interpreta,
  type Scelte,
} from './scheda';

const COLOPHON = `Traduzione di Livia Pasini
© 1998 Garzanti Libri s.r.l., Milano
Prima edizione: marzo 1998
Tricesima edizione: maggio 2025`;
const estrazione = estrai({ colophon: COLOPHON });
const vista = (campo: string, scelte: Scelte = {}) => {
  const trovata = componi(estrazione, scelte).find((v) => v.campo === campo);
  if (!trovata) throw new Error(campo);
  return trovata;
};

describe('componi', () => {
  it('mette in evidenza titolo, autori, editore e i tre anni', () => {
    expect(IN_EVIDENZA).toEqual([
      'titolo',
      'autori',
      'editore',
      'annoEdizione',
      'annoPrimaEdizione',
      'annoStampa',
    ]);
    expect(componi({}, {}).map((v) => v.campo)).toEqual(CAMPI_SCHEDA);
  });

  it('dice da dove viene ogni valore, e propone le alternative per un campo vuoto', () => {
    expect(vista('traduttori')).toMatchObject({
      testo: 'Livia Pasini',
      stato: 'letto',
      fonte: { foto: 'colophon', righe: [0] },
    });
    // Un ordinale letto male resta un suggerimento.
    expect(vista('ristampa')).toMatchObject({ testo: '', stato: 'vuoto', fonte: null });
    expect(vista('ristampa').alternative[0]).toMatchObject({ testo: '13', fonte: { righe: [3] } });
  });

  it('segnala i valori incerti', () => {
    const incerta = componi(estrai({ colophon: '© 1998\nmarzo 1998\nQuinta edizione 2003' }), {});
    expect(incerta.find((v) => v.campo === 'annoPrimaEdizione')?.stato).toBe('da-controllare');
  });

  it('ciò che scrive l’utente vince, e svuotare un campo è una scelta', () => {
    const fonte = { foto: 'colophon' as const, righe: [0] };
    expect(vista('traduttori', { traduttori: { testo: 'L. Pasini', fonte } })).toMatchObject({
      testo: 'L. Pasini',
      stato: 'inserito',
      fonte,
      alternative: [{ testo: 'Livia Pasini' }],
    });
    expect(vista('traduttori', { traduttori: { testo: ' ', fonte } })).toMatchObject({
      stato: 'vuoto',
      fonte: null,
    });
  });
});

describe('un sottotitolo che ripete il titolo corretto a mano', () => {
  const prova = { foto: 'copertina' as const, riga: 1, righe: [1], regola: 'x' };
  const letta = {
    titolo: [{ valore: 'Collettivo 70', punteggio: 0.8, prova: { ...prova, riga: 0, righe: [0] } }],
    sottotitolo: [{ valore: 'La barca ferma', punteggio: 0.7, prova }],
  };
  const con = (titolo: string, scelte: Scelte = {}) =>
    componi(letta, { titolo: { testo: titolo, fonte: null }, ...scelte }).find(
      (v) => v.campo === 'sottotitolo',
    );

  it('sparisce, anche dai suggerimenti', () => {
    expect(con('LA BARCA FERMA')).toMatchObject({ testo: '', stato: 'vuoto', alternative: [] });
    expect(con('Il lago')).toMatchObject({ testo: 'La barca ferma', stato: 'letto' });
  });

  it('resta se l’ha scritto l’utente', () => {
    const sottotitolo = { testo: 'La barca ferma', fonte: null };
    expect(con('La barca ferma', { sottotitolo })?.testo).toBe('La barca ferma');
  });
});

describe('interpreta', () => {
  const con = (scelte: Record<string, string>) =>
    interpreta(
      componi(
        {},
        Object.fromEntries(Object.entries(scelte).map(([c, testo]) => [c, { testo, fonte: null }])),
      ),
    );

  it('richiede solo il titolo', () => {
    expect(con({}).errori).toEqual({ titolo: 'Il titolo è obbligatorio.' });
    const { valori, errori } = con({ titolo: ' Il faro ', autori: 'Anna Verdi, , Elio Bruni' });
    expect(errori).toEqual({});
    expect(valori).toMatchObject({
      titolo: 'Il faro',
      autori: ['Anna Verdi', 'Elio Bruni'],
      editore: null,
      annoEdizione: null,
    });
  });

  it('rifiuta anni e numeri impossibili', () => {
    const { errori } = con({ titolo: 'x', annoEdizione: '98', annoStampa: '3024', ristampa: 'V' });
    expect(Object.keys(errori)).toEqual(['annoEdizione', 'annoStampa', 'ristampa']);
  });
});

describe('daRighe', () => {
  it('ricava dalla riga ciò che serve al campo', () => {
    expect(daRighe('titolo', ['IL FARO', 'DI CARTA'])).toBe('Il faro di carta');
    expect(daRighe('traduttori', ['Traduzione di ANNA VERDI e Elio Bruni'])).toBe(
      'Anna Verdi, Elio Bruni',
    );
    expect(daRighe('annoStampa', ['Finito di stampare nel maggio 2011'])).toBe('2011');
    expect(daRighe('ristampa', ['Quinta ristampa maggio 2011'])).toBe('5');
    expect(daRighe('isbn', ['ISBN 978-88-99999-01-8'])).toBe('978-88-99999-01-8');
  });

  it('dove non c’è un anno non lo inventa', () => {
    expect(daRighe('annoStampa', ['Printed in Italy'])).toBeNull();
    expect(daRighe('ristampa', ['Printed in Italy'])).toBeNull();
    expect(daRighe('titolo', [])).toBeNull();
  });
});

describe('completa', () => {
  const noti = ['Anna Verdi', 'Carlo Verdini', 'Elio Bruni'];
  it('cerca l’inizio di ogni parola e in un elenco completa solo l’ultima voce', () => {
    expect(completa('editore', 'verd', noti)).toEqual(['Anna Verdi', 'Carlo Verdini']);
    expect(completa('autori', 'Elio Bruni, ann', noti)).toEqual(['Elio Bruni, Anna Verdi']);
    expect(completa('autori', 'Anna Verdi, anna', noti)).toEqual([]);
    expect(completa('autori', 'v', noti)).toEqual([]);
  });
});

describe('correzioni', () => {
  it('registra solo le differenze, con la riga e la regola da cui venivano', () => {
    const viste = componi(estrazione, {
      titolo: { testo: 'Il faro', fonte: null },
      ristampa: { testo: '13', fonte: null },
      traduttori: { testo: 'Lidia Pasini', fonte: null },
      generi: { testo: 'Romanzo', fonte: null },
    });
    const righe = COLOPHON.split('\n');
    const trovate = correzioni(estrazione, viste, (f) => f.righe.map((i) => righe[i] ?? ''));
    expect(trovate.map((c) => c.campo)).toEqual(['titolo', 'traduttori', 'ristampa']);
    expect(trovate[1]).toMatchObject({
      proposto: 'Livia Pasini',
      confermato: 'Lidia Pasini',
      righe: ['Traduzione di Livia Pasini'],
      regola: 'traduzione-di',
      traLeAlternative: false,
    });
    expect(trovate[2]).toMatchObject({ proposto: '', regola: null, traLeAlternative: true });
  });
});
