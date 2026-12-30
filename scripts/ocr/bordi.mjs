// Quanti bordi si trovano nelle foto di copertina di samples/, con gli angoli segnati a mano in
// samples/angoli-veri.json (nome del file → angoli da 0 a 1). Le immagini già pulite degli editori,
// in samples/.copertine/, non hanno bordi: lì non si deve proporre nulla.
import { access, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from '@playwright/test';
import { build, preview } from 'vite';

/** Un angolo è giusto se dista meno di così dal vero, in parti del lato lungo. */
const GIUSTO = 0.012;
const RALLENTA = 4;

const mediana = (valori) => valori.toSorted((a, b) => a - b)[valori.length >> 1] ?? 0;
const elenca = (cartella) => readdir(cartella).catch(() => []);

/** Le foto di prova hanno cambiato nome quando si sono ordinate: resta la data dello scatto. */
async function doveSta(nome) {
  if (
    await access(join('samples', nome)).then(
      () => true,
      () => false,
    )
  )
    return join('samples', nome);
  const cifre = nome.match(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/)?.slice(1);
  if (!cifre) return null;
  const data = `${cifre.slice(0, 3).join(':')} ${cifre.slice(3).join(':')}`;
  for (const libro of await elenca('samples')) {
    const file = join('samples', libro, 'copertina.jpg');
    const byte = await readFile(file).catch(() => null);
    if (byte?.subarray(0, 65_536).includes(data)) return file;
  }
  return null;
}

export async function misuraBordi({ browser: nomeBrowser, pronto }) {
  const veri = JSON.parse(await readFile('samples/angoli-veri.json', 'utf8'));
  const foto = [];
  for (const [nome, angoli] of Object.entries(veri)) {
    const file = await doveSta(nome);
    if (file) foto.push({ file, angoli });
    else console.log(`Non trovo ${nome}`);
  }
  for (const cartella of ['google', 'openlibrary']) {
    for (const nome of await elenca(join('samples/.copertine', cartella))) {
      if (cartella === 'google' && !nome.endsWith('.z1.jpg')) continue;
      foto.push({ file: join('samples/.copertine', cartella, nome), angoli: null });
    }
  }

  if (!pronto) await build({ mode: 'prova', logLevel: 'error' });
  const server = await preview({
    build: { outDir: 'dist-prova' },
    preview: { port: 0, host: '127.0.0.1' },
    logLevel: 'error',
  });
  const base = `http://127.0.0.1:${server.httpServer.address().port}/goodlibrary-app/`;
  const browser = await (nomeBrowser === 'webkit' ? webkit : chromium).launch();
  const pagina = await browser.newPage();
  await pagina.route('**/samples/**', async (rotta) => {
    const percorso = decodeURIComponent(new URL(rotta.request().url()).pathname);
    const file = percorso.slice(percorso.indexOf('samples/'));
    await rotta.fulfill({ body: await readFile(file), contentType: 'image/jpeg' });
  });
  await pagina.goto(`${base}scripts/ocr/banco.html`);
  if (nomeBrowser !== 'webkit') {
    const cdp = await pagina.context().newCDPSession(pagina);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RALLENTA });
  }

  const errori = [];
  const tempi = [];
  const conta = { giuste: 0, sbagliate: 0, sbagliateSicure: 0, giusteSicure: 0, nulla: 0 };
  const pulite = { tutte: 0, proposte: 0, sicure: 0 };
  for (const { file, angoli } of foto) {
    const { bordi, larghezza, altezza, ms } = await pagina.evaluate(
      (indirizzo) => window.ocr.bordi(indirizzo),
      base + file,
    );
    tempi.push(ms);
    if (!angoli) {
      pulite.tutte++;
      if (bordi) pulite.proposte++;
      if (bordi?.affidabile) pulite.sicure++;
      continue;
    }
    if (!bordi) {
      conta.nulla++;
      console.log(`  nulla      ${file}`);
      continue;
    }
    const scarti = Object.entries(angoli).map(([nome, { x, y }]) =>
      Math.hypot((bordi.angoli[nome].x - x) * larghezza, (bordi.angoli[nome].y - y) * altezza),
    );
    const errore = Math.max(...scarti) / Math.max(larghezza, altezza);
    errori.push(errore);
    const giusta = errore <= GIUSTO;
    conta[giusta ? 'giuste' : 'sbagliate']++;
    if (bordi.affidabile) conta[giusta ? 'giusteSicure' : 'sbagliateSicure']++;
    if (!giusta)
      console.log(`  ${(100 * errore).toFixed(1)}%${bordi.affidabile ? '!' : ' '}  ${file}`);
  }
  await browser.close();
  await server.close();

  const quante = conta.giuste + conta.sbagliate + conta.nulla;
  const lento = nomeBrowser === 'webkit' ? '' : `, processore rallentato ${RALLENTA} volte`;
  console.log(`${nomeBrowser}: ${conta.giuste}/${quante} giuste, ${conta.sbagliate} sbagliate, ${conta.nulla} senza proposta
  errore mediano ${(100 * mediana(errori)).toFixed(2)}%, massimo ${(100 * Math.max(...errori)).toFixed(2)}%
  affidabili: ${conta.giusteSicure} giuste, ${conta.sbagliateSicure} sbagliate
  immagini pulite: ${pulite.proposte}/${pulite.tutte} con una proposta, ${pulite.sicure} dette affidabili
  tempo: mediana ${mediana(tempi).toFixed(0)} ms, massimo ${Math.max(...tempi).toFixed(0)} ms${lento}`);
}
