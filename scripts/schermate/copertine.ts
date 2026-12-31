import { sorte } from '../../src/dominio/forme';

// Le copertine dei libri inventati, disegnate in SVG. Non imitano libri, collane o marchi veri.
// I caratteri sono quelli di macOS, con un ripiego per gli altri sistemi: su un altro computer le
// lettere cambiano un po', i disegni no.

export const LARGHEZZA = 600;
export const ALTEZZA = 900;

export interface Scritte {
  /** Il titolo già diviso in righe. */
  righe: string[];
  autore: string;
  editore: string;
}

interface Opzioni {
  /** Carattere, peso, colore, ancoraggio, spaziatura in px, corsivo, altri attributi. */
  f?: keyof typeof CARATTERI;
  w?: number;
  c?: string;
  a?: 'start' | 'middle' | 'end';
  s?: number;
  i?: boolean;
  altro?: string;
}

const CARATTERI = {
  futura: "Futura, 'Century Gothic', 'Josefin Sans', sans-serif",
  din: "'DIN Condensed', 'Barlow Condensed', 'Arial Narrow', sans-serif",
  gill: "'Gill Sans', 'Gill Sans MT', Barlow, sans-serif",
  avenir: "'Avenir Next', Montserrat, 'Instrument Sans', sans-serif",
  optima: 'Optima, Candara, sans-serif',
  didot: "Didot, 'Bodoni 72', 'Playfair Display', Georgia, serif",
  bodoni: "'Bodoni 72', Didot, 'Playfair Display', Georgia, serif",
  baskerville: "Baskerville, 'Libre Baskerville', Georgia, serif",
  hoefler: "'Hoefler Text', Garamond, Georgia, serif",
  cochin: 'Cochin, Garamond, Georgia, serif',
  rockwell: "Rockwell, 'Roboto Slab', Georgia, serif",
  macchina: "'American Typewriter', 'Courier New', monospace",
};

const esc = (testo: string) => testo.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const serie = <V>(quanti: number, uno: (i: number) => V): V[] =>
  Array.from({ length: quanti }, (_, i) => uno(i));
const n = (v: number) => Math.round(v * 10) / 10;

function t(testo: string, x: number, y: number, corpo: number, o: Opzioni = {}): string {
  const { f = 'futura', w = 400, c = '#000', a = 'start', s = 0, i = false, altro = '' } = o;
  return `<text x="${x}" y="${y}" font-family="${CARATTERI[f]}" font-size="${corpo}" font-weight="${w}" fill="${c}" text-anchor="${a}" letter-spacing="${s}"${i ? ' font-style="italic"' : ''} ${altro}>${esc(testo)}</text>`;
}
/** Più righe, una sotto l'altra. */
const tt = (righe: string[], x: number, y: number, corpo: number, passo: number, o: Opzioni = {}) =>
  righe.map((riga, i) => t(riga, x, y + i * passo, corpo, o)).join('');

