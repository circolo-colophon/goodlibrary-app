import { describe, expect, it, type Mock, vi } from 'vitest';
import { creaLibro } from '../../dominio/crea';
import type { CopertinaCercata } from '../../sync/servizio';

vi.mock('./disegna', () => ({ MISURE_CARTONCINO: { larghezza: 400, altezza: 600 } }));
const { Raccolta } = await import('./raccolta');
type Strumenti = ConstructorParameters<typeof Raccolta>[1];

const FOTO = new Blob(['foto']);
const libri = (quanti: number, copertina = true) =>
  Array.from({ length: quanti }, (_, i) => creaLibro({ titolo: `Libro ${i}`, copertina }, 'anna'));
type Finti = Strumenti & { scarica: Mock<Strumenti['scarica']> };
const con = (parte: Partial<Finti> = {}): Finti => ({
  qui: async () => null,
  scarica: vi.fn(async () => ({ foto: FOTO })),
  inRete: () => true,
  misura: async () => ({ larghezza: 300, altezza: 450 }),
  fondo: () => null,
  ...parte,
});
const NON_ORA: CopertinaCercata = { foto: null, perche: 'non-ora' };

describe('le copertine per l’immagine', () => {
  it('scarica solo quelle che qui non ci sono, e conta solo quelle', async () => {
    const tre = libri(3);
    const senza = libri(1, false);
    const strumenti = con({ qui: async (id) => (id === tre[0]?.id ? FOTO : null) });
    const raccolta = new Raccolta([...tre, ...senza], strumenti);
    const visti: string[] = [];
    raccolta.osserva(() => {
      const { fase, fatte, tutte } = raccolta.leggiStato();
      visti.push(`${fase} ${fatte}/${tutte}`);
    });
    await raccolta.avvia();
    expect(strumenti.scarica.mock.calls.flat()).toEqual([tre[1]?.id, tre[2]?.id]);
    expect(visti).toContain('scarico 0/2');
    expect(visti).toContain('scarico 2/2');
    const { fase, copertine, mancanti, perse } = raccolta.leggiStato();
    expect(fase).toBe('pronta');
    expect(tre.map(({ id }) => copertine.get(id)?.foto)).toEqual([FOTO, FOTO, FOTO]);
    expect(copertine.get(senza[0]?.id ?? '')).toMatchObject({ foto: null, altezza: 600 });
    expect(mancanti.size + perse.size).toBe(0);
  });

  it('chi mostra l’elenco riceve le stesse immagini, senza altre richieste', async () => {
    const [libro] = libri(1);
    const strumenti = con();
    const raccolta = new Raccolta(libri(0).concat(libro ?? []), strumenti);
    const mostrata = raccolta.copertina(libro?.id ?? '');
    await raccolta.avvia();
    await raccolta.avvia();
    expect(await mostrata).toBe(FOTO);
    expect(await raccolta.copertina('altro')).toBeNull();
    expect(strumenti.scarica).toHaveBeenCalledTimes(1);
  });

  it('distingue ciò che si può riprovare da ciò che non esiste o non si apre', async () => {
    const [nonOra, nonEsiste, rotta] = libri(3).map(({ id }) => id);
    const tre = libri(3).map((libro, i) => ({
      ...libro,
      id: [nonOra, nonEsiste, rotta][i] as string,
    }));
    const guasta = new Blob(['guasta']);
    const strumenti = con({
      scarica: vi.fn(async (id: string): Promise<CopertinaCercata> => {
        if (id === nonOra) throw new Error('imprevisto');
        return id === rotta ? { foto: guasta } : { foto: null, perche: 'non-esiste' };
      }),
      misura: async (foto) => (foto === guasta ? null : { larghezza: 1, altezza: 1 }),
    });
    const raccolta = new Raccolta(tre, strumenti);
    await raccolta.avvia();
    const { mancanti, perse, copertine } = raccolta.leggiStato();
    expect([...mancanti]).toEqual([nonOra]);
    expect([...perse].sort()).toEqual([nonEsiste, rotta].sort());
    expect([...copertine.values()].every(({ foto }) => foto === null)).toBe(true);
  });

  it('senza rete non prova nemmeno, e non dice che sta scaricando', async () => {
    const strumenti = con({ inRete: () => false });
    const raccolta = new Raccolta(libri(5), strumenti);
    const fasi = new Set<string>();
    raccolta.osserva(() => fasi.add(raccolta.leggiStato().fase));
    await raccolta.avvia();
    expect(strumenti.scarica).not.toHaveBeenCalled();
    expect([...fasi]).toEqual(['leggo', 'pronta']);
    expect(raccolta.leggiStato().mancanti.size).toBe(5);
  });

  it('se la rete non risponde smette presto; un errore isolato non ferma le altre', async () => {
    const morta = con({ scarica: vi.fn(async () => NON_ORA) });
    const prima = new Raccolta(libri(50), morta);
    await prima.avvia();
    expect(morta.scarica.mock.calls.length).toBeLessThan(8);
    expect(prima.leggiStato().mancanti.size).toBe(50);

    let n = 0;
    const incerta = con({ scarica: vi.fn(async () => (n++ % 5 ? { foto: FOTO } : NON_ORA)) });
    const seconda = new Raccolta(libri(50), incerta);
    await seconda.avvia();
    expect(incerta.scarica).toHaveBeenCalledTimes(50);
    expect(seconda.leggiStato().mancanti.size).toBe(10);
  });

  it('chi se ne va dalla pagina smette di scaricare', async () => {
    const strumenti = con();
    const raccolta = new Raccolta(libri(50), strumenti);
    strumenti.scarica.mockImplementation(async () => {
      raccolta.ferma();
      return { foto: FOTO };
    });
    await raccolta.avvia();
    expect(strumenti.scarica.mock.calls.length).toBeLessThanOrEqual(4);
  });
});
