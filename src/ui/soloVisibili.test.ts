import { describe, expect, it } from 'vitest';

// Che cosa si può vedere degli altri si decide solo in `archivio/visibili.ts`. Una pagina che leggesse
// l'archivio per conto suo mostrerebbe anche i libri di chi non è un amico.

const SORGENTI = import.meta.glob<string>(['./**/*.ts', './**/*.tsx', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Modi di leggere libri, letture, profili e copertine senza passare dal filtro. */
const DIRETTI = [
  /\.(elenca|voci|vociCopertine|leggiCopertina)\s*\(/,
  /archivio\s*\.\s*leggi\s*\(/,
  /\.transazione\s*\(/,
  /\btabellaDi\b/,
  /\bnew (Archivio|DepositoDexie|DepositoOsservato|Visibili|Locale)\b/,
];
/** Qui nascono archivio e filtro: nessun altro file li può creare. */
const DOVE_NASCONO = './dati.ts';

const trova = (testo: string) => DIRETTI.filter((modo) => modo.test(testo)).map(String);

describe('l’interfaccia legge gli altri solo attraverso il filtro', () => {
  it('nessun file legge l’archivio direttamente', () => {
    expect(Object.keys(SORGENTI).length).toBeGreaterThan(50);
    const fuori = Object.entries(SORGENTI)
      .filter(([file]) => file !== DOVE_NASCONO)
      .flatMap(([file, testo]) => trova(testo).map((modo) => `${file}: ${modo}`));
    expect(fuori).toEqual([]);
  });

  it('chi esporta l’archivio ne nasconde le letture', () => {
    expect(SORGENTI[DOVE_NASCONO]).toContain('export const archivio: Omit<Archivio, Letture>');
    expect(SORGENTI[DOVE_NASCONO]).not.toMatch(/export \{|export const (deposito|interno)/);
  });

  it('il controllo riconosce ciò che cerca', () => {
    for (const vietato of [
      "await archivio.elenca('libri')",
      "archivio.leggi('libri', id)",
      'new Archivio(altro)',
      'deposito.transazione(',
    ]) {
      expect(trova(vietato)).not.toEqual([]);
    }
    expect(trova("archivio.leggiMeta('x', schema); visibili.libro(id)")).toEqual([]);
  });
});
