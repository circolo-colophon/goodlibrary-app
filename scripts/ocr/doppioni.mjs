// Quanti doppioni si ritrovano, e quanti falsi allarmi, se le copertine di samples/ si fotografano
// di nuovo. Letture e pixel restano in samples/.doppioni/: la prima volta servono circa tre minuti,
// poi pochi secondi. Con --rifai si rifanno i pixel: serve se cambia la ricerca dei bordi.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { build, createServer, preview } from 'vite';

const CARTELLA = 'samples/.doppioni';
const VARIANTI = {
  uguale: {},
  ruotata: { gradi: 4, zoom: 0.95 },
  'ruotata di più': { gradi: -7, zoom: 0.9 },
  buia: { luce: [0.5, 0.48, 0.45], ombra: 0.3 },
  'luce calda': { luce: [1.15, 1, 0.75], ombra: 0.35 },
  inclinata: { inclina: 0.12, zoom: 0.92, gradi: 2 },
  sfocata: { sfoca: 5 },
  'troppo vicina': { zoom: 1.12, sposta: [0.03, -0.02] },
  'tutto insieme': {
    gradi: -4,
    zoom: 0.93,
    inclina: 0.07,
    luce: [0.85, 0.75, 0.6],
    ombra: 0.4,
    sfoca: 3.5,
    sposta: [0.03, 0.02],
  },
};
/** Quelle con cui un libro entra in libreria: non sono una seconda foto. */
const DI_LIBRERIA = ['uguale', 'salvata'];
const leggiJson = async (file) => JSON.parse(await readFile(file, 'utf8').catch(() => 'null'));
const nomeFile = ({ libro, variante }) => `${libro}__${variante.replaceAll(' ', '-')}.json`;

/** Le foto vere, più le copertine e le scansioni raccolte dall'esperimento sugli ISBN, se ci sono. */
async function elencaFoto() {
  const foto = [];
  for (const voce of await readdir('samples', { withFileTypes: true })) {
    const url = `samples/${voce.name}/copertina.jpg`;
    if (!voce.isDirectory() || voce.name.startsWith('.')) continue;
    for (const [variante, come] of Object.entries(VARIANTI)) {
      foto.push({ libro: voce.name, url, variante, come });
    }
  }
  const altre = (sotto) => readdir(join('samples/.copertine', sotto)).catch(() => []);
  for (const nome of await altre('mie')) {
    const url = `samples/.copertine/mie/${nome}`;
    foto.push({ libro: nome.replace('.jpg', ''), url, variante: 'salvata' });
  }
  for (const nome of (await altre('google')).filter((n) => n.endsWith('.z1.jpg'))) {
    const url = `samples/.copertine/google/${nome}`;
    foto.push({ libro: nome.replace('.z1.jpg', ''), url, variante: 'scansione', ritagliata: true });
  }
  return foto;
}

async function guarda(foto, { pagine, pronto, rifai }) {
  await mkdir(join(CARTELLA, 'righe'), { recursive: true });
  await mkdir(join(CARTELLA, 'pixel'), { recursive: true });
  const viste = [];
  const coda = [];
  for (const f of foto) {
    const letto = await leggiJson(join(CARTELLA, 'righe', nomeFile(f)));
    const pixel = rifai ? null : await leggiJson(join(CARTELLA, 'pixel', nomeFile(f)));
    if (letto && pixel) viste.push({ ...f, righe: letto.righe, ...pixel });
    else coda.push(f);
  }
  const inOrdine = () => viste.sort((a, b) => (nomeFile(a) < nomeFile(b) ? -1 : 1));
  if (!coda.length) return inOrdine();
  if (!pronto) await build({ mode: 'prova', logLevel: 'error' });
  const server = await preview({
    build: { outDir: 'dist-prova' },
    preview: { port: 0, host: '127.0.0.1' },
    logLevel: 'error',
  });
  const base = `http://127.0.0.1:${server.httpServer.address().port}/goodlibrary-app/`;
  const browser = await chromium.launch();
  const lavora = async () => {
    const pagina = await browser.newPage();
    await pagina.route('**/samples/**', async (rotta) => {
      const percorso = decodeURIComponent(new URL(rotta.request().url()).pathname);
      const file = percorso.slice(percorso.indexOf('samples/'));
      await rotta.fulfill({ body: await readFile(file), contentType: 'image/jpeg' });
    });
    await pagina.goto(`${base}scripts/ocr/banco.html`);
    for (let f = coda.shift(); f; f = coda.shift()) {
      const file = join(CARTELLA, 'righe', nomeFile(f));
      let letto = await leggiJson(file);
      if (!letto) {
        await pagina.evaluate((p) => window.ocr.avvia(p), 'paddle/v5-latin/1600/zone0.4');
        letto = await pagina.evaluate(([u, c]) => window.ocr.leggi(u, c), [base + f.url, f.come]);
        await writeFile(file, JSON.stringify(letto));
      }
      const { righe, rotazione } = letto;
      const pixel = await pagina.evaluate(
        ([u, come]) => window.ocr.pixel(u, come),
        [base + f.url, { variante: f.come, ritagliata: f.ritagliata, rotazione }],
      );
      await writeFile(join(CARTELLA, 'pixel', nomeFile(f)), JSON.stringify(pixel));
      viste.push({ ...f, righe, ...pixel });
    }
  };
  await Promise.all(Array.from({ length: Number(pagine) }, lavora));
  await browser.close();
  await server.close();
  return inOrdine();
}

