// npm run ocr:bench -- [--browser chromium|webkit] [--pagine 3] [--foto colophon] prova prova ...
//        npm run ocr:bench -- --campi sviluppo [prova]
//        npm run ocr:bench -- --doppioni
//        npm run ocr:bench -- --bordi [--browser webkit]
// Esegue le prove nel browser vero, con la CSP vera, e conserva le righe lette in samples/.ocr/.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, webkit } from '@playwright/test';
import { build, preview } from 'vite';
import { misuraBordi } from './bordi.mjs';
import { misuraCampi } from './campi.mjs';
import { misuraDoppioni } from './doppioni.mjs';
import { scriviRapporto } from './rapporto.mjs';

const { values, positionals: prove } = parseArgs({
  allowPositionals: true,
  options: {
    browser: { type: 'string', default: 'chromium' },
    pagine: { type: 'string', default: '3' },
    foto: { type: 'string' },
    // Solo i libri di un gruppo, `sviluppo` o `verifica`.
    gruppo: { type: 'string' },
    rifai: { type: 'boolean', default: false },
    // Riusa dist-prova/ già compilata, per lanciare più browser insieme.
    pronto: { type: 'boolean', default: false },
    // Misura l'estrazione dei campi (piano 2) sulle letture già fatte, per un gruppo di libri.
    campi: { type: 'string' },
    // Quanti doppioni si ritrovano rifotografando per finta le copertine, e quanti falsi allarmi.
    doppioni: { type: 'boolean', default: false },
    // Quanto bene si trovano i bordi del libro, dove gli angoli sono segnati a mano.
    bordi: { type: 'boolean', default: false },
  },
});
if (values.campi) {
  await misuraCampi(values.campi, prove[0]?.replaceAll('/', '+'));
  process.exit();
}

if (values.bordi) {
  await misuraBordi(values);
  process.exit();
}

if (values.doppioni) {
  await misuraDoppioni(values);
  process.exit();
}

const delGruppo = async (libro) =>
  !values.gruppo ||
  JSON.parse(await readFile(join('samples', libro, 'verita.json'), 'utf8')).gruppo ===
    values.gruppo;
const tutte = (await readdir('samples', { withFileTypes: true }))
  .filter(
    (voce) =>
      voce.isDirectory() &&
      !voce.name.startsWith('.') &&
      !['da-ordinare', 'stile'].includes(voce.name),
  )
  .map((voce) => voce.name)
  .sort();
const scelte = await Promise.all(tutte.map(delGruppo));
const cartelle = tutte.filter((_, i) => scelte[i]);
const foto = (
  await Promise.all(
    cartelle.map(async (libro) =>
      (
        await readdir(join('samples', libro))
      )
        .filter((nome) => /\.(jpe?g|png)$/i.test(nome))
        .map((nome) => ({ libro, nome })),
    ),
  )
)
  .flat()
  .filter(({ nome }) => !values.foto || nome.startsWith(values.foto));

const uscita = (prova, { libro, nome }) =>
  join('samples/.ocr', values.browser, prova.replaceAll('/', '+'), `${libro}__${nome}.json`);

const coda = [];
for (const prova of prove) {
  for (const f of foto) {
    const fatta = values.rifai ? null : await readFile(uscita(prova, f)).catch(() => null);
    if (!fatta) coda.push({ prova, ...f });
  }
}
console.log(`${foto.length} foto, ${prove.length} prove, ${coda.length} letture da fare`);
if (coda.length) {
  if (!values.pronto) await build({ mode: 'prova', logLevel: 'error' });
  const server = await preview({
    build: { outDir: 'dist-prova' },
    preview: { port: 0, host: '127.0.0.1' },
    logLevel: 'error',
  });
  const base = `http://127.0.0.1:${server.httpServer.address().port}/goodlibrary-app/`;
  const browser = await { chromium, webkit }[values.browser].launch();
  const estranee = new Set();
  const inizio = Date.now();

  const lavora = async () => {
    const pagina = await browser.newPage();
    pagina.on('request', (r) => {
      if (!r.url().startsWith(base) && !/^(blob|data):/.test(r.url())) estranee.add(r.url());
    });
    pagina.on('pageerror', (e) => console.error('  errore:', e.message));
    pagina.on('console', (m) => {
      // ONNX Runtime scrive tra gli errori anche i propri avvisi, innocui.
      if (m.type() === 'error' && !m.text().includes('[W:onnxruntime')) {
        console.error('  console:', m.text());
      }
    });
    await pagina.route('**/samples/**', async (rotta) => {
      const percorso = decodeURIComponent(new URL(rotta.request().url()).pathname);
      const file = percorso.slice(percorso.indexOf('samples/'));
      await rotta.fulfill({ body: await readFile(file), contentType: 'image/jpeg' });
    });
    await pagina.goto(`${base}scripts/ocr/banco.html`);
    for (let lavoro = coda.shift(); lavoro; lavoro = coda.shift()) {
      const { prova, libro, nome } = lavoro;
      try {
        const avvio = await pagina.evaluate((p) => window.ocr.avvia(p), prova);
        const esito = await pagina.evaluate(
          (u) => window.ocr.leggi(u),
          `${base}samples/${libro}/${nome}`,
        );
        const file = uscita(prova, lavoro);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, JSON.stringify({ avvio: Math.round(avvio), ...esito }));
      } catch (errore) {
        console.error(`  ${prova} ${libro}/${nome}: ${errore.message.split('\n')[0]}`);
      }
    }
    await pagina.close();
  };
  await Promise.all(Array.from({ length: Number(values.pagine) }, lavora));
  await browser.close();
  await server.close();
  console.log(`Fatto in ${Math.round((Date.now() - inizio) / 1000)} s`);
  console.log(estranee.size ? `RICHIESTE ESTRANEE: ${[...estranee]}` : 'Nessuna richiesta a terzi');
}
await scriviRapporto();
