// Disegna le icone dell'app in public/icone/. Uso: npm run icone
import { chromium } from '@playwright/test';

/** Un libro con il segnalibro, sul giallo del libro in lettura. `scala` rimpicciolisce il disegno. */
const disegno = (scala) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <rect width="512" height="512" fill="#f6c445"/>
  <g transform="translate(256 256) scale(${scala}) translate(-256 -256)">
    <path d="M88 108h248v360H88z" fill="#b5452f"/>
    <path d="M124 52h260a44 44 0 0 1 44 44v288a44 44 0 0 1-44 44H124z" fill="#1a2142"/>
    <path d="M240 52h136v244l-68-54-68 54z" fill="#fff"/>
    <path d="M272 142l28 28 46-54" fill="none" stroke="#1a2142" stroke-width="24"/>
  </g>
</svg>`;

const ICONE = [
  { nome: 'icona-192', lato: 192, scala: 1 },
  { nome: 'icona-512', lato: 512, scala: 1 },
  { nome: 'icona-maskable-512', lato: 512, scala: 0.78 },
  { nome: 'apple-touch-icon', lato: 180, scala: 0.95 },
];

const browser = await chromium.launch();
const pagina = await browser.newPage();
for (const { nome, lato, scala } of ICONE) {
  await pagina.setViewportSize({ width: lato, height: lato });
  await pagina.setContent(`<style>body{margin:0}svg{display:block}</style>${disegno(scala)}`);
  await pagina.screenshot({ path: `public/icone/${nome}.png` });
}
await browser.close();
