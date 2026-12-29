// Quanti campi l'estrazione (piano 2) compila giusti, sbagliati o lascia vuoti, libro per libro.
// Usa le letture già conservate in samples/.ocr/: non rilegge le foto.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';

const PROVA = 'paddle+v5-latin+1600+zone0.4';
const PRINCIPALI = ['copertina', 'frontespizio', 'colophon', 'finito'];
const GRUPPI = ['sviluppo', 'verifica'];
/** Cartelle di samples/ che non sono un libro. */
const NON_LIBRI = /^(?:\..*|da-ordinare|stile)$/;

const quota = (parte, tutto) =>
  tutto ? `${Math.round((100 * parte) / tutto)}% (${parte}/${tutto})` : '-';
const tabella = (testata, righe) =>
  [testata, testata.map(() => '---'), ...righe].map((r) => `| ${r.join(' | ')} |`).join('\n');
const vuoto = (v) => v === null || v === undefined || (Array.isArray(v) && !v.length);
const mostra = (v) => (vuoto(v) ? '-' : [v].flat().join(', ').replaceAll('|', '/'));
const mediana = (numeri) => {
  const n = numeri.toSorted((a, b) => a - b);
  const m = n.length >> 1;
  return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2;
};

/** Legge solo i libri del gruppo chiesto: degli altri guarda il gruppo e nient'altro. */
async function libriDi(gruppo, browser, prova) {
  const cartella = join('samples/.ocr', browser, prova);
  const file = await readdir(cartella).catch(() => []);
  const libri = [];
  for (const voce of await readdir('samples', { withFileTypes: true })) {
    if (!voce.isDirectory() || NON_LIBRI.test(voce.name)) continue;
    const verita = JSON.parse(await readFile(join('samples', voce.name, 'verita.json'), 'utf8'));
    if (verita.gruppo !== gruppo) continue;
    const pagine = {};
    for (const nome of file.filter((f) => f.startsWith(`${voce.name}__`))) {
      const tipo = nome.split('__')[1].replace(/\.\w+\.json$/, '');
      if (!PRINCIPALI.includes(tipo)) continue;
      pagine[tipo] = JSON.parse(await readFile(join(cartella, nome), 'utf8')).righe;
    }
    if (Object.keys(pagine).length) libri.push({ libro: voce.name, verita, pagine });
  }
  return libri;
}

