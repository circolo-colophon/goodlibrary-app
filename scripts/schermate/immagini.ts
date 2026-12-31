import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Browser } from '@playwright/test';

// Dalle schermate ai file per il README: cornici, angoli tondi, WebP senza metadati.

export const CARTELLA = 'docs/schermate';
const QUALITA = 0.88;

const dati = (png: Buffer) => `data:image/png;base64,${png.toString('base64')}`;

/** Un telefono qualunque, disegnato: nessuna marca. `scala` 1 è largo 390 px di schermo. */
export const telefono = (schermo: Buffer, scala = 1) => `
  <div style="flex:none;width:${390 * scala}px;padding:${11 * scala}px;border-radius:${58 * scala}px;background:#17181d;box-shadow:inset 0 0 0 ${1.5 * scala}px #5b5f6b">
    <img src="${dati(schermo)}" style="display:block;width:100%;border-radius:${47 * scala}px"></div>`;

/** Un portatile visto di fronte. */
export const portatile = (schermo: Buffer, larghezza: number) => `
  <div style="width:${larghezza}px">
    <div style="margin:0 5.5%;padding:12px 12px 14px;border-radius:20px 20px 0 0;background:#17181d;box-shadow:inset 0 0 0 1.5px #5b5f6b">
      <img src="${dati(schermo)}" style="display:block;width:100%;border-radius:8px"></div>
    <div style="height:20px;border-radius:3px 3px 18px 18px;background:linear-gradient(#c9ccd3,#8d919b)"><div style="width:15%;height:8px;margin:auto;border-radius:0 0 8px 8px;background:#7a7e88"></div></div>
  </div>`;

/** Una finestra senza cornice: solo gli angoli tondi e un filo, visibile sul chiaro e sullo scuro. */
export const finestra = (schermo: Buffer, larghezza: number, raggio = 14) =>
  `<img src="${dati(schermo)}" style="display:block;width:${larghezza}px;border-radius:${raggio}px;box-sizing:border-box;border:1.5px solid #7d828f">`;

/** Disegna `html` su un fondo trasparente e lo salva in WebP. */
export async function salva(browser: Browser, nome: string, html: string, scala: number) {
  const pagina = await browser.newPage({
    viewport: { width: 2200, height: 1600 },
    deviceScaleFactor: scala,
  });
  await pagina.setContent(
    `<body style="margin:0"><div id="tutto" style="width:max-content">${html}</div>`,
  );
  await pagina.waitForFunction(() =>
    [...document.images].every((i) => i.complete && i.naturalWidth),
  );
  const png = await pagina.locator('#tutto').screenshot({ omitBackground: true });
  // Il canvas scrive solo i pixel: nel file non resta nulla di chi l'ha fatto.
  const webp = await pagina.evaluate(
    async ({ indirizzo, qualita }) => {
      const immagine = new Image();
      immagine.src = indirizzo;
      await immagine.decode();
      const tela = document.createElement('canvas');
      [tela.width, tela.height] = [immagine.naturalWidth, immagine.naturalHeight];
      tela.getContext('2d')?.drawImage(immagine, 0, 0);
      return tela.toDataURL('image/webp', qualita).split(',')[1] ?? '';
    },
    { indirizzo: dati(png), qualita: QUALITA },
  );
  await pagina.close();
  await mkdir(CARTELLA, { recursive: true });
  await writeFile(join(CARTELLA, `${nome}.webp`), Buffer.from(webp, 'base64'));
}
