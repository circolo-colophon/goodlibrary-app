import { describe, expect, it } from 'vitest';
import { creaLibro, creaUtente } from './crea';
import { leggi, scriviJson } from './formato';
import {
  cinqueDi,
  conCinque,
  conExLibris,
  DISEGNI_EXLIBRIS,
  exlibrisDi,
  senzaNascosti,
} from './personale';

const [faro, neve, mare, treno] = ['Il faro', 'La neve', 'Mare', 'Il treno'].map((titolo) =>
  creaLibro({ titolo }, 'anna'),
) as [Libro, Libro, Libro, Libro];
type Libro = ReturnType<typeof creaLibro>;
const suo = creaLibro({ titolo: 'Di Bea' }, 'bea');
const anna = creaUtente('anna', 'Anna');
const TUTTI = [faro, neve, mare, treno, suo];
const NESSUNO: ReadonlySet<string> = new Set();
const titoli = (cinque: unknown, libri = TUTTI, desiderati = NESSUNO) =>
  cinqueDi({ login: 'anna', cinque }, libri, desiderati).map(({ titolo }) => titolo);

describe('i libri che rappresentano una persona', () => {
  it('sono nell’ordine scelto, solo suoi, e mai quelli che desidera soltanto', () => {
    const ids = [mare.id, suo.id, faro.id, neve.id];
    expect(titoli(ids)).toEqual(['Mare', 'Il faro', 'La neve']);
    expect(titoli(ids, TUTTI, new Set([faro.id]))).toEqual(['Mare', 'La neve']);
  });

  it('un libro cancellato non c’è; di due doppioni uniti c’è quello rimasto, una volta sola', () => {
    const ids = [neve.id, mare.id, faro.id];
    expect(titoli(ids, [faro, neve])).toEqual(['La neve', 'Il faro']);
    const unito = { ...faro, uniti: [mare.id] };
    expect(titoli(ids, [unito, neve])).toEqual(['La neve', 'Il faro']);
    // Annullando l'unione torna tutto com'era: nel profilo non si è scritto nulla.
    expect(titoli(ids)).toEqual(['La neve', 'Mare', 'Il faro']);
  });

  it('un valore strano non rompe nulla', () => {
    for (const strano of [undefined, null, 3, 'x', { a: 1 }, [null, 4, {}]]) {
      expect(titoli(strano), JSON.stringify(strano)).toEqual([]);
      const profilo = leggi('utenti', { ...anna, cinque: strano, exlibris: strano });
      expect(profilo.nome).toBe('Anna');
      expect(exlibrisDi(profilo)).toEqual({ disegno: 'nicchia', mostra: false });
    }
    expect(titoli([faro.id, 7, 'non-esiste'])).toEqual(['Il faro']);
    const sei = Array.from({ length: 7 }, (_, i) => creaLibro({ titolo: `N ${i}` }, 'anna'));
    expect(
      titoli(
        sei.map(({ id }) => id),
        sei,
      ),
    ).toHaveLength(5);
  });

  it('non più di cinque, senza ripetizioni; senza libri il profilo torna com’era', () => {
    const con = conCinque(anna, [faro.id, mare.id]);
    expect(con.cinque).toEqual([faro.id, mare.id]);
    expect(conCinque(con, [])).toEqual(anna);
    expect(() => conCinque(anna, ['a', 'b', 'c', 'd', 'e', 'f'])).toThrow('cinque');
    expect(() => conCinque(anna, ['a', 'a'])).toThrow('già');
  });
});

describe('l’ex libris', () => {
  it('all’inizio è la nicchia, e non si mostra', () => {
    expect(exlibrisDi(anna)).toEqual({ disegno: 'nicchia', mostra: false });
    expect(Object.keys(DISEGNI_EXLIBRIS)[0]).toBe('nicchia');
  });

  it('cambia solo ciò che si tocca, e il resto si conserva', () => {
    const alba = conExLibris(anna, { disegno: 'alba' });
    expect(exlibrisDi(alba)).toEqual({ disegno: 'alba', mostra: false });
    const mostrato = conExLibris(
      { ...alba, exlibris: { disegno: 'alba', futuro: 1 } },
      { mostra: true },
    );
    expect(mostrato.exlibris).toEqual({ disegno: 'alba', futuro: 1, mostra: true });
    expect(senzaNascosti(mostrato)).toBe(mostrato);
    expect(senzaNascosti(alba)).not.toHaveProperty('exlibris');
  });

  it('un disegno di una versione più recente non si mostra come se fosse un altro', () => {
    const futuro = leggi('utenti', { ...anna, exlibris: { disegno: 'faro', mostra: true } });
    expect(exlibrisDi(futuro)).toEqual({ disegno: 'nicchia', mostra: false });
    expect(JSON.parse(scriviJson('utenti', futuro)).exlibris).toEqual({
      disegno: 'faro',
      mostra: true,
    });
    // Chi decide di mostrarlo mostra quello che vede.
    expect(exlibrisDi(conExLibris(futuro, { mostra: true }))).toEqual({
      disegno: 'nicchia',
      mostra: true,
    });
  });
});
