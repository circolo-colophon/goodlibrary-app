// Disegna le icone dell'app in public/icone/. Uso: npm run icone
import { chromium } from '@playwright/test';

/** Tre dorsi su uno scaffale. `scala` rimpicciolisce il disegno per l'icona maskable. */
const disegno = (scala) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <rect width="512" height="512" fill="#1f4d3f"/>
  <g transform="translate(256 256) scale(${scala}) translate(-256 -256)">
    <rect x="112" y="124" width="76" height="248" rx="8" fill="#f2efe4"/>
    <rect x="112" y="160" width="76" height="16" fill="#1f4d3f"/>
    <rect x="200" y="156" width="64" height="216" rx="8" fill="#e3a94b"/>
    <rect x="200" y="320" width="64" height="16" fill="#1f4d3f"/>
    <g transform="translate(50 0) rotate(-16 348 372)">
      <rect x="284" y="140" width="68" height="232" rx="8" fill="#a9d3c3"/>
      <rect x="284" y="176" width="68" height="16" fill="#1f4d3f"/>
    </g>
    <rect x="88" y="384" width="336" height="20" rx="10" fill="#f2efe4"/>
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
