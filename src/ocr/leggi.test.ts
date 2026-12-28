import { describe, expect, it } from 'vitest';
import { testoCredibile } from './leggi';
import type { RigaOcr } from './motore';

const riga = (testo: string, confidenza = 0.95, w = 0.5, h = 0.02): RigaOcr => ({
  testo,
  confidenza,
  box: { x: 0.1, y: 0.1, w, h },
  altezza: h,
});

describe('testoCredibile', () => {
  it('conta lettere e cifre delle righe sicure', () => {
    expect(testoCredibile([riga('Il faro di carta', 1)])).toBe(13);
    expect(testoCredibile([])).toBe(0);
  });

  it('ignora le lettere a caso di una pagina girata', () => {
    // Confidenza bassa, righe in verticale e frammenti di poche lettere.
    const girata = [
      riga('oqwp zxiu bnm', 0.76),
      riga('faro di carta', 0.99, 0.02, 0.5),
      riga('IL'),
    ];
    expect(testoCredibile(girata)).toBe(0);
  });
});