const r = (x: number, y: number, w: number, h: number, c: string, altro = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${c}" ${altro}/>`;
const cerchio = (x: number, y: number, raggio: number, c: string, altro = '') =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(raggio)}" fill="${c}" ${altro}/>`;
const p = (d: string, c: string, altro = '') => `<path d="${d}" fill="${c}" ${altro}/>`;
const linea = (d: string, c: string, spessore: number, altro = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${spessore}" ${altro}/>`;
const g = (trasforma: string, ...dentro: string[]) =>
  `<g transform="${trasforma}">${dentro.join('')}</g>`;
const fondo = (c: string) => r(0, 0, LARGHEZZA, ALTEZZA, c);
const TONDO = 'stroke-linecap="round" stroke-linejoin="round"';

/** Una rondine in volo, larga circa 100. */
const rondine = (c: string) =>
  p(
    'M0 0C-14-4-34-22-52-20C-38-14-26-2-16 8C-10 13-4 14 0 22L-4 40L2 27L10 38L6 20C14 14 26 4 50 0C34-6 14-2 0 0Z',
    c,
  );

/** Una casa stilizzata in una casella di 100 x 100. */
function casa(i: number, muro: string, tetto: string, buio: string): string {
  const alta = 44 + (i % 3) * 8;
  const y = 92 - alta;
  const cima = [
    `M14 ${y}L50 ${y - 26}L86 ${y}Z`,
    `M14 ${y}V${y - 20}H86V${y}Z`,
    `M14 ${y}L30 ${y - 24}H70L86 ${y}Z`,
    `M14 ${y}L14 ${y - 26}L86 ${y}Z`,
  ][i % 4] as string;
  return [
    r(18, y, 64, alta, muro),
    p(cima, tetto),
    r(28, y + 12, 13, 15, buio),
    r(59, y + 12, 13, 15, buio),
    i % 2 ? r(43, 92 - 24, 14, 24, tetto) : p('M42 92V74a8 8 0 0 1 16 0V92Z', tetto),
  ].join('');
}

const DISEGNI = {
  guardiafili: ({ righe, autore, editore }) => {
    const bande = [
      '#2b1b4d',
      '#4a2360',
      '#7a2c67',
      '#ad3a5e',
      '#d9574c',
      '#ee8147',
      '#f6ab54',
      '#f9cf7c',
    ];
    const filo = (y: number, k: number) =>
      linea(
        `M-20 ${y}Q120 ${y + 50 * k} 210 ${y + 8}Q330 ${y + 64 * k} 420 ${y + 28}Q520 ${y + 74 * k} 640 ${y + 40}`,
        '#1c1233',
        3,
      );
    const palo = (x: number, y: number, k: number) =>
      g(
        `translate(${x} ${y}) scale(${k})`,
        r(-5, -20, 10, 700, '#1c1233'),
        r(-52, 6, 104, 8, '#1c1233'),
        r(-38, 34, 76, 7, '#1c1233'),
        ...[-46, -20, 20, 46].map((q) => cerchio(q, 2, 5, '#1c1233')),
      );
    return [
      ...bande.map((c, i) => r(0, 330 + i * 62 - (i ? 0 : 340), 600, i ? 64 : 404, c)),
      cerchio(300, 762, 96, '#fff0c2'),
      r(0, 762, 600, 140, '#1c1233'),
      ...[770, 790, 816].map((y, i) =>
        r(230 - i * 26, y, 140 + i * 52, 5, '#f9cf7c', 'opacity=".55"'),
      ),
      filo(432, 1),
      filo(456, 0.9),
      palo(210, 430, 1),
      palo(420, 462, 0.8),
      palo(545, 488, 0.6),
      palo(40, 408, 1.2),
      ...[
        [286, 463],
        [306, 468],
        [470, 500],
      ].map(([x = 0, y = 0]) => p(`M${x} ${y}q7-15 15-9l6 3l-6 2q-2 8-15 4Z`, '#1c1233')),
      tt(righe, 48, 120, 62, 68, { w: 700, c: '#fff3d6' }),
      t(autore, 48, 344, 26, { c: '#f9cf7c', s: 1 }),
      t(editore, 552, 868, 17, { c: '#f9cf7c', a: 'end', s: 1 }),
    ].join('');
  },
  caseVuote: ({ righe, autore, editore }) => {
    const muri = ['#e4b7a0', '#a9c0b4', '#e9cf94', '#b9b4cf', '#d98e73', '#8fb0c0'];
    const tetti = ['#7b3f34', '#33524c', '#8a5a2b', '#4b4568', '#5a2a26', '#2c4c60'];
    return [
      fondo('#f3ead9'),
      ...serie(20, (i) => {
        const [x, y] = [44 + (i % 4) * 128, 300 + Math.floor(i / 4) * 114];
        const k = (i * 7 + Math.floor(i / 4)) % 6;
        const acceso = i === 9;
        return g(
          `translate(${x} ${y}) scale(1.28 1.08)`,
          casa(i, muri[k] ?? '', tetti[(k + 1) % 6] ?? '', acceso ? '#ffd23f' : '#f3ead9'),
        );
      }),
      linea('M44 44H556', '#33302b', 3),
      tt(righe, 44, 108, 62, 62, { f: 'rockwell', w: 700, c: '#33302b', s: -1 }),
      linea('M44 254H556', '#33302b', 1.5),
      t(autore, 44, 285, 22, { f: 'rockwell', c: '#33302b' }),
      t(editore, 556, 285, 17, { f: 'rockwell', c: '#7b3f34', a: 'end' }),
    ].join('');
  },
  venti: ({ righe, autore, editore }) =>
    [
      fondo('#0f5257'),
      ...serie(15, (i) =>
        linea(
          `M-40 ${330 + i * 17}C140 ${180 + i * 30} 260 ${620 - i * 6} 420 ${410 + i * 12}S560 ${250 + i * 26} 660 ${300 + i * 15}`,
          i % 5 === 2 ? '#f0a48c' : '#cfe5dc',
          i % 5 === 2 ? 3.4 : 1.5,
          `opacity="${n(0.5 + (i % 4) * 0.15)}"`,
        ),
      ),
      g(
        'translate(410 590) rotate(38)',
        p('M0-250C7-246 9-236 9-222L3 210L0 232L-3 210L-9-222C-9-236-7-246 0-250Z', '#f4efe2'),
        p('M0-234a4 15 0 1 0 .1 0Z', '#0f5257'),
      ),
      linea('M555 393C600 330 480 300 470 380S560 470 610 420', '#f0a48c', 3.4),
      tt(righe, 48, 128, 76, 78, { f: 'didot', i: true, c: '#f4efe2', s: -1 }),
      t(autore.toUpperCase(), 48, 822, 22, { f: 'didot', c: '#f4efe2', s: 4 }),
      t(editore, 48, 856, 18, { f: 'didot', i: true, c: '#f0a48c' }),
    ].join(''),
  treni: ({ righe, autore, editore }) =>
    [
      fondo('#f4c430'),
      ...serie(9, (i) => {
        const x = 40 + i * 65;
        const c = i === 6 ? '#d7263d' : '#1d1d1b';
        const fine = i === 6 ? 560 : 900;
        return [
          linea(`M${x} 330V${fine}M${x + 26} 330V${fine}`, c, 5),
          ...serie(Math.floor((fine - 330) / 24), (k) => r(x - 7, 340 + k * 24, 40, 6, c)),
        ].join('');
      }),
      r(422, 540, 44, 10, '#d7263d'),
      r(0, 0, 600, 316, '#1d1d1b'),
      t('9', 38, 280, 330, { f: 'din', w: 700, c: '#f4c430' }),
      tt(righe, 208, 98, 66, 62, { f: 'din', w: 700, c: '#fff8e1' }),
      t(autore, 208, 280, 26, { f: 'din', c: '#f4c430', s: 1 }),
      r(400, 838, 170, 36, '#f4c430'),
      t(editore, 560, 864, 22, { f: 'din', c: '#1d1d1b', a: 'end', s: 1 }),
    ].join(''),
  sale: ({ righe, autore, editore }) =>
    [
      fondo('#dfeaf0'),
      r(0, 560, 600, 340, '#8fc1cf'),
      ...serie(4, (i) => r(0, 610 + i * 74, 600, 3, '#dfeaf0')),
      linea('M150 900L250 560M480 900L380 560', '#dfeaf0', 4),
      ...[
        [120, 560, 92],
        [300, 560, 150],
        [478, 560, 74],
      ].map(([x = 0, y = 0, k = 0]) =>
        [
          p(`M${x - k} ${y}L${x} ${y - k * 1.05}L${x + k} ${y}Z`, '#ffffff'),
          p(`M${x} ${y - k * 1.05}L${x + k} ${y}H${x + k * 0.18}Z`, '#b9d3de'),
          p(`M${x - k} ${y}L${x} ${y + k * 0.75}L${x + k} ${y}Z`, '#ffffff', 'opacity=".45"'),
        ].join(''),
      ),
      cerchio(468, 292, 40, '#ee6c4d'),
      tt(righe, 44, 110, 70, 72, { f: 'gill', w: 600, c: '#17324d', s: -1 }),
      t(autore, 44, 846, 27, { f: 'gill', c: '#17324d' }),
      t(editore, 556, 846, 19, { f: 'gill', c: '#17324d', a: 'end' }),
    ].join(''),
  temporale: ({ righe, autore, editore }) =>
    [
      fondo('#1b2440'),
      ...serie(24, (i) => linea(`M0 ${18 + i * 38}H600`, '#3a4a78', 1)),
      linea('M96 0V900', '#d2495b', 1.6),
      p('M392 296L250 566H336L268 850L486 494H386L456 296Z', '#ffd447'),
      ...serie(26, (i) =>
        linea(
          `M${120 + sorte(`px${i}`) * 440} ${320 + sorte(`py${i}`) * 480}l-9 26`,
          '#7f93cf',
          2.4,
          TONDO,
        ),
      ),
      tt(righe, 120, 126, 52, 66, { f: 'macchina', w: 700, c: '#f6f2e4' }),
      t(autore, 120, 246, 23, { f: 'macchina', c: '#ffd447' }),
      t(editore, 120, 866, 18, { f: 'macchina', c: '#9fb0e0' }),
    ].join(''),
  api: ({ righe, autore, editore }) => {
    const esagono = (x: number, y: number, k: number, c: string, altro = '') =>
      p(
        `M${serie(6, (i) => `${n(x + k * Math.cos((Math.PI * (2 * i + 1)) / 6))} ${n(y + k * Math.sin((Math.PI * (2 * i + 1)) / 6))}`).join('L')}Z`,
        c,
        altro,
      );
    const toni = ['#f2a71b', '#e58a0b', '#f7c04a', '#c96a07', '#fbd987'];
    const ape = g(
      'scale(1.25)',
      p('M-6-8C-34-44-52-22-10 0ZM8-8C36-44 54-22 12 0Z', '#fff7e0', 'opacity=".92"'),
      `<ellipse cx="1" cy="10" rx="13" ry="23" fill="#2b1a0a"/>`,
      r(-11, 4, 24, 5, '#f7c04a'),
      r(-11, 15, 24, 5, '#f7c04a'),
      cerchio(1, -14, 8, '#2b1a0a'),
    );
    return [
      fondo('#2b1a0a'),
      ...serie(9, (y) =>
        serie(7, (x) => {
          const s = sorte(`e${x}-${y}`);
          return s < 0.12
            ? ''
            : esagono(
                x * 98 + (y % 2) * 49 - 6,
                330 + y * 85 - 56,
                53,
                toni[Math.floor(s * 97) % 5] ?? '',
              );
        }).join(''),
      ),
      r(0, 0, 600, 300, '#fff3d0'),
      g('translate(496 292) rotate(24)', ape),
      g('translate(150 560) rotate(-40)', ape),
      g('translate(402 726) rotate(70)', ape),
      tt(righe, 44, 98, 70, 70, { f: 'cochin', w: 700, c: '#2b1a0a', s: -1 }),
      t(autore, 44, 236, 28, { f: 'cochin', i: true, c: '#a34e00' }),
      r(0, 846, 600, 54, '#2b1a0a'),
      t(editore, 300, 880, 19, { f: 'cochin', c: '#f7c04a', a: 'middle', s: 2 }),
    ].join('');
  },
  scale: ({ righe, autore, editore }) => {
    const gradino = (x: number, y: number) =>
      [
        p(`M${x} ${y}l60-34l60 34l-60 34Z`, '#ffd9cf'),
        p(`M${x} ${y}l60 34v68l-60-34Z`, '#d94f4f'),
        p(`M${x + 60} ${y + 34}l60-34v68l-60 34Z`, '#8f2440'),
      ].join('');
    return [
      fondo('#f28c7c'),
      ...serie(5, (f) =>
        serie(9, (i) =>
          gradino(
            -90 + f * 0 + i * 60 + (f % 2 ? 60 : 0),
            250 + f * 168 + (f % 2 ? i * -34 + 236 : i * 34 - 40),
          ),
        ).join(''),
      ).slice(0, 4),
      cerchio(436, 344, 13, '#2a1030'),
      p('M424 402q12-52 24 0Z', '#2a1030'),
      r(0, 0, 600, 216, '#2a1030'),
      tt(righe, 40, 88, 68, 72, { w: 700, c: '#ffd9cf', s: -1 }),
      r(0, 836, 600, 64, '#2a1030'),
      t(autore, 40, 876, 23, { c: '#ffd9cf' }),
      t(editore, 560, 876, 17, { c: '#f28c7c', a: 'end' }),
    ].join('');
  },
  fiume: ({ righe, autore, editore }) => {
    const strati = ['#e8efcf', '#c9dca4', '#9dc183', '#6b9f6b', '#3f7a5b', '#24574a'];
    return [
      fondo('#fbf7e6'),
      ...strati.map((c, i) =>
        p(
          `M0 ${318 + i * 92}C120 ${250 + i * 96} 210 ${400 + i * 84} 330 ${330 + i * 92}S520 ${260 + i * 104} 600 ${330 + i * 88}V900H0Z`,
          c,
        ),
      ),
      p(
        'M322 330C250 420 470 470 392 560S150 640 214 742S470 800 430 900H560C566 800 330 770 330 700S540 640 506 536S346 430 372 336Z',
        '#2f86a6',
      ),
      linea(
        'M346 352C300 420 500 480 440 566S210 650 262 730S500 800 494 900',
        '#bfe3ea',
        4,
        'stroke-dasharray="46 22" stroke-linecap="round"',
      ),
      cerchio(118, 306, 34, '#f2b134'),
      tt(righe, 46, 116, 74, 74, { f: 'baskerville', w: 700, c: '#24574a', s: -1 }),
      t(autore, 46, 858, 26, { f: 'baskerville', c: '#fbf7e6' }),
      t(editore, 46, 884, 16, { f: 'baskerville', i: true, c: '#c9dca4' }),
    ].join('');
  },
  galline: ({ righe, autore, editore }) => {
    const gallina = (i: number) => {
      const c = ['#fff4e0', '#f2b134', '#7a2e1d', '#fff4e0'][i % 4] ?? '';
      const occhio = i % 4 === 2 ? '#fff4e0' : '#221511';
      return [
        p(
          'M-52 10C-66-34-50-46-40-18C-20 0 6-6 16-40C20-62 48-62 48-36C50 6 34 46-4 46C-34 46-48 34-52 10Z',
          c,
        ),
        p('M22-58q2-14 9-4q6-12 11 0q9-6 7 8Z', '#e5383b'),
        p('M48-40l20 7l-20 7Z', '#f77f00'),
        cerchio(36, -40, 3.6, occhio),
        linea('M-10 46v20m-7 0h15M10 45v21m-7 0h15', '#f77f00', 4, TONDO),
        linea('M-26 10q20 24 40 2', occhio, 3.4, TONDO),
      ].join('');
    };
    const posti = [
      [118, 398],
      [300, 398],
      [482, 398],
      [118, 542],
      [300, 542],
      [482, 542],
      [118, 686],
      [300, 686],
      [482, 686],
      [208, 826],
      [392, 826],
    ];
    return [
      fondo('#1f7a8c'),
      ...posti.map(([x = 0, y = 0], i) =>
        g(`translate(${x} ${y}) scale(${i === 7 ? -1 : 1} 1)`, gallina(i)),
      ),
      tt(righe, 300, 104, 66, 66, { f: 'rockwell', w: 700, c: '#fff4e0', a: 'middle', s: -1 }),
      t(autore, 300, 294, 25, { f: 'rockwell', c: '#f2b134', a: 'middle' }),
      t(editore, 584, 884, 15, { f: 'rockwell', c: '#fff4e0', a: 'end' }),
    ].join('');
  },
  cartografo: ({ righe, autore, editore }) =>
    [
      fondo('#0e1b33'),
      ...serie(13, (i) => {
        const k = 1 + i * 0.32;
        const [x, y] = [330, 600];
        return linea(
          `M${n(x - 62 * k)} ${n(y + 8 * k)}C${n(x - 70 * k)} ${n(y - 52 * k)} ${n(x - 6 * k)} ${n(y - 70 * k)} ${n(x + 30 * k)} ${n(y - 44 * k)}S${n(x + 84 * k)} ${n(y + 10 * k)} ${n(x + 48 * k)} ${n(y + 40 * k)}S${n(x - 54 * k)} ${n(y + 66 * k)} ${n(x - 62 * k)} ${n(y + 8 * k)}Z`,
          i % 4 ? '#5d7fb8' : '#e8b86b',
          i % 4 ? 1.6 : 2.6,
        );
      }),
      cerchio(328, 596, 32, '#f7ecd0'),
      cerchio(341, 588, 27, '#0e1b33'),
      ...serie(34, (i) =>
        cerchio(sorte(`sx${i}`) * 600, sorte(`sy${i}`) * 330, 1 + sorte(`sr${i}`) * 1.6, '#f7ecd0'),
      ),
      r(22, 22, 556, 856, 'none', 'stroke="#e8b86b" stroke-width="2"'),
      tt(righe, 300, 128, 72, 76, { f: 'optima', w: 700, c: '#f7ecd0', a: 'middle' }),
      t(autore, 300, 256, 26, { f: 'optima', c: '#e8b86b', a: 'middle', s: 1 }),
      r(196, 836, 208, 34, '#0e1b33'),
      t(editore, 300, 858, 18, { f: 'optima', c: '#f7ecd0', a: 'middle', s: 1 }),
    ].join(''),
  limoni: ({ righe, autore, editore }) => {
    const limone = (i: number) =>
      g(
        `rotate(${(i * 67) % 360})`,
        p(
          'M-58 0C-50-10-46-40 0-42C40-42 48-14 62-2C50 12 42 42 0 42C-44 40-50 10-58 0Z',
          '#ffd60a',
        ),
        p('M-30-22C-14-34 12-34 26-24C10-26-14-24-30-22Z', '#fff3a3'),
        p('M-54-2C-84-34-92-8-58 4Z', '#2d936c'),
      );
    return [
      fondo('#1d4e89'),
      ...serie(30, (i) =>
        g(
          `translate(${(i % 5) * 142 + (Math.floor(i / 5) % 2) * 70 - 18} ${Math.floor(i / 5) * 166 + 36})`,
          limone(i),
        ),
      ),
      r(76, 262, 448, 326, '#fdf6e3'),
      r(88, 274, 424, 302, 'none', 'stroke="#1d4e89" stroke-width="2.5"'),
      tt(righe, 300, 350, 60, 60, { f: 'bodoni', w: 700, c: '#1d4e89', a: 'middle' }),
      t(autore, 300, 512, 25, { f: 'bodoni', c: '#2d936c', a: 'middle' }),
      t(editore, 300, 552, 17, { f: 'bodoni', i: true, c: '#1d4e89', a: 'middle' }),
    ].join('');
  },
  quartoPiano: ({ righe, autore, editore }) =>
    [
      fondo('#232021'),
      ...serie(35, (i) => {
        const [x, y] = [44 + (i % 5) * 106, 300 + Math.floor(i / 5) * 82];
        const s = sorte(`f${i}`);
        const piano = Math.floor(i / 5) === 3;
        const c = piano ? '#ff9f1c' : s < 0.2 ? '#6b5f52' : '#38332f';
        return [
          r(x, y, 78, 58, c),
          linea(`M${x + 39} ${y}v58`, '#232021', 4),
          piano && i % 5 === 2
            ? p(`M${x + 14} ${y + 58}q-2-28 8-30a8 8 0 1 1 6 0q10 4 8 30Z`, '#232021')
            : '',
        ].join('');
      }),
      r(0, 868, 600, 32, '#ff9f1c'),
      tt(righe, 44, 110, 84, 78, { f: 'din', w: 700, c: '#f5efe6' }),
      t(autore, 44, 262, 30, { f: 'din', c: '#ff9f1c', s: 1 }),
      t(editore, 556, 891, 20, { f: 'din', c: '#232021', a: 'end', s: 1 }),
    ].join(''),
  naufragio: ({ righe, autore, editore }) =>
    [
      fondo('#efe3cb'),
      g(
        'translate(300 470) rotate(-32)',
        p('M-210-20H170L214-64V20Q190 96 120 100H-150Q-196 60-210-20Z', '#a4243b'),
        r(-120, -76, 190, 56, '#273043'),
        r(-84, -146, 38, 70, '#a4243b'),
        r(4, -146, 38, 70, '#a4243b'),
        r(-84, -146, 38, 16, '#273043'),
        r(4, -146, 38, 16, '#273043'),
        ...serie(6, (i) => cerchio(-150 + i * 52, 22, 10, '#efe3cb')),
        linea('M-110-54H60', '#efe3cb', 5, 'stroke-dasharray="14 12"'),
      ),
      p('M0 566H600V840H0Z', '#efe3cb'),
      ...serie(9, (i) =>
        linea(
          `M-20 ${540 + i * 32}q38 ${-26 - i} 76 0t76 0t76 0t76 0t76 0t76 0t76 0t76 0t76 0`,
          '#273043',
          2 + i * 0.8,
          i ? '' : 'opacity=".6"',
        ),
      ),
      ...[
        [64, 470, '1'],
        [540, 396, '2'],
        [110, 330, '3'],
        [404, 262, '4'],
      ].map(
        ([x, y, q]) =>
          cerchio(+(x ?? 0), +(y ?? 0), 17, 'none', 'stroke="#273043" stroke-width="2"') +
          t(String(q), +(x ?? 0), +(y ?? 0) + 7, 20, { f: 'bodoni', c: '#273043', a: 'middle' }),
      ),
      linea(
        'M81 470H140M523 396H484M127 330H176M387 262H322',
        '#273043',
        1.6,
        'stroke-dasharray="4 5"',
      ),
      tt(righe, 300, 98, 64, 68, { f: 'bodoni', c: '#273043', a: 'middle' }),
      t(autore, 300, 214, 25, { f: 'bodoni', i: true, c: '#a4243b', a: 'middle' }),
      r(0, 836, 600, 64, '#273043'),
      t(editore.toUpperCase(), 300, 875, 17, { f: 'bodoni', c: '#efe3cb', a: 'middle', s: 5 }),
    ].join(''),
  treLune: ({ righe, autore, editore }) =>
    [
      fondo('#3c1a5b'),
      cerchio(212, 400, 158, '#f7b2ad'),
      cerchio(388, 470, 158, '#fcd581', 'opacity=".86"'),
      cerchio(262, 610, 158, '#9ad1d4', 'opacity=".84"'),
      cerchio(150, 352, 16, '#e58f8a'),
      cerchio(246, 338, 9, '#e58f8a'),
      cerchio(456, 440, 13, '#d9ac4b'),
      tt(righe, 48, 116, 72, 76, { f: 'didot', c: '#fdf0ff', s: -1 }),
      t(autore, 48, 838, 27, { f: 'didot', c: '#fdf0ff' }),
      t(editore, 552, 838, 18, { f: 'didot', i: true, c: '#fcd581', a: 'end' }),
    ].join(''),
  faro: ({ righe, autore, editore }) =>
    [
      fondo('#6d8ea0'),
      p('M308 318L0 210V430Z', '#5f7f91'),
      p('M332 318L600 226V410Z', '#5f7f91'),
      ...serie(4, (i) =>
        p(
          `M0 ${716 + i * 48}Q150 ${690 + i * 48} 300 ${716 + i * 48}T600 ${716 + i * 48}V900H0Z`,
          ['#3d5a6c', '#33495a', '#263847', '#1a2733'][i] ?? '',
        ),
      ),
      p('M270 746L290 356H350L370 746Z', '#f4efe6'),
      p('M283 490L287 420H353L357 490ZM276 630L280 560H360L364 630Z', '#c8553d'),
      r(276, 344, 88, 14, '#1a2733'),
      r(292, 292, 56, 52, '#2c3f4d'),
      p('M284 292L320 256L356 292Z', '#1a2733'),
      p('M180 760Q260 690 330 734T470 768V800H180Z', '#1a2733'),
      tt(righe, 300, 92, 66, 70, { w: 500, c: '#f4efe6', a: 'middle', s: -1 }),
      t(autore, 300, 842, 25, { c: '#f4efe6', a: 'middle' }),
      t(editore, 300, 874, 16, { c: '#9fb8c6', a: 'middle', s: 1 }),
    ].join(''),
  polo: ({ righe, autore, editore }) =>
    [
      fondo('#d5efe6'),
      p('M0 700L90 640L170 690L280 628L400 684L500 636L600 690V900H0Z', '#ffffff'),
      p('M90 640L120 700L170 690ZM280 628L320 700L400 684ZM500 636L520 700L600 690Z', '#a9d6e0'),
      p('M176 690V470A124 124 0 0 1 424 470V690Z', '#f1fbf6', 'stroke="#22577a" stroke-width="5"'),
      p('M186 690V620Q300 590 414 620V690Z', '#6f4518'),
      linea('M300 612C300 540 296 500 304 410', '#38a3a5', 7, TONDO),
      ...[
        [300, 566, 1],
        [300, 536, -1],
        [301, 500, 1],
        [301, 470, -1],
      ].map(([x = 0, y = 0, k = 1]) =>
        p(
          `M${x} ${y}q${k * 34}-46 ${k * 82}-34q${-k * 22} 46 ${-k * 82} 34Z`,
          k > 0 ? '#38a3a5' : '#57cc99',
        ),
      ),
      ...serie(6, (i) =>
        g(
          `translate(304 396) rotate(${i * 60})`,
          `<ellipse cx="0" cy="-24" rx="12" ry="22" fill="#ef476f"/>`,
        ),
      ),
      cerchio(304, 396, 11, '#ffd166'),
      linea('M204 480A96 96 0 0 1 262 384', '#ffffff', 9, TONDO),
      r(156, 684, 288, 20, '#22577a', 'rx="6"'),
      tt(righe, 300, 104, 68, 72, { f: 'hoefler', w: 700, c: '#22577a', a: 'middle', s: -1 }),
      t(autore, 300, 236, 27, { f: 'hoefler', i: true, c: '#22577a', a: 'middle' }),
      t(editore, 300, 862, 19, { f: 'hoefler', c: '#22577a', a: 'middle' }),
    ].join(''),
  nuotatori: ({ righe, autore, editore }) =>
    [
      fondo('#062c43'),
      ...serie(4, (i) =>
        serie(20, (k) =>
          r(70 + i * 150, k * 46 + 4, 12, 34, k % 5 ? '#f4d35e' : '#ee964b', 'rx="5"'),
        ).join(''),
      ),
      ...serie(40, (i) =>
        linea(
          `M${sorte(`ax${i}`) * 560} ${sorte(`ay${i}`) * 900}q18-12 36 0t36 0`,
          '#0f7ea3',
          3,
          `${TONDO} opacity=".6"`,
        ),
      ),
      g(
        'translate(300 560) rotate(8)',
        p(
          'M-14-40C-22-12-20 60-10 128L-26 214L-10 216L2 140L16 214L32 210L18 126C24 60 24-12 16-40Z',
          '#f7c59f',
        ),
        p('M-14 60C-12 96-12 112-10 128L18 126C20 104 21 84 21 60Z', '#ee4266'),
        cerchio(1, -62, 22, '#ee4266'),
        linea('M-14-34C-46-60-50-110-22-146M16-34C52-14 66 20 62 60', '#f7c59f', 13, TONDO),
      ),
      p('M0 0H600V268L0 330Z', '#54c6eb'),
      tt(righe, 40, 104, 56, 64, { f: 'avenir', w: 800, c: '#062c43', s: -2 }),
      r(0, 800, 600, 100, '#062c43'),
      t(autore, 40, 858, 25, { f: 'avenir', w: 600, c: '#ffffff' }),
      t(editore, 560, 858, 17, { f: 'avenir', w: 500, c: '#54c6eb', a: 'end' }),
    ].join(''),
  rondini: ({ righe, autore, editore }) =>
    [
      fondo('#f7e7ce'),
      cerchio(406, 540, 168, '#e63946'),
      ...[1, 2, 3, 4].flatMap((q, f) =>
        serie(q, (i) =>
          g(
            `translate(${190 + f * 92} ${470 + i * 104 - f * 52 + 60}) rotate(-14) scale(.92)`,
            rondine('#1d3557'),
          ),
        ),
      ),
      ...serie(4, (i) =>
        t(['1', '+2', '+3', '+4'][i] ?? '', 190 + i * 92, 786, 26, {
          f: 'optima',
          c: '#1d3557',
          a: 'middle',
        }),
      ),
      linea('M150 754H510', '#1d3557', 1.6),
      tt(righe, 46, 114, 66, 70, { f: 'optima', w: 700, c: '#1d3557', s: -1 }),
      t(autore, 46, 262, 26, { f: 'optima', c: '#e63946' }),
      t(editore, 46, 858, 18, { f: 'optima', c: '#1d3557' }),
    ].join(''),
  bottoni: ({ righe, autore, editore }) => {
    const colori = [
      '#bc4749',
      '#386641',
      '#f2e8cf',
      '#6a994e',
      '#264653',
      '#e9c46a',
      '#7b2d59',
      '#f4a261',
    ];
    const bottone = (x: number, y: number, k: number, i: number) => {
      const c = colori[i % 8] ?? '';
      const fori =
        i % 3
          ? [
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1],
            ]
          : [
              [-1, 0],
              [1, 0],
            ];
      return [
        cerchio(x + 3, y + 5, k, '#00000030'),
        cerchio(x, y, k, c),
        cerchio(x, y, k * 0.74, 'none', `stroke="#00000040" stroke-width="${n(k * 0.07)}"`),
        ...fori.map(([a = 0, b = 0]) =>
          cerchio(x + a * k * 0.22, y + b * k * 0.22, k * 0.11, '#1a1a1a'),
        ),
      ].join('');
    };
    const posti: [number, number, number][] = [
      [96, 392, 66],
      [232, 366, 48],
      [352, 410, 70],
      [500, 380, 58],
      [170, 512, 54],
      [292, 542, 46],
      [430, 540, 62],
      [552, 506, 40],
      [70, 620, 58],
      [206, 650, 68],
      [348, 660, 56],
      [488, 672, 64],
      [108, 762, 60],
      [264, 792, 50],
      [396, 790, 60],
      [530, 806, 52],
      [570, 604, 30],
      [40, 500, 34],
    ];
    return [
      fondo('#cfd2cd'),
      ...serie(75, (i) => r(0, i * 12, 600, 1.4, '#b9bdb7')),
      ...serie(50, (i) => r(i * 12, 0, 1.4, 900, '#b9bdb7')),
      ...posti.map(([x, y, k], i) => bottone(x, y, k, i * 3 + (i % 5))),
      tt(righe, 40, 100, 66, 68, { f: 'cochin', w: 700, c: '#2a2a2a', s: -1 }),
      t(autore, 40, 236, 27, { f: 'cochin', i: true, c: '#bc4749' }),
      t(editore, 560, 236, 18, { f: 'cochin', c: '#2a2a2a', a: 'end' }),
    ].join('');
  },
  orePerse: ({ righe, autore, editore }) => {
    const orologio = (x: number, y: number, k: number, ore: number, minuti: number, c: string) =>
      g(
        `translate(${x} ${y})`,
        cerchio(0, 0, k, c),
        cerchio(0, 0, k * 0.86, '#fefae0'),
        ...serie(12, (i) =>
          g(`rotate(${i * 30})`, r(-1.6, -k * 0.78, 3.2, k * (i % 3 ? 0.08 : 0.16), '#283618')),
        ),
        g(
          `rotate(${ore * 30 + minuti / 2})`,
          r(-3.4, -k * 0.46, 6.8, k * 0.54, '#283618', 'rx="3"'),
        ),
        g(`rotate(${minuti * 6})`, r(-2.2, -k * 0.68, 4.4, k * 0.78, '#bc6c25', 'rx="2"')),
        cerchio(0, 0, 5, '#283618'),
      );
    return [
      fondo('#606c38'),
      orologio(172, 430, 118, 10, 8, '#283618'),
      orologio(420, 380, 82, 4, 40, '#dda15e'),
      orologio(448, 598, 122, 7, 22, '#bc6c25'),
      orologio(206, 672, 96, 1, 50, '#dda15e'),
      orologio(330, 500, 34, 11, 30, '#fefae0'),
      orologio(64, 582, 42, 6, 5, '#bc6c25'),
      orologio(350, 772, 48, 3, 15, '#283618'),
      orologio(534, 778, 38, 9, 45, '#dda15e'),
      tt(righe, 300, 106, 72, 74, { f: 'baskerville', c: '#fefae0', a: 'middle' }),
      t(autore, 300, 234, 26, { f: 'baskerville', i: true, c: '#dda15e', a: 'middle' }),
      t(editore, 300, 872, 18, { f: 'baskerville', c: '#fefae0', a: 'middle', s: 1 }),
    ].join('');
  },
  marmo: ({ righe, autore, editore }) =>
    [
      `<filter id="marmo" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".0042 .0085" numOctaves="6" seed="11"/><feColorMatrix values="0 0 0 0 .30  0 0 0 0 .33  0 0 0 0 .38  9 0 0 0 -4.4"/></filter>`,
      fondo('#edebe6'),
      g(
        'rotate(-28 300 450) translate(-300 -200) scale(1.9 1.4)',
        r(0, 0, 640, 900, '#000', 'filter="url(#marmo)" opacity=".62"'),
      ),
      linea(
        'M-10 700C120 620 180 660 300 540S470 330 620 300M-10 260C90 300 160 210 260 230S420 120 610 90',
        '#5d6470',
        2.4,
        'opacity=".55"',
      ),
      r(0, 520, 452, 250, '#1a1a1d'),
      tt(righe, 40, 590, 62, 64, { f: 'didot', c: '#ffffff' }),
      r(40, 680, 60, 4, '#c9a227'),
      t(autore, 40, 726, 24, { f: 'didot', c: '#e6d9a8' }),
      t(editore, 556, 862, 18, { f: 'didot', c: '#1a1a1d', a: 'end' }),
    ].join(''),
  montagne: ({ righe, autore, editore }) => {
    const monte = (x: number, y: number, k: number, c1: string, c2: string) =>
      p(`M${x - k} ${y}L${x} ${y - k * 1.2}L${x + k * 0.2} ${y}Z`, c1) +
      p(`M${x} ${y - k * 1.2}L${x + k} ${y}H${x + k * 0.2}Z`, c2);
    return [
      fondo('#ffb703'),
      cerchio(454, 330, 62, '#fff3d6'),
      monte(150, 660, 190, '#8ecae6', '#5fa8c9'),
      monte(430, 660, 230, '#219ebc', '#17809a'),
      monte(286, 760, 220, '#fb8500', '#d86f00'),
      monte(520, 790, 170, '#ffd166', '#e0a92e'),
      monte(90, 830, 180, '#126782', '#0c4f65'),
      monte(350, 900, 230, '#023047', '#01202f'),
      p('M0 790L70 900H0ZM600 760V900H470Z', '#023047'),
      tt(righe, 44, 108, 78, 80, { w: 700, c: '#023047', s: -2 }),
      t(autore, 44, 246, 27, { c: '#023047' }),
      t(editore, 556, 872, 17, { c: '#ffb703', a: 'end' }),
    ].join('');
  },
  pioggia: ({ righe, autore, editore }) =>
    [
      fondo('#457b9d'),
      ...serie(70, (i) => {
        const [x, y] = [sorte(`gx${i}`) * 600, 250 + sorte(`gy${i}`) * 420];
        return Math.abs(x - 300) < 190 && y > 600
          ? ''
          : p(`M${n(x)} ${n(y + 26)}q-8-10 0-32q8 22 0 32Z`, i % 4 ? '#a8dadc' : '#f1faee');
      }),
      p(
        'M110 640C120 800 480 800 490 640Q458 668 427 640Q395 668 363 640Q332 668 300 640Q268 668 237 640Q205 668 173 640Q142 668 110 640Z',
        '#e63946',
      ),
      p(
        'M237 640Q268 668 300 640Q332 668 363 640C366 700 340 758 300 760C260 758 234 700 237 640Z',
        '#c1272f',
      ),
      linea('M300 760V480C300 440 244 440 244 480', '#1d3557', 9, TONDO),
      tt(righe, 300, 110, 74, 76, { f: 'gill', w: 700, c: '#f1faee', a: 'middle' }),
      t(autore, 300, 838, 27, { f: 'gill', c: '#f1faee', a: 'middle' }),
      t(editore, 300, 870, 18, { f: 'gill', c: '#a8dadc', a: 'middle' }),
    ].join(''),
  silenzi: ({ righe, autore, editore }) =>
    [
      fondo('#d8cfc4'),
      r(0, 0, 26, 900, '#8c2f39'),
      tt(righe, 64, 116, 68, 72, { f: 'hoefler', w: 700, c: '#2b2a28', s: -1 }),
      linea('M64 356H556', '#2b2a28', 2),
      ...[
        ['silènzio¹', 's. m. Quello di mio nonno, a tavola.'],
        ['silènzio²', 's. m. Quello dopo il telefono.'],
        ['silènzio³', 's. m. Della casa, ad agosto.'],
        ['silènzio⁴', 's. m. Vedi: madre.'],
      ].flatMap(([voce = '', senso = ''], i) => [
        t(voce, 64, 414 + i * 92, 30, { f: 'hoefler', w: 700, c: '#8c2f39' }),
        t(senso, 64, 446 + i * 92, 23, { f: 'hoefler', i: true, c: '#2b2a28' }),
      ]),
      r(360, 672, 60, 14, '#2b2a28', 'opacity="0"'),
      ...serie(3, (i) => cerchio(84 + i * 52, 776, 13, '#2b2a28')),
      t(autore, 64, 858, 26, { f: 'hoefler', c: '#2b2a28' }),
      t(editore, 556, 858, 18, { f: 'hoefler', c: '#8c2f39', a: 'end' }),
    ].join(''),
  ombrelli: ({ righe, autore, editore }) => {
    const ombrello = (x: number, y: number, k: number, a: string, b: string, giro: number) =>
      g(
        `translate(${x} ${y}) rotate(${giro})`,
        ...serie(8, (i) =>
          g(
            `rotate(${i * 45})`,
            p(
              `M0 0L${n(-k * 0.383)} ${n(-k * 0.924)}Q0 ${n(-k * 0.84)} ${n(k * 0.383)} ${n(-k * 0.924)}Z`,
              i % 2 ? a : b,
            ),
          ),
        ),
        cerchio(0, 0, k * 0.07, '#f8f4e3'),
      );
    return [
      fondo('#2d3142'),
      ...serie(60, (i) =>
        linea(`M${sorte(`ox${i}`) * 600} ${sorte(`oy${i}`) * 900}l-6 22`, '#4f5d75', 2.4, TONDO),
      ),
      ombrello(130, 392, 100, '#4f5d75', '#5d6d88', 10),
      ombrello(330, 356, 82, '#bfc0c0', '#a9aaab', 30),
      ombrello(508, 430, 104, '#4f5d75', '#5d6d88', 0),
      ombrello(262, 540, 104, '#ef8354', '#f4a582', 16),
      ombrello(86, 610, 86, '#bfc0c0', '#a9aaab', 5),
      ombrello(446, 634, 98, '#5d6d88', '#4f5d75', 22),
      ombrello(230, 748, 92, '#4f5d75', '#5d6d88', 40),
      ombrello(392, 812, 74, '#bfc0c0', '#a9aaab', 12),
      ombrello(556, 792, 88, '#4f5d75', '#5d6d88', 34),
      p('M0 0H600V250H0Z', '#2d3142'),
      tt(righe, 44, 106, 62, 70, { f: 'avenir', w: 800, c: '#ffffff', s: -2 }),
      t(autore, 44, 226, 26, { f: 'avenir', w: 500, c: '#ef8354' }),
      t(editore, 28, 876, 17, { f: 'avenir', w: 600, c: '#ffffff' }),
    ].join('');
  },
  volpe: ({ righe, autore, editore }) =>
    [
      fondo('#84a59d'),
      r(100, 300, 400, 520, '#52665f'),
      r(118, 318, 364, 502, '#f7ede2'),
      r(118, 318, 78, 502, '#c9d5d0'),
      r(404, 318, 78, 502, '#c9d5d0'),
      linea('M196 318V820M404 318V820', '#52665f', 4),
      p(
        'M232 470L252 396L290 446H314L350 396L370 470C372 520 336 560 301 580C266 560 230 520 232 470Z',
        '#e76f51',
      ),
      p(
        'M232 470C262 474 286 510 301 580C266 560 230 520 232 470ZM370 470C340 474 316 510 301 580C336 560 372 520 370 470Z',
        '#fff8f0',
      ),
      p('M250 412L258 446L276 440ZM352 412L344 446L326 440Z', '#52332a'),
      cerchio(275, 492, 6, '#2b1d18'),
      cerchio(327, 492, 6, '#2b1d18'),
      p('M290 566h22l-11 15Z', '#2b1d18'),
      p('M250 820C240 700 268 622 301 590C334 622 362 700 352 820Z', '#e76f51'),
      p('M276 820C276 740 288 690 301 660C314 690 326 740 326 820Z', '#fff8f0'),
      p('M352 800C420 800 418 690 384 664C392 730 366 760 350 762Z', '#e76f51'),
      p('M384 664C408 684 412 712 404 734Q392 716 389 700Z', '#fff8f0'),
      ...['4', '3', '2', '1'].map(
        (q, i) =>
          cerchio(228 + i * 48, 276, 15, i === 1 ? '#f6bd60' : '#52665f') +
          t(q, 228 + i * 48, 283, 19, { c: i === 1 ? '#52332a' : '#f7ede2', a: 'middle', w: 700 }),
      ),
      tt(righe, 300, 100, 72, 76, { f: 'rockwell', w: 700, c: '#fff8f0', a: 'middle', s: -1 }),
      t(autore, 300, 226, 25, { f: 'rockwell', c: '#2f3e39', a: 'middle' }),
      t(editore, 300, 868, 18, { f: 'rockwell', c: '#fff8f0', a: 'middle' }),
    ].join(''),
  buio: ({ righe, autore, editore }) =>
    [
      fondo('#f5f3ee'),
      cerchio(300, 474, 212, '#0b0b0d'),
      linea('M84 726H516M300 726V690M180 690H420', '#0b0b0d', 5, TONDO),
      ...serie(21, (i) => linea(`M${100 + i * 20} 726v${i % 5 ? 12 : 24}`, '#0b0b0d', 2.4)),
      p('M300 758l-9 20h18Z', '#e4572e'),
      t(righe[0] ?? '', 48, 116, 82, { f: 'bodoni', c: '#0b0b0d', s: -2 }),
      t(righe[1] ?? '', 48, 194, 82, { f: 'bodoni', c: '#0b0b0d', s: -2 }),
      t('100 g', 300, 494, 62, { f: 'bodoni', i: true, c: '#f5f3ee', a: 'middle' }),
      t(autore, 48, 856, 26, { f: 'bodoni', c: '#0b0b0d' }),
      t(editore, 552, 856, 18, { f: 'bodoni', i: true, c: '#e4572e', a: 'end' }),
    ].join(''),
  balene: ({ righe, autore, editore }) =>
    [
      fondo('#f9dcc4'),
      cerchio(450, 330, 54, '#f08a4b'),
      p('M0 560Q150 470 330 540T600 510V900H0Z', '#f2c14e'),
      p(
        'M112 548C140 420 300 380 420 440C470 462 500 452 520 414C508 402 486 392 482 370C510 366 530 380 540 396C552 378 574 370 596 380C588 404 566 412 552 420C548 500 470 566 330 574C220 580 130 580 112 548Z',
        '#2f4858',
      ),
      p('M126 552C160 520 300 560 400 548C330 578 160 588 126 552Z', '#dfe7ea'),
      ...serie(6, (i) => linea(`M${160 + i * 32} ${556 + (i % 2) * 2}q14 8 26 8`, '#2f4858', 2)),
      cerchio(176, 506, 6, '#f9dcc4'),
      p('M262 556C270 600 300 622 330 624C324 596 314 574 306 560Z', '#243844'),
      linea(
        'M224 408C222 372 200 356 178 358M228 408C232 368 252 352 276 356',
        '#7fb7be',
        6,
        TONDO,
      ),
      p('M0 640Q200 560 380 636T600 610V900H0Z', '#e09f3e'),
      ...serie(46, (i) => {
        const [x, y] = [sorte(`bx${i}`) * 600, 690 + sorte(`by${i}`) * 130];
        return linea(`M${n(x)} ${n(y)}v-34m0 8l-7-9m7 17l7-9m-7 17l-7-9`, '#9e5a1c', 2.6, TONDO);
      }),
      tt(righe, 46, 116, 74, 76, { f: 'baskerville', w: 700, c: '#2f4858', s: -1 }),
      t(autore, 46, 246, 28, { f: 'baskerville', c: '#9e5a1c' }),
      t(editore, 300, 868, 20, { f: 'baskerville', w: 700, c: '#fff4e6', a: 'middle' }),
    ].join(''),
  formiche: ({ righe, autore, editore }) => {
    const formica = `${cerchio(0, 0, 8, '#1b1212')}<ellipse cx="17" cy="0" rx="9" ry="6" fill="#1b1212"/><ellipse cx="38" cy="-2" rx="14" ry="10" fill="#1b1212"/>${linea('M12 4l-8 14M18 5l0 15M24 4l8 14M-4-6l-8-12M2-7l0-13', '#1b1212', 2.6, TONDO)}`;
    return [
      fondo('#fbe8a6'),
      p('M130 820L220 300H380L470 820Z', '#fff7d6'),
      ...[0, 1].map((k) =>
        g(
          k ? 'translate(600 0) scale(-1 1)' : 'translate(0 0)',
          p('M0 250H250C240 420 190 560 96 640C110 720 116 780 112 830H0Z', '#9d0208'),
          ...serie(5, (i) =>
            linea(
              `M${20 + i * 48} 250C${20 + i * 44} 430 ${14 + i * 30} 560 ${10 + i * 20} ${i < 3 ? 830 : 640}`,
              '#6a040f',
              5,
            ),
          ),
          r(74, 612, 52, 14, '#ffba08', 'rx="7" transform="rotate(-38 100 620)"'),
        ),
      ),
      p(`M0 210H600V262${serie(10, () => `q-30 44-60 0`).join('')}Z`, '#d00000'),
      r(0, 820, 600, 80, '#6a040f'),
      ...[
        [214, 798],
        [284, 798],
        [354, 798],
      ].map(([x, y]) => g(`translate(${x} ${y})`, formica)),
      g('translate(286 690) scale(1.3)', formica),
      cerchio(266, 662, 13, '#ffba08'),
      r(0, 0, 600, 212, '#1b1212'),
      tt(righe, 300, 92, 72, 76, { f: 'hoefler', w: 700, c: '#ffba08', a: 'middle' }),
      t(autore, 40, 868, 25, { f: 'hoefler', c: '#ffe9a8' }),
      t(editore, 560, 868, 18, { f: 'hoefler', i: true, c: '#ffe9a8', a: 'end' }),
    ].join('');
  },
  fermi: ({ righe, autore, editore }) =>
    [
      fondo('#2a9d8f'),
      p('M60 640H380V548L556 700L380 852V760H60Z', '#264653'),
      p(
        'M60 640H380V548L556 700L380 852V760H60Z',
        'none',
        'stroke="#e9c46a" stroke-width="5" transform="translate(-14 -14)"',
      ),
      tt(righe, 44, 150, 118, 108, { f: 'din', w: 700, c: '#fdf6e3', s: -1 }),
      t(autore, 84, 712, 30, { f: 'din', c: '#e9c46a', s: 1 }),
      t(editore, 44, 872, 21, { f: 'din', c: '#fdf6e3', s: 1 }),
    ].join(''),
  acquaAlta: ({ righe, autore, editore }) =>
    [
      fondo('#e8ddcb'),
      r(0, 262, 600, 24, '#5c4033'),
      ...serie(5, (i) => r(46 + i * 122, 286, 14, 330, '#5c4033')),
      p('M0 262L60 214H540L600 262Z', '#7d5a48'),
      r(150, 330, 300, 104, '#0b3954'),
      t('3', 206, 414, 96, { f: 'futura', w: 700, c: '#ffffff', a: 'middle' }),
      t('BINARIO', 252, 398, 34, { f: 'futura', c: '#ffffff', s: 2 }),
      linea('M200 286V330M400 286V330', '#5c4033', 5),
      cerchio(500, 470, 36, '#ffffff', 'stroke="#0b3954" stroke-width="6"'),
      linea('M500 470V446M500 470L516 480', '#0b3954', 4, TONDO),
      ...serie(6, (i) =>
        p(
          `M0 ${566 + i * 58}q50 ${i % 2 ? -22 : 22} 100 0t100 0t100 0t100 0t100 0t100 0V900H0Z`,
          ['#7fc8c2', '#56b1ae', '#36949a', '#1f7785', '#135a6c', '#0b3954'][i] ?? '',
        ),
      ),
      g(
        'translate(300 566) rotate(-5)',
        p('M-66 0H66L46 34H-46Z', '#c1121f'),
        linea('M0 0V-74', '#5c4033', 5),
        p('M4-72L52-12H4Z', '#fffaf0'),
      ),
      tt(righe, 300, 92, 62, 66, { f: 'gill', w: 700, c: '#0b3954', a: 'middle' }),
      t(autore, 40, 858, 26, { f: 'gill', c: '#e8ddcb' }),
      t(editore, 560, 858, 18, { f: 'gill', c: '#7fc8c2', a: 'end' }),
    ].join(''),
  cucina: ({ righe, autore, editore }) => {
    const piatto = (x: number, y: number, k: number, vuoto: boolean) =>
      [
        cerchio(x + 4, y + 6, k, '#00000026'),
        cerchio(x, y, k, '#ffffff'),
        cerchio(x, y, k * 0.7, vuoto ? '#ffffff' : '#ffe8d6', 'stroke="#d8d2c8" stroke-width="3"'),
        linea(
          `M${x - k - 22} ${y - 44}v88m-8-88v26m16-26v26M${x + k + 20} ${y - 44}v88`,
          '#6c757d',
          5,
          TONDO,
        ),
      ].join('');
    return [
      fondo('#fffaf3'),
      ...serie(15, (y) =>
        serie(10, (x) =>
          (x + y) % 2
            ? ''
            : r(x * 60, y * 60, 60, 60, '#d62839', `opacity="${y % 2 ? 0.55 : 0.85}"`),
        ).join(''),
      ),
      piatto(172, 420, 86, true),
      piatto(430, 440, 86, true),
      piatto(172, 700, 86, true),
      piatto(430, 710, 86, false),
      cerchio(420, 700, 20, '#e09f3e'),
      cerchio(446, 722, 15, '#588157'),
      cerchio(440, 690, 11, '#d62839'),
      r(0, 40, 600, 226, '#fffaf3'),
      tt(righe, 300, 124, 74, 72, { f: 'cochin', w: 700, c: '#3d1f1f', a: 'middle', s: -1 }),
      t(autore, 300, 244, 25, { f: 'cochin', i: true, c: '#d62839', a: 'middle' }),
      r(190, 836, 220, 40, '#fffaf3'),
      t(editore, 300, 863, 19, { f: 'cochin', c: '#3d1f1f', a: 'middle' }),
    ].join('');
  },
  inverni: ({ righe, autore, editore }) => {
    const abete = (x: number, y: number, k: number, c: string) =>
      g(
        `translate(${x} ${y}) scale(${k})`,
        r(-6, -20, 12, 34, '#4a3728'),
        ...serie(
          4,
          (i) =>
            p(
              `M${-62 + i * 13} ${-20 - i * 46}L0 ${-104 - i * 46}L${62 - i * 13} ${-20 - i * 46}Z`,
              c,
            ) +
            p(
              `M${-34 + i * 7} ${-60 - i * 46}L0 ${-104 - i * 46}L${34 - i * 7} ${-60 - i * 46}Q0 ${-46 - i * 46} ${-34 + i * 7} ${-60 - i * 46}Z`,
              '#ffffff',
            ),
        ),
      );
    return [
      fondo('#a2c4e0'),
      cerchio(300, 372, 78, '#fefefe'),
      cerchio(300, 372, 104, '#fefefe', 'opacity=".3"'),
      p('M0 620L140 470L250 570L380 430L600 640V900H0Z', '#7ba6cb'),
      p('M140 470L104 508L146 502L176 502ZM380 430L340 474L384 468L424 472Z', '#ffffff'),
      p('M0 700Q200 610 400 680T600 660V900H0Z', '#dcebf7'),
      abete(66, 742, 0.82, '#1f4e5f'),
      abete(152, 712, 0.66, '#2b6777'),
      abete(236, 748, 0.9, '#1f4e5f'),
      abete(332, 716, 0.7, '#2b6777'),
      abete(408, 752, 0.94, '#1f4e5f'),
      abete(492, 722, 0.7, '#2b6777'),
      abete(560, 760, 0.84, '#1f4e5f'),
      p('M0 772Q260 712 600 780V900H0Z', '#ffffff'),
      ...serie(60, (i) =>
        cerchio(
          sorte(`nx${i}`) * 600,
          250 + sorte(`ny${i}`) * 560,
          1.6 + sorte(`nr${i}`) * 2.6,
          '#ffffff',
        ),
      ),
      tt(righe, 300, 112, 76, 78, { f: 'baskerville', c: '#143642', a: 'middle', s: -1 }),
      t(autore, 300, 240, 26, { f: 'baskerville', i: true, c: '#143642', a: 'middle' }),
      t(editore, 300, 868, 18, { f: 'baskerville', c: '#2b6777', a: 'middle', s: 1 }),
    ].join('');
  },
  nebbia: ({ righe, autore, editore }) =>
    [
      `<linearGradient id="nebbia" x2="0" y2="1"><stop stop-color="#b8b8c8"/><stop offset="1" stop-color="#f1eef0"/></linearGradient>`,
      fondo('url(#nebbia)'),
      ...serie(5, (i) =>
        p(
          `M0 ${560 + i * 56}Q${120 + i * 40} ${500 + i * 52} 300 ${556 + i * 50}T600 ${540 + i * 58}V900H0Z`,
          '#ffffff',
          'opacity=".34"',
        ),
      ),
      p('M300 560L110 398L262 470Z', '#ffffff'),
      p('M300 560L262 470L330 352L356 500Z', '#d9d4e4'),
      p('M330 352L478 250L356 500Z', '#ffffff'),
      p('M356 500L300 560L420 566Z', '#a49fbd'),
      p('M420 566L540 430L396 520Z', '#ece8f3'),
      p('M540 430L566 470L516 458Z', '#c5283d'),
      p('M300 560L356 500L330 640Z', '#8781a6'),
      p('M262 470L300 560L236 612Z', '#c9c3d9'),
      t(righe[0] ?? '', 556, 118, 52, { f: 'optima', c: '#3c3a50', a: 'end' }),
      tt(righe.slice(1), 556, 178, 52, 60, { f: 'optima', c: '#3c3a50', a: 'end' }),
      cerchio(66, 110, 22, '#c5283d'),
      t(autore, 556, 812, 26, { f: 'optima', c: '#3c3a50', a: 'end', s: 1 }),
      t(editore, 556, 848, 17, { f: 'optima', c: '#8781a6', a: 'end', s: 1 }),
    ].join(''),
  addio: ({ righe, autore, editore }) =>
    [
      fondo('#e9e4d8'),
      r(0, 330, 300, 300, '#d62828'),
      r(300, 330, 300, 300, '#003049'),
      p('M300 330A150 150 0 0 0 300 630Z', '#e9e4d8'),
      p('M600 330A150 150 0 0 0 600 630Z', '#f77f00'),
      p('M0 630H300L0 860Z', '#fcbf49'),
      cerchio(450, 746, 84, '#d62828'),
      cerchio(450, 746, 40, '#e9e4d8'),
      r(300, 630, 300, 6, '#003049'),
      linea('M0 636H600', '#e9e4d8', 6),
      linea('M300 330V636', '#e9e4d8', 6),
      tt(righe, 40, 124, 80, 82, { w: 500, c: '#003049', s: -2 }),
      t(autore, 40, 278, 26, { c: '#d62828' }),
      t(editore, 40, 880, 17, { c: '#003049' }),
    ].join(''),
  pesce: ({ righe, autore, editore }) =>
    [
      fondo('#ffefd3'),
      `<clipPath id="pesce"><path d="M60 560C130 420 330 400 440 520C330 690 140 690 60 560Z"/></clipPath>`,
      p('M420 530L556 440Q524 530 560 640Z', '#ff6b35'),
      p('M210 446Q270 350 350 460ZM230 648Q270 720 340 640Z', '#ff6b35'),
      p('M60 560C130 420 330 400 440 520C330 690 140 690 60 560Z', '#004e89'),
      `<g clip-path="url(#pesce)">${serie(7, (y) => serie(9, (x) => cerchio(196 + x * 34 + (y % 2) * 17, 440 + y * 34, 20, ['#1a659e', '#00a6a6', '#f7c59f'][(x + y * 2) % 3] ?? '', 'stroke="#004e89" stroke-width="4"')).join('')).join('')}</g>`,
      p(
        'M60 560C100 480 150 452 192 438C214 500 214 610 192 664C140 648 90 610 60 560Z',
        '#ffd166',
      ),
      cerchio(136, 528, 22, '#ffffff'),
      cerchio(131, 530, 11, '#1b1b2f'),
      linea('M70 566Q96 590 122 584', '#1b1b2f', 5, TONDO),
      p(
        'M96 418C96 370 150 352 230 352C310 352 340 380 340 410S290 452 210 440L150 470L160 440C120 436 96 436 96 418Z',
        '#ffffff',
        'stroke="#1b1b2f" stroke-width="4" transform="translate(60 -70)"',
      ),
      t('Rosa, rosae…', 278, 340, 30, { f: 'cochin', i: true, c: '#1b1b2f', a: 'middle' }),
      tt(righe, 300, 98, 64, 66, { f: 'rockwell', w: 700, c: '#004e89', a: 'middle', s: -1 }),
      ...serie(3, (i) =>
        p(
          `M0 ${756 + i * 48}q50-26 100 0t100 0t100 0t100 0t100 0t100 0V900H0Z`,
          ['#7bdff2', '#3fb8d0', '#1a659e'][i] ?? '',
        ),
      ),
      t(autore, 40, 884, 23, { f: 'rockwell', c: '#ffffff' }),
      t(editore, 560, 884, 17, { f: 'rockwell', c: '#ffefd3', a: 'end' }),
    ].join(''),
  lavatrice: ({ righe, autore, editore }) =>
    [
      fondo('#240046'),
      ...serie(50, (i) =>
        cerchio(sorte(`lx${i}`) * 600, sorte(`ly${i}`) * 900, 1 + sorte(`lr${i}`) * 2, '#e0aaff'),
      ),
      r(100, 310, 400, 480, '#5a189a', 'rx="22"'),
      r(100, 310, 400, 74, '#7b2cbf', 'rx="22"'),
      cerchio(150, 347, 14, '#ff9e00'),
      cerchio(190, 347, 14, '#e0aaff'),
      r(330, 334, 140, 26, '#240046', 'rx="6"'),
      cerchio(300, 588, 164, '#9d4edd'),
      cerchio(300, 588, 138, '#fdf0c4'),
      cerchio(248, 546, 22, '#ecd99a'),
      cerchio(338, 520, 13, '#ecd99a'),
      cerchio(352, 636, 28, '#ecd99a'),
      cerchio(262, 652, 12, '#ecd99a'),
      p('M164 610Q230 560 300 614T436 600A138 138 0 0 1 164 610Z', '#ff6d00', 'opacity=".78"'),
      p('M170 634Q240 600 306 640T430 634A138 138 0 0 1 170 634Z', '#ff9e00', 'opacity=".85"'),
      linea('M204 512A124 124 0 0 1 272 468', '#ffffff', 9, TONDO),
      tt(righe, 300, 122, 80, 82, { f: 'didot', i: true, c: '#ffffff', a: 'middle' }),
      t(autore, 300, 268, 25, { f: 'didot', c: '#ff9e00', a: 'middle' }),
      t(editore, 300, 856, 18, { f: 'didot', c: '#e0aaff', a: 'middle', s: 1 }),
    ].join(''),
  mongolfiere: ({ righe, autore, editore }) => {
    const pallone = (x: number, y: number, k: number, a: string, b: string) =>
      g(
        `translate(${x} ${y}) scale(${k})`,
        p(
          'M0-100C62-100 96-56 96-8C96 44 44 74 20 112H-20C-44 74-96 44-96-8C-96-56-62-100 0-100Z',
          a,
        ),
        p(
          'M0-100C28-100 44-56 44-8C44 44 22 74 9 112H-9C-22 74-44 44-44-8C-44-56-28-100 0-100Z',
          b,
        ),
        p('M0-100C10-100 15-56 15-8C15 44 8 74 4 112H-4C-8 74-15 44-15-8C-15-56-10-100 0-100Z', a),
        linea('M-18 112L-13 138M18 112L13 138', '#5e3023', 3),
        r(-16, 138, 32, 24, '#5e3023', 'rx="4"'),
      );
    return [
      fondo('#ffc8dd'),
      ...[
        [90, 700, 90],
        [470, 560, 110],
        [330, 820, 130],
      ].map(
        ([x = 0, y = 0, k = 0]) =>
          `<ellipse cx="${x}" cy="${y}" rx="${k * 1.6}" ry="${k * 0.34}" fill="#ffffff" opacity=".75"/>`,
      ),
      pallone(196, 516, 1.42, '#ef476f', '#ffd166'),
      pallone(462, 420, 0.8, '#118ab2', '#caf0f8'),
      pallone(450, 714, 0.92, '#06d6a0', '#fff3b0'),
      pallone(92, 330, 0.4, '#8338ec', '#ffbe0b'),
      pallone(300, 780, 0.44, '#fb5607', '#ffd6a5'),
      tt(righe, 300, 106, 74, 78, { f: 'cochin', w: 700, c: '#3a0f3d', a: 'middle' }),
      t(autore, 300, 236, 26, { f: 'cochin', i: true, c: '#3a0f3d', a: 'middle' }),
      t(editore, 40, 868, 19, { f: 'cochin', c: '#3a0f3d' }),
    ].join('');
  },
  erbario: ({ righe, autore, editore }) => {
    const parole = [
      'ormai',
      'altrove',
      'pressappoco',
      'dabbasso',
      'tosto',
      'costì',
      'stamani',
      'orsù',
    ];
    return [
      fondo('#f6f1e1'),
      r(30, 30, 540, 840, 'none', 'stroke="#31572c" stroke-width="2"'),
      r(38, 38, 524, 824, 'none', 'stroke="#31572c" stroke-width=".8"'),
      linea('M300 820C304 700 292 560 300 330', '#31572c', 5, TONDO),
      ...parole.map((parola, i) => {
        const k = i % 2 ? 1 : -1;
        const y = 770 - i * 54;
        const l = 190 - i * 12;
        return [
          p(
            `M300 ${y}C${300 + k * l * 0.3} ${y - 62} ${300 + k * l * 0.8} ${y - 78} ${300 + k * l} ${y - 60}C${300 + k * l * 0.86} ${y - 18} ${300 + k * l * 0.4} ${y + 10} 300 ${y}Z`,
            i % 3 ? '#4f772d' : '#90a955',
          ),
          linea(`M300 ${y}L${300 + k * l * 0.94} ${y - 56}`, '#f6f1e1', 1.6),
          t(parola, 300 + k * (l * 0.56), y - 40, 19, {
            f: 'cochin',
            i: true,
            c: '#f6f1e1',
            a: 'middle',
            altro: `transform="rotate(${-k * 16} ${300 + k * l * 0.56} ${y - 40})"`,
          }),
        ].join('');
      }),
      cerchio(300, 322, 20, '#bc4b51'),
      ...serie(6, (i) =>
        g(
          `translate(300 322) rotate(${i * 60})`,
          '<ellipse cx="0" cy="-26" rx="10" ry="16" fill="#e07a5f"/>',
        ),
      ),
      cerchio(300, 322, 11, '#f2cc8f'),
      tt(righe, 300, 108, 60, 62, { f: 'cochin', w: 700, c: '#132a13', a: 'middle' }),
      t(autore, 300, 218, 26, { f: 'cochin', i: true, c: '#bc4b51', a: 'middle' }),
      t(editore, 300, 848, 18, {
        f: 'cochin',
        c: '#31572c',
        a: 'middle',
        altro: 'stroke="#f6f1e1" stroke-width="8" paint-order="stroke"',
      }),
    ].join('');
  },
  vulcano: ({ righe, autore, editore }) =>
    [
      fondo('#f1e3d3'),
      ...serie(7, (i) =>
        linea(
          `M${300 - 52 - i * 40} ${520}A${52 + i * 40} ${52 + i * 40} 0 0 1 ${300 + 52 + i * 40} ${520}`,
          i % 2 ? '#1b1b1e' : '#d62828',
          14 - i,
        ),
      ),
      p('M40 800L236 520H364L560 800Z', '#1b1b1e'),
      p('M236 520H364L330 600L312 566L290 640L270 560L254 584Z', '#d62828'),
      r(296, 440, 8, 84, '#1b1b1e'),
      cerchio(300, 436, 13, '#d62828'),
      p('M0 800H600V900H0Z', '#0a4d68'),
      linea('M20 826h90m40 14h120m40-14h90m60 14h110', '#f1e3d3', 3, TONDO),
      tt(righe, 44, 104, 84, 76, { f: 'din', w: 700, c: '#1b1b1e' }),
      t(autore, 44, 878, 26, { f: 'din', c: '#f1e3d3', s: 1 }),
      t(editore, 556, 878, 20, { f: 'din', c: '#f1e3d3', a: 'end', s: 1 }),
    ].join(''),
  porte: ({ righe, autore, editore }) => {
    const colori = [
      '#e07a5f',
      '#3d405b',
      '#81b29a',
      '#f2cc8f',
      '#6d597a',
      '#b56576',
      '#355070',
      '#e9c46a',
    ];
    return [
      fondo('#faf3dd'),
      ...serie(8, (i) => {
        const [x, y] = [40 + (i % 4) * 134, 306 + Math.floor(i / 4) * 268];
        const c = colori[i] ?? '';
        const forma =
          i % 3 === 0
            ? `M${x} ${y + 236}V${y + 59}A59 59 0 0 1 ${x + 118} ${y + 59}V${y + 236}Z`
            : i % 3 === 1
              ? `M${x} ${y + 236}V${y}H${x + 118}V${y + 236}Z`
              : `M${x} ${y + 236}V${y + 70}L${x + 59} ${y}L${x + 118} ${y + 70}V${y + 236}Z`;
        if (i === 6)
          return (
            p(forma, '#1d1a2b') +
            p(
              `M${x} ${y + 236}V${y + 59}A59 59 0 0 1 ${x + 40} ${y + 6}L${x + 52} ${y + 250}Z`,
              c,
            ) +
            p(`M${x + 52} ${y + 236}L${x + 130} ${y + 264}H${x + 20}Z`, '#f2cc8f', 'opacity=".6"')
          );
        return [
          p(forma, c),
          r(x + 20, y + 84, 78, 54, '#ffffff26'),
          r(x + 20, y + 156, 78, 60, '#ffffff26'),
          cerchio(x + 102, y + 148, 5.4, '#faf3dd'),
        ].join('');
      }),
      tt(righe, 300, 110, 76, 78, { f: 'hoefler', w: 700, c: '#3d405b', a: 'middle', s: -1 }),
      t(autore, 300, 250, 26, { f: 'hoefler', i: true, c: '#e07a5f', a: 'middle' }),
      t(editore, 300, 874, 18, { f: 'hoefler', c: '#3d405b', a: 'middle' }),
    ].join('');
  },
} satisfies Record<string, (scritte: Scritte) => string>;

export type Disegno = keyof typeof DISEGNI;

export const disegna = (quale: Disegno, scritte: Scritte): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGHEZZA} ${ALTEZZA}" width="${LARGHEZZA}" height="${ALTEZZA}">${DISEGNI[quale](scritte)}</svg>`;
