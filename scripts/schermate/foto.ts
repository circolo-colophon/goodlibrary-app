import type { Browser } from '@playwright/test';
import { senzaMetadati } from '../../src/dominio/jpeg';
import { ALTEZZA, disegna, LARGHEZZA } from './copertine';
import { OPERE, titoloDi } from './libri';

// Le «foto» di un libro inventato: copertina, frontespizio e colophon appoggiati su un tavolo e
// visti un po' di sbieco. L'app le legge con il suo motore vero.

const { righe, autore, traduttore, editore, collana, anno } = OPERE.balene;
const TITOLO = titoloDi('balene');

const FRONTESPIZIO = `
  <p style="margin:150px 0 0;font-size:35px">${autore}</p>
  <h1 style="margin:58px 0 0;font-size:66px;line-height:1.1;font-weight:400">${righe.join('<br>')}</h1>
  <p style="margin:44px 0 0;font-size:24px;font-style:italic">Traduzione di ${traduttore}</p>
  <p style="position:absolute;inset:auto 0 110px;font-size:30px">${editore}</p>`;

/** Le righe del colophon; una vuota lascia spazio. */
const COLOPHON = [
  'Titolo originale: Hvalene på fastland',
  `Traduzione dal norvegese di ${traduttore}`,
  '',
  '',
  '',
  `© 2021 ${autore}`,
  `© ${anno} ${editore}, Belluno`,
  '',
  `Prima edizione nella collana «${collana}»`,
  `marzo ${anno}`,
  'Terza ristampa: ottobre 2026',
  '',
  'ISBN 978-88-99999-17-9',
];

const pagina = (dentro: string, stile = '') => `
  <div style="position:relative;width:760px;height:1120px;background:linear-gradient(90deg,#cfc5b0,#efe8d9 9%,#f5efe2 40%,#efe7d7);
    box-sizing:border-box;color:#24211d;font-family:Baskerville,Georgia,serif;overflow:hidden;box-shadow:-10px 0 0 #ded5c3,-24px 0 34px #0006,14px 22px 50px #0009;${stile}">${dentro}</div>`;

const OGGETTI = {
  copertina: `<div style="width:760px;height:1140px;border-radius:4px 10px 10px 4px;overflow:hidden;box-shadow:16px 26px 54px #000a">${disegna('balene', { righe, autore, editore }).replace(`width="${LARGHEZZA}" height="${ALTEZZA}"`, 'width="760" height="1140"')}</div>`,
  frontespizio: pagina(FRONTESPIZIO, 'text-align:center;'),
  colophon: pagina(
    `<div style="padding:120px 70px 0 84px;font-size:27px;line-height:1.62">${COLOPHON.map((riga) => `<div style="min-height:1.62em">${riga}</div>`).join('')}</div>`,
  ),
};
export type FotoFinta = keyof typeof OGGETTI;

const VISTE: Record<FotoFinta, string> = {
  copertina: 'rotateX(9deg) rotateZ(-2.4deg) scale(.97)',
  frontespizio: 'rotateX(5deg) rotateY(-3deg) rotateZ(1deg) scale(1.06)',
  colophon: 'rotateX(6deg) rotateY(3deg) rotateZ(-.8deg) scale(1.08)',
};

const TAVOLO = `<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="1400" style="position:absolute;inset:0">
  <filter id="legno" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".0035 .11" numOctaves="4" seed="4"/>
  <feColorMatrix values=".28 0 0 0 .20  .20 0 0 0 .11  .13 0 0 0 .06  0 0 0 0 1"/></filter>
  <rect width="1050" height="1400" filter="url(#legno)"/></svg>`;
const LUCE =
  '<div style="position:absolute;inset:0;background:radial-gradient(circle at 28% 16%,#fff3 0,#fff0 46%),linear-gradient(150deg,#0000 55%,#0004)"></div>';

/** Un JPEG come quelli di un telefono, senza metadati. */
export async function fotografa(browser: Browser, quale: FotoFinta) {
  const scena = await browser.newPage({
    viewport: { width: 1050, height: 1400 },
    deviceScaleFactor: 2,
  });
  await scena.setContent(`<body style="margin:0;overflow:hidden">${TAVOLO}
    <div style="position:absolute;inset:0;display:grid;place-items:center;perspective:2600px"><div style="transform:${VISTE[quale]}">${OGGETTI[quale]}</div></div>${LUCE}`);
  const jpeg = await scena.screenshot({ type: 'jpeg', quality: 90 });
  await scena.close();
  return {
    name: `${quale}.jpg`,
    mimeType: 'image/jpeg',
    buffer: Buffer.from(senzaMetadati(new Uint8Array(jpeg))),
  };
}
export const TITOLO_FOTO = TITOLO;