export async function misuraDoppioni({ pagine, pronto, rifai }) {
  const viste = await guarda(await elencaFoto(), { pagine: Math.max(6, pagine), pronto, rifai });
  const server = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });
  const carica = (file) => server.ssrLoadModule(file);
  const { improntaDi, impronteDi, LARGA, ALTA } = await carica('/src/dominio/impronta.ts');
  const { ritrova, SOGLIE } = await carica('/src/dominio/ritrova.ts');
  const { creaLibro } = await carica('/src/dominio/crea.ts');
  const { confronta } = await carica('/src/dominio/confronta.ts');
  const { lettoDaCopertina } = await carica('/src/ui/aggiungi/confronto.ts');
  const immagine = ({ rgba }) => ({
    dati: Uint8ClampedArray.from(Buffer.from(rgba, 'base64')),
    larghezza: LARGA,
    altezza: ALTA,
  });

  const dati = new Map(
    ((await leggiJson('samples/.copertine/libri.json')) ?? []).map((l) => [l.id, l]),
  );
  const libreria = [];
  for (const vista of viste.filter((v) => DI_LIBRERIA.includes(v.variante))) {
    const verita = (await leggiJson(`samples/${vista.libro}/verita.json`)) ?? dati.get(vista.libro);
    const { titolo, sottotitolo, autori, editore, collana, annoEdizione, titoloOriginale } = verita;
    const { isbn } = verita;
    const edizione = { editore, collana, annoEdizione, isbn };
    const libro = creaLibro({ titolo, sottotitolo, autori, titoloOriginale, ...edizione }, 'io');
    libreria.push({ nome: vista.libro, libro, impronta: improntaDi(immagine(vista)) });
  }
  const di = new Map(libreria.map((v) => [v.libro, v]));
  const coppie = libreria.flatMap((a, i) =>
    libreria.slice(i + 1).flatMap((b) => {
      const { classe } = confronta(a.libro, b.libro);
      return classe === 'diverso' ? [] : [`${a.nome} ~ ${b.nome}: ${classe}`];
    }),
  );

  const MODI = ['testo', 'immagine', 'insieme'];
  const conti = Object.fromEntries(MODI.map((m) => [m, { trovati: {}, allarmi: [], coppie: 0 }]));
  let [prove, ms] = [0, 0];
  for (const vista of viste) {
    const letto = lettoDaCopertina(vista.righe);
    const inizio = performance.now();
    const foto = impronteDi(immagine(vista), vista.bordi || Boolean(vista.ritagliata));
    ms += performance.now() - inizio;
    prove++;
    for (const modo of MODI) {
      const conto = conti[modo];
      const cerca = (tra) =>
        ritrova(
          modo === 'immagine' ? { titolo: '', autori: [], righe: [], sicuro: false } : letto,
          modo === 'testo' ? null : foto,
          tra.map((v) => v.libro),
          'io',
          (libro) => di.get(libro).impronta,
        );
      const suo = libreria.filter((v) => v.nome === vista.libro);
      if (!DI_LIBRERIA.includes(vista.variante)) {
        const primo = cerca(libreria)[0];
        conto.trovati[vista.variante] ??= [];
        conto.trovati[vista.variante].push({
          libro: vista.libro,
          // Basta che sia tra quelli proposti: le proposte si vedono tutte.
          si: cerca(libreria).some((t) => t.libro === suo[0].libro),
          primo: primo?.libro === suo[0].libro,
          altra: primo?.libro === suo[0].libro && primo.classe === 'altra-edizione',
        });
      }
      const estranei = cerca(libreria.filter((v) => v !== suo[0]));
      if (estranei.length) {
        conto.allarmi.push({ vista, con: estranei.map((t) => di.get(t.libro).nome) });
      }
    }
  }
  const rifatte = Object.keys(VARIANTI).filter((v) => v !== 'uguale');
  const quanti = (elenco, chiave = 'si') =>
    `${elenco.filter((e) => e[chiave]).length}/${elenco.length}`;
  const tutte = (conto) => rifatte.flatMap((v) => conto.trovati[v] ?? []);
  const riga = (nome, valore) => `| ${nome} | ${MODI.map((m) => valore(conti[m])).join(' | ')} |`;
  const nuovi = viste.filter((v) => DI_LIBRERIA.includes(v.variante)).length;
  // Che cosa cambierebbe con altre soglie, usando testo e immagine insieme.
  const pronte = viste.map((vista) => ({
    vista,
    letto: lettoDaCopertina(vista.righe),
    foto: impronteDi(immagine(vista), vista.bordi || Boolean(vista.ritagliata)),
  }));
  const scelte = { ...SOGLIE };
  const altre = [];
  for (const soglie of [
    { testo: 0.7, immagine: 0.5 },
    { testo: 0.7, immagine: 0.54 },
    scelte,
    { testo: 0.7, immagine: 0.62 },
    { testo: 0.6, immagine: 0.58 },
    { testo: 0.8, immagine: 0.58 },
  ]) {
    Object.assign(SOGLIE, soglie);
    const n = { rifatte: 0, scansioni: 0, illeggibili: 0, nuovi: 0, tutte: 0 };
    for (const { vista, letto, foto } of pronte) {
      const suo = libreria.find((v) => v.nome === vista.libro);
      const cerca = (come, tra) =>
        ritrova(
          come,
          foto,
          tra.map((v) => v.libro),
          'io',
          (libro) => di.get(libro).impronta,
        );
      const nullo = { titolo: '', autori: [], righe: [], sicuro: false };
      const trova = (come) => cerca(come, libreria).some((t) => t.libro === suo.libro);
      const entra = DI_LIBRERIA.includes(vista.variante);
      if (vista.variante === 'scansione') n.scansioni += trova(letto);
      else if (!entra) {
        n.rifatte += trova(letto);
        n.illeggibili += trova(nullo);
      }
      const falso =
        cerca(
          letto,
          libreria.filter((v) => v !== suo),
        ).length > 0;
      n.tutte += falso;
      if (entra) n.nuovi += falso;
    }
    altre.push([soglie.testo, soglie.immagine, ...Object.values(n)]);
  }
  Object.assign(SOGLIE, scelte);
  await server.close();

  const testo = [
    `# Doppioni: ${libreria.length} libri, ${prove} foto`,
    `Soglie: testo ${SOGLIE.testo}, immagine ${SOGLIE.immagine}. Impronte di una foto: ${(ms / prove).toFixed(0)} ms in media.`,
    [
      '| | Solo testo | Sola immagine | Insieme |',
      '| --- | --- | --- | --- |',
      riga('**Doppioni trovati, foto rifatte**', (c) => quanti(tutte(c))),
      riga('di cui proposti per primi', (c) => quanti(tutte(c), 'primo')),
      riga('di cui detti a torto un’altra edizione', (c) => quanti(tutte(c), 'altra')),
      ...rifatte.map((v) => riga(v, (c) => quanti(c.trovati[v] ?? []))),
      riga('scansioni dell’editore', (c) => quanti(c.trovati.scansione ?? [])),
      riga(
        '**Falsi allarmi, un libro nuovo alla volta**',
        (c) => `${c.allarmi.filter((a) => DI_LIBRERIA.includes(a.vista.variante)).length}/${nuovi}`,
      ),
      riga('Falsi allarmi, tutte le foto', (c) => `${c.allarmi.length}/${prove}`),
    ].join('\n'),
    '## Libri già in libreria, confrontati tra loro',
    coppie.length ? coppie.map((c) => `- ${c}`).join('\n') : 'Nessun doppione.',
    '## Altre soglie, insieme',
    [
      `| Testo | Immagine | Rifatte, su ${tutte(conti.testo).length} | Scansioni | Rifatte, se il testo è illeggibile | Falsi allarmi, libri nuovi | Tutte le foto |`,
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...altre.map((r) => `| ${r.join(' | ')} |`),
    ].join('\n'),
    '## Falsi allarmi',
    ...MODI.map((m) => {
      const visti = conti[m].allarmi.map(
        (a) => `${a.vista.libro} (${a.vista.variante}) ~ ${a.con}`,
      );
      return `**${m}**\n\n${visti.map((v) => `- ${v}`).join('\n') || 'Nessuno.'}`;
    }),
    '## Persi anche insieme',
    [...rifatte, 'scansione']
      .flatMap((v) =>
        (conti.insieme.trovati[v] ?? []).filter((e) => !e.si).map((e) => `- ${e.libro} (${v})`),
      )
      .join('\n') || 'Nessuno.',
  ].join('\n\n');
  await writeFile('samples/rapporto-doppioni.md', `${testo}\n`);
  console.log(testo);
}