export async function misuraCampi(gruppo, prova = PROVA) {
  if (!GRUPPI.includes(gruppo)) throw new Error(`--campi vuole uno tra: ${GRUPPI.join(', ')}`);
  const server = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });
  const { estrai, precompila } = await server.ssrLoadModule('/src/estrazione/estrai.ts');
  const { CAMPI_ESTRATTI } = await server.ssrLoadModule('/src/estrazione/tipi.ts');
  const { perConfronto } = await server.ssrLoadModule('/src/dominio/normalizza.ts');

  const chiave = (campo, v) => {
    if (vuoto(v)) return '';
    if (campo === 'isbn') return v.replace(/[^\dX]/gi, '');
    return [v]
      .flat()
      .map((x) => perConfronto(String(x)) || String(x))
      .sort()
      .join('|');
  };
  /** Uguale anche negli accenti e nella punteggiatura; le maiuscole non contano. */
  const preciso = (a, b) =>
    [a]
      .flat()
      .map((x) => String(x).toLowerCase().normalize('NFC'))
      .join('|') ===
    [b]
      .flat()
      .map((x) => String(x).toLowerCase().normalize('NFC'))
      .join('|');

  const pezzi = [`# Estrazione dei campi, gruppo ${gruppo}`];
  for (const browser of ['chromium', 'webkit']) {
    const libri = await libriDi(gruppo, browser, prova);
    if (!libri.length) continue;
    const casi = [];
    const tempi = [];
    if (libri[0]) estrai(libri[0].pagine); // il primo giro compila il codice
    for (const { libro, verita, pagine } of libri) {
      const inizio = performance.now();
      const estrazione = estrai(pagine);
      tempi.push(performance.now() - inizio);
      const { valori, incerti } = precompila(estrazione);
      for (const campo of CAMPI_ESTRATTI) {
        const assente = verita.nonNelleFoto?.[campo] !== undefined;
        const atteso = verita[campo];
        const letto = valori[campo];
        const uguale = chiave(campo, letto) === chiave(campo, atteso);
        let esito = 'sbagliato';
        if (vuoto(letto)) esito = vuoto(atteso) || assente ? 'assente' : 'vuoto';
        else if (uguale) esito = 'giusto';
        casi.push({
          libro,
          campo,
          esito,
          atteso,
          letto,
          incerto: incerti.includes(campo),
          impreciso: esito === 'giusto' && campo !== 'isbn' && !preciso(letto, atteso),
          illeggibile: /\p{Script=Cyrillic}/u.test(String(atteso)),
          suggerito: (estrazione[campo] ?? []).some(
            (c) => chiave(campo, c.valore) === chiave(campo, atteso),
          ),
          regola: estrazione[campo]?.[0]?.prova.regola ?? '',
          punteggio: estrazione[campo]?.[0]?.punteggio,
        });
      }
    }
    const conta = (elenco, esito) => elenco.filter((c) => c.esito === esito).length;
    const errori = casi.filter((c) => ['sbagliato', 'vuoto'].includes(c.esito));
    const perLibro = libri.map(({ libro }) => errori.filter((c) => c.libro === libro).length);
    const compilati = casi.filter((c) => !vuoto(c.letto));
    const sbagliati = conta(casi, 'sbagliato');
    const cirillici = errori.filter((c) => c.illeggibile).length;
    pezzi.push(
      `## ${browser === 'webkit' ? 'WebKit (Safari)' : 'Chromium'}, ${libri.length} libri`,
      `Un libro vale ${Math.round(100 / libri.length)} punti percentuali: con così pochi campioni le percentuali oscillano molto.`,
      tabella(
        [
          'Campo',
          'Giusti',
          'Sbagliati',
          'Vuoti da riempire',
          'Vuoti a ragione',
          'Giusti tra i presenti',
        ],
        [...CAMPI_ESTRATTI, null].map((campo) => {
          const suoi = casi.filter((c) => !campo || c.campo === campo);
          const [g, s, v, a] = ['giusto', 'sbagliato', 'vuoto', 'assente'].map((e) =>
            conta(suoi, e),
          );
          const presenti = suoi.filter((c) => !vuoto(c.atteso) && !(c.esito === 'assente')).length;
          return [campo ?? '**Tutti**', g, s, v, a, quota(g, presenti)];
        }),
      ),
      [
        `- Campi da correggere a mano per libro: mediana **${mediana(perLibro)}**, per libro ${perLibro.toSorted((a, b) => a - b).join(' ')}.`,
        `- Campi sbagliati: ${quota(sbagliati, compilati.length)} di quelli compilati, ${quota(sbagliati, casi.length)} di tutti.`,
        `- Campi compilati ma segnalati come incerti: ${compilati.filter((c) => c.incerto).length}, di cui sbagliati ${compilati.filter((c) => c.incerto && c.esito === 'sbagliato').length}.`,
        `- Titoli originali in cirillico, illeggibili per il motore OCR, contati tra i vuoti o gli sbagliati: ${cirillici}.`,
        `- Tempo per libro: mediana ${mediana(tempi).toFixed(1)} ms, massimo ${Math.max(...tempi).toFixed(1)} ms.`,
      ].join('\n'),
      '### Errori',
      errori.length
        ? tabella(
            [
              'Libro',
              'Campo',
              'Esito',
              'Giusto',
              'Letto',
              'Incerto',
              'Tra i suggerimenti',
              'Regola',
            ],
            errori.map((c) => [
              c.libro,
              c.campo,
              c.esito,
              mostra(c.atteso),
              mostra(c.letto),
              c.incerto ? 'sì' : '',
              c.suggerito && !vuoto(c.atteso) ? 'sì' : '',
              `${c.regola} ${c.punteggio ?? ''}`.trim(),
            ]),
          )
        : 'Nessuno.',
    );
    const imprecisi = casi.filter((c) => c.impreciso);
    if (imprecisi.length) {
      pezzi.push(
        '### Giusti, ma con accenti o punteggiatura diversi',
        tabella(
          ['Libro', 'Campo', 'Giusto', 'Letto'],
          imprecisi.map((c) => [c.libro, c.campo, mostra(c.atteso), mostra(c.letto)]),
        ),
      );
    }
  }
  await server.close();
  const file = `samples/rapporto-campi-${gruppo}.md`;
  const testo = `${pezzi.join('\n\n')}\n`;
  await writeFile(file, testo);
  console.log(testo);
  console.log(`Scritto ${file}`);
}
