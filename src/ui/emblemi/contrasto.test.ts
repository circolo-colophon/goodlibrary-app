import { describe, expect, it } from 'vitest';
import aspettoJs from '../../../public/aspetto.js?raw';
import { contrasto } from '../../dominio/colori';
import { type Colore, SIMBOLI, TUTTI_GLI_SFONDI, TUTTI_I_COLORI } from '../../dominio/emblemi';
import css from '../stile/variabili.css?raw';
import { TINTE } from '../tinte';
import { DISEGNI } from './disegni';
import { MOTIVI } from './motivi';

// Legge i colori da `variabili.css`, non da una copia: se uno cambia lì, si ricontrolla qui.

/** Quanto serve per riconoscere un disegno, e per leggere un testo piccolo (WCAG AA). */
const DISEGNO = 3;
const TESTO = 4.5;

type Variabili = Record<string, string>;

/** Le variabili di un blocco, dato il suo selettore esatto; `quale` se ce n'è più di uno. */
function blocco(selettore: string, obbligatorio = true, quale = 0): Variabili {
  const pulito = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const letterale = selettore.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const blocchi = new RegExp(
    `(?<=^|\\})\\s*(?:@media[^{]*\\{\\s*)?${letterale} \\{([^}]*)\\}`,
    'g',
  );
  const corpo = [...pulito.matchAll(blocchi)][quale]?.[1];
  if (corpo === undefined && obbligatorio) throw new Error(`Manca ${selettore}`);
  return Object.fromEntries(
    [...(corpo ?? '').matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, nome = '', valore = '']) => [
      nome,
      valore.trim(),
    ]),
  );
}

const mescola = (a: string, b: string, parteDiA: number): string =>
  `#${[1, 3, 5]
    .map((i) => {
      const [x, y] = [a, b].map((c) => Number.parseInt(c.slice(i, i + 2), 16));
      const media = Math.round((x ?? 0) * parteDiA + (y ?? 0) * (1 - parteDiA));
      return media.toString(16).padStart(2, '0');
    })
    .join('')}`;

