import { describe, expect, it } from 'vitest';
import { creaLibro } from '../../dominio/crea';
import { pagina } from '../../estrazione/colophonInventati';
import { estrai } from '../../estrazione/estrai';
import type { TipoFoto } from '../../estrazione/tipi';
import {
  CAMPI_SCHEDA,
  type CampoScheda,
  completa,
  componi,
  compresa,
  confrontaCon,
  correzioni,
  daRighe,
  IN_EVIDENZA,
  interpreta,
  raggruppa,
  type Scelte,
  type Vista,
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

describe('confrontaCon', () => {
  const libro = creaLibro({ titolo: 'Il faro', editore: 'Del Molo', annoEdizione: 1998 }, null);
  const di = (campo: string, scelte: Scelte = {}) =>
    confrontaCon(libro, estrazione, scelte).find((c) => c.campo === campo);

  it('riempie i campi vuoti e non tocca gli altri', () => {
    expect(di('traduttori')).toMatchObject({ esito: 'nuovo', testo: 'Livia Pasini' });
    expect(di('annoEdizione')).toMatchObject({ esito: 'uguale', testo: '1998' });
    // Dalle foto non è uscito nulla: resta com'è.
    expect(di('titolo')).toMatchObject({ esito: 'uguale', testo: 'Il faro', trovato: null });
    expect(di('pagine')).toMatchObject({ esito: 'uguale', testo: '' });
  });

  it('se il valore è diverso, finché non si sceglie resta quello di prima', () => {
    const editore = di('editore');
    expect(editore).toMatchObject({ esito: 'diverso', testo: 'Del Molo' });
    const trovato = editore?.trovato;
    if (!trovato) throw new Error('editore');
    expect(di('editore', { editore: trovato })).toMatchObject({
      esito: 'scelto',
      testo: trovato.testo,
    });
    const tieni = { editore: { testo: 'Del Molo', fonte: null } };
    expect(di('editore', tieni)).toMatchObject({ esito: 'scelto', testo: 'Del Molo' });
  });
});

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

  it('un titolo forse incompleto è da controllare, con quello intero tra i suggerimenti', () => {
    const righe = pagina(['NIVES CADORIN', 80, 60], ['LA NEVE', 380, 70], ['TACE', 480, 100]);
    const copertina = righe.map((r, i) => (i === 1 ? { ...r, confidenza: 0.6 } : r));
    expect(componi(estrai({ copertina }), {})[0]).toMatchObject({
      campo: 'titolo',
      testo: 'Tace',
      stato: 'da-controllare',
      alternative: [{ testo: 'La neve tace', fonte: { foto: 'copertina', righe: [1, 2] } }, {}, {}],
    });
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

describe('raggruppa', () => {
  const vista = (
    campo: CampoScheda,
    righe: number[] | null,
    foto: TipoFoto = 'colophon',
  ): Vista => ({
    campo,
    testo: righe ? 'x' : '',
    stato: righe ? 'letto' : 'vuoto',
    fonte: righe && { foto, righe },
    alternative: [],
  });

  it('una riga con più valori compare una volta sola', () => {
    const gruppi = raggruppa([
      vista('titolo', [0, 1], 'frontespizio'),
      vista('autori', null),
      vista('editore', [1]),
      vista('annoEdizione', [3, 4]),
      vista('annoPrimaEdizione', [3]),
      vista('annoStampa', null),
      vista('collana', [4]),
    ]);
    expect(gruppi).toEqual([
      { fonte: { foto: 'frontespizio', righe: [0, 1] }, campi: ['titolo'] },
      { fonte: null, campi: ['autori'] },
      { fonte: { foto: 'colophon', righe: [1] }, campi: ['editore'] },
      {
        fonte: { foto: 'colophon', righe: [3, 4] },
        campi: ['annoEdizione', 'annoPrimaEdizione', 'collana'],
      },
      { fonte: null, campi: ['annoStampa'] },
    ]);
  });

  it('un campo può unire due gruppi, e nessun campo si perde', () => {
    expect(
      raggruppa([vista('annoEdizione', [1]), vista('annoStampa', [2]), vista('edizione', [1, 2])]),
    ).toEqual([
      {
        fonte: { foto: 'colophon', righe: [1, 2] },
        campi: ['annoEdizione', 'annoStampa', 'edizione'],
      },
    ]);
    const campi = raggruppa(componi(estrazione, {})).flatMap((g) => g.campi);
    expect(campi.toSorted()).toEqual(CAMPI_SCHEDA.toSorted());
  });

  it('dice se una prova si vede già nel gruppo', () => {
    const intera = { foto: 'colophon' as const, righe: [1, 2] };
    expect(compresa({ foto: 'colophon', righe: [2] }, intera)).toBe(true);
    expect(compresa({ foto: 'colophon', righe: [2, 3] }, intera)).toBe(false);
    expect(compresa({ foto: 'copertina', righe: [1] }, intera)).toBe(false);
    expect(compresa(intera, null)).toBe(false);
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

it('ciò che viene da un’altra edizione si riconosce, e non è un errore di lettura', () => {
  const scelte: Scelte = { editore: { testo: 'Del Molo', fonte: null, ripreso: true } };
  expect(vista('editore', scelte)).toMatchObject({ stato: 'ripreso', testo: 'Del Molo' });
  expect(correzioni(estrazione, componi(estrazione, scelte), () => [])).toEqual([]);
});
