import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { posizioneDaHash } from '../rotte';
import { type ChiLegge, Domande } from './Domande';
import { SCRITTE } from './pulsanti';

const SORGENTI = import.meta.glob<string>('../**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const INVITATO: ChiLegge = {
  gestisce: false,
  accessoProprio: false,
  gestore: 'Bea',
  senzaInstallare: false,
};
const GESTORE: ChiLegge = { ...INVITATO, gestisce: true, accessoProprio: true };
const html = (chi: ChiLegge) => renderToStaticMarkup(<Domande {...chi} />);
const testo = (chi: ChiLegge) =>
  html(chi)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

/** Il testo intero di un elemento o di una stringa, non una parte di uno più lungo. */
function compare(scritta: string, sorgente: string): boolean {
  const pulito = sorgente.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '').replace(/\s+/g, ' ');
  const letterale = scritta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`[>'"\`}] ?${letterale} ?[<'"\`{$]`).test(pulito);
}

describe('le scritte citate nell’Aiuto', () => {
  it.each(Object.values(SCRITTE))('«%s» c’è davvero in %s', (scritta, file) => {
    const sorgente = SORGENTI[`../${file}`];
    expect(sorgente, file).toBeDefined();
    expect(compare(scritta, sorgente ?? '')).toBe(true);
  });

  it('il controllo si accorge di un pulsante che cambia nome', () => {
    expect(compare('Rifai', '<b>\n  Rifai\n</b>')).toBe(true);
    for (const cambiato of [
      '<b>Rifai la foto</b>',
      '<b>Non Rifai</b>',
      '// Rifai\n',
      '<b>rifai</b>',
    ]) {
      expect(compare('Rifai', cambiato), cambiato).toBe(false);
    }
  });

  it('tutto ciò che è in grassetto è una scritta vera, e tutte sono usate', () => {
    const usate = new Set(
      [INVITATO, GESTORE].flatMap((chi) =>
        [...html(chi).matchAll(/<strong>(.*?)<\/strong>/g)].map((trovata) => trovata[1]),
      ),
    );
    expect([...usate].sort()).toEqual(
      Object.values(SCRITTE)
        .map(([scritta]) => scritta)
        .sort(),
    );
  });

  it('i link portano a pagine che esistono nel sito pubblicato', () => {
    const link = [...html(GESTORE).matchAll(/href="([^"]+)"/g)].map((trovato) => trovato[1] ?? '');
    expect(link.length).toBeGreaterThan(5);
    for (const uno of link) expect(posizioneDaHash(uno, false).rotta, uno).not.toBeNull();
  });
});

describe('le parole dell’Aiuto', () => {
  const TECNICHE =
    /github|token|repository|sincronizz|account|browser|cache|server|database|offline|backup|\b(ramo|commit|login|url)\b/i;

  it('niente parole tecniche', () => {
    expect(testo(INVITATO)).not.toMatch(TECNICHE);
    // Restano solo i due nomi che chi ha un accesso proprio legge davvero sullo schermo, e per chi
    // gestisce il posto in cui si elimina la chiave.
    const senzaNomi = testo(GESTORE)
      .replaceAll('Token da cambiare', '')
      .replaceAll('Cambia token', '')
      .replace('Si fa sul sito di GitHub, entrando con l’account di servizio.', '');
    expect(senzaNomi).not.toMatch(TECNICHE);
  });

  it('non promette che i libri siano nascosti a tutti', () => {
    for (const chi of [INVITATO, GESTORE]) {
      expect(testo(chi)).not.toMatch(/privat[aoie]|segret[aoie]|protett[aoie]/i);
    }
  });

  it('frasi brevi', () => {
    const frasi = html(GESTORE)
      .split(/<\/?(?:p|li|dt|dd|summary|h2)\b[^>]*>/)
      .flatMap((pezzo) => pezzo.replace(/<[^>]+>/g, '').split(/(?<=[.?!:])\s/));
    for (const frase of frasi) expect(frase.split(/\s+/).length, frase).toBeLessThanOrEqual(24);
  });

  it('chi non gestisce non vede le domande per chi gestisce', () => {
    expect(testo(INVITATO)).not.toMatch(/Per chi gestisce il circolo|chiave/);
    expect(testo(GESTORE)).toContain('Per chi gestisce il circolo');
    expect(testo(INVITATO)).toContain('Bea, che gestisce il circolo');
    expect(testo({ ...INVITATO, gestore: null })).toContain('Chi gestisce il circolo. Vede');
  });

  it('su un iPhone senza app installata si apre per prima la domanda su Safari', () => {
    expect(html({ ...INVITATO, senzaInstallare: true })).toMatch(
      /^<div class="aiuto"><details open=""><summary>Posso usare l’app da Safari/,
    );
    expect(html(INVITATO)).not.toContain('<details open');
  });
});