/** Il colore vero di una variabile; `null` se è trasparente. */
function risolvi(valore: string | undefined, variabili: Variabili): string | null {
  if (valore === 'transparent') return null;
  if (valore && /^#[0-9a-f]{6}$/.test(valore)) return valore;
  const altra = /^var\((--[\w-]+)\)$/.exec(valore ?? '')?.[1];
  if (altra) return risolvi(variabili[altra], variabili);
  const mista = /^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/.exec(valore ?? '');
  const [a, b] = [risolvi(mista?.[1], variabili), risolvi(mista?.[3], variabili)];
  if (!mista || !a || !b) throw new Error(`Colore che il test non capisce: ${valore}`);
  return mescola(a, b, Number(mista[2]) / 100);
}

const base = blocco(':root');
const scuro = blocco(':root:not([data-aspetto="scaffale"])');
const scaffale = { ...base, ...blocco(':root[data-aspetto="scaffale"]') };
const colore = (nome: string, quale = 0) => blocco(`:root[data-colore="${nome}"]`, true, quale);
/** Ogni aspetto con ogni tinta. Con il tema scuro valgono prima le variabili della tinta chiara. */
const ASPETTI: Record<string, Variabili> = {
  'Vetrina chiara, limone': base,
  'Vetrina chiara, salvia': { ...base, ...colore('salvia') },
  'Vetrina chiara, corallo': { ...base, ...colore('corallo') },
  'Vetrina scura, limone': { ...base, ...scuro },
  'Vetrina scura, salvia': { ...base, ...colore('salvia'), ...scuro, ...colore('salvia', 1) },
  'Vetrina scura, corallo': { ...base, ...colore('corallo'), ...scuro, ...colore('corallo', 1) },
  'Scaffale, bosco': scaffale,
  'Scaffale, notte': { ...scaffale, ...colore('notte') },
  'Scaffale, bordeaux': { ...scaffale, ...colore('bordeaux') },
};
const inScaffale = (aspetto: string) => aspetto.startsWith('Scaffale');

function tinta(aspetto: string, colore: Colore): Variabili {
  return {
    ...ASPETTI[aspetto],
    ...blocco('[data-tinta]'),
    ...blocco(`[data-tinta="${colore}"]`, false),
    ...(inScaffale(aspetto)
      ? blocco(`[data-aspetto="scaffale"] [data-tinta="${colore}"]`, false)
      : {}),
  };
}

describe.each(Object.keys(ASPETTI))('%s', (aspetto) => {
  const ognuna = TUTTI_I_COLORI.flatMap((colore) =>
    TUTTI_GLI_SFONDI.map((sfondo) => ({ colore, sfondo })),
  );

  it.each(ognuna)('$colore, $sfondo: simbolo e iniziali si distinguono', ({ colore, sfondo }) => {
    const v = tinta(aspetto, colore);
    const legge = (nome: string) => risolvi(v[nome], v) ?? '';
    const segno = legge('--medaglione-segno');
    const pieno = legge('--tinta');
    // Le iniziali stanno sempre sulla tinta unita: sotto di loro il motivo si interrompe.
    expect(contrasto(segno, pieno), 'iniziali').toBeGreaterThanOrEqual(TESTO);
    if (sfondo === 'unita') return;
    const motivo = legge(
      MOTIVI[sfondo].tipo === 'largo' ? '--tinta-motivo' : '--tinta-motivo-fine',
    );
    expect(motivo).not.toBe(pieno);
    expect(contrasto(segno, motivo), 'simbolo sul motivo').toBeGreaterThanOrEqual(DISEGNO);
  });

  it.each(TUTTI_I_COLORI)('%s: il medaglione si stacca dalla pagina', (colore) => {
    const v = tinta(aspetto, colore);
    const pieno = risolvi(v['--tinta'], v) ?? '';
    const bordo = risolvi(v['--medaglione-bordo'], v);
    // In Vetrina il filo sta solo tra il tondo e la pagina; in Scaffale ce ne sono anche dentro.
    if (inScaffale(aspetto)) {
      expect(contrasto(bordo ?? '', pieno), 'filo').toBeGreaterThanOrEqual(DISEGNO);
    }
    for (const pagina of ['--fondo', '--superficie']) {
      const sotto = risolvi(v[pagina], v) ?? '';
      expect(contrasto(bordo ?? pieno, sotto), pagina).toBeGreaterThanOrEqual(DISEGNO);
    }
  });
});

describe.each(Object.keys(ASPETTI))('testi e pulsanti: %s', (aspetto) => {
  it.each([
    ['--testo', '--fondo'],
    ['--testo', '--superficie'],
    ['--testo-tenue', '--fondo'],
    ['--testo-tenue', '--superficie'],
    ['--accento', '--fondo'],
    ['--accento', '--superficie'],
    ['--su-pulsante', '--pulsante'],
    ['--su-evidenza', '--evidenza'],
  ])('%s su %s si legge', (sopra, sotto) => {
    const v = ASPETTI[aspetto] ?? {};
    const [a, b] = [sopra, sotto].map((nome) => risolvi(v[nome], v) ?? '');
    expect(contrasto(a ?? '', b ?? '')).toBeGreaterThanOrEqual(TESTO);
  });
});

it('la barra del browser ha il colore del fondo di ogni tinta', () => {
  const colori = [...aspettoJs.matchAll(/(\w+): \['(#[0-9a-f]{6})', '(#[0-9a-f]{6})'\]/g)].map(
    ([, nome, chiaro, scuro]) => [nome, chiaro, scuro],
  );
  const fondo = (aspetto: string) => ASPETTI[aspetto]?.['--fondo'];
  expect(colori).toEqual([
    ...Object.keys(TINTE.vetrina).map((t) => [
      t,
      fondo(`Vetrina chiara, ${t}`),
      fondo(`Vetrina scura, ${t}`),
    ]),
    ...Object.keys(TINTE.scaffale).map((t) => [
      t,
      fondo(`Scaffale, ${t}`),
      fondo(`Scaffale, ${t}`),
    ]),
  ]);
});

it('ogni simbolo ha il suo disegno', () => {
  expect(Object.keys(DISEGNI).sort()).toEqual(Object.keys(SIMBOLI).sort());
  expect(Object.keys(SIMBOLI)).toHaveLength(24);
});
