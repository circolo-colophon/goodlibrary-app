// Scrive samples/rapporto-ocr.md dalle letture conservate in samples/.ocr/.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { carica, PRINCIPALI } from './punteggi.mjs';

/** MB da scaricare la prima volta, compressi come li serve Pages: runtime, modelli e codice. */
const PESI = { 'tesseract/best_int': 3.2, 'paddle/v6-tiny': 15.2, 'paddle/v5-latin': 21.4 };

const quota = (parte, tutto) =>
  tutto ? `${Math.round((100 * parte) / tutto)}% (${parte}/${tutto})` : '-';
/** I titoli in cirillico restano fuori: hanno una colonna propria. */
const letti = (letture, filtro = () => true) => {
  const campi = letture.flatMap((l) => l.campi).filter((c) => !c.cirillico && filtro(c));
  return quota(campi.filter((c) => c.letto).length, campi.length);
};
const cirillici = (letture) => {
  const campi = letture.flatMap((l) => l.campi).filter((c) => c.cirillico);
  return quota(campi.filter((c) => c.letto).length, campi.length);
};
const accenti = (letture) => {
  const casi = letture.flatMap((l) => l.campi).flatMap((c) => c.accenti);
  return quota(casi.filter(Boolean).length, casi.length);
};
const mediana = (numeri) => numeri.toSorted((a, b) => a - b)[numeri.length >> 1] ?? 0;
const secondi = (ms) => (ms / 1000).toFixed(1).replace('.', ',');
const tabella = (testata, righe) =>
  [testata, testata.map(() => '---'), ...righe].map((r) => `| ${r.join(' | ')} |`).join('\n');

/** I campi del colophon che un modello legge e l'altro no. */
function differenze(letture, primo, secondo) {
  const migliore = (inizio) =>
    letture.filter(
      (l) =>
        l.tipo === 'colophon' &&
        l.prova.startsWith(`${inizio}1600/`) &&
        l.prova.endsWith('/zone0.4'),
    );
  const righe = [];
  for (const a of migliore(primo)) {
    const b = migliore(secondo).find((l) => l.libro === a.libro);
    for (const { campo, letto } of a.campi) {
      const altro = b?.campi.find((c) => c.campo === campo)?.letto;
      if (altro !== undefined && altro !== letto) {
        righe.push([a.libro, campo, letto ? 'sì' : 'no', altro ? 'sì' : 'no']);
      }
    }
  }
  return righe.length ? tabella(['Libro', 'Campo', '`v5-latin`', '`v6-tiny`'], righe) : '';
}

export async function scriviRapporto() {
  const pezzi = ['# Rapporto OCR'];
  const cartelle = (await readdir('samples', { withFileTypes: true })).filter(
    (v) => v.isDirectory() && !v.name.startsWith('.') && v.name !== 'da-ordinare',
  );
  const verita = await Promise.all(
    cartelle.map(async (v) =>
      JSON.parse(await readFile(join('samples', v.name, 'verita.json'), 'utf8')),
    ),
  );
  const daControllare = verita.filter((v) => !v.controllato).length;
  pezzi.push(
    `${verita.length} libri. Ogni percentuale dice quanti campi visibili nella foto compaiono nel testo letto, non quanti saranno assegnati al campo giusto (piano 2). Il campo \`altro\` è escluso e i titoli originali in cirillico sono contati a parte. Dove l’editore chiama “edizione” la tiratura, \`edizione\` e \`ristampa\` dipendono dalla stessa riga e valgono due campi. Con così pochi libri uno solo sposta le percentuali di molti punti. I tempi sono del computer; quelli delle prove fatte solo sui colophon sono gonfiati, perché misurati con più pagine in parallelo.`,
  );
  if (daControllare) {
    pezzi.push(
      `**Numeri provvisori: ${daControllare} \`verita.json\` su ${verita.length} non sono ancora stati controllati con il libro in mano.**`,
    );
  }

  for (const browser of ['chromium', 'webkit']) {
    const tutte = await carica(browser);
    const principali = tutte.filter((l) => PRINCIPALI.includes(l.tipo));
    const extra = tutte.filter((l) => !PRINCIPALI.includes(l.tipo));
    if (!principali.length) continue;
    const prove = [...new Set(principali.map((l) => l.prova))].sort();
    pezzi.push(
      `## ${browser === 'webkit' ? 'WebKit (Safari)' : 'Chromium'}`,
      tabella(
        [
          'Prova',
          'Colophon',
          'Frontespizio',
          'Copertina',
          'Accenti esatti',
          'Titoli in cirillico, a parte',
          'Secondi per foto (mediana / massimo)',
          'MB',
        ],
        prove.map((prova) => {
          const sue = principali.filter((l) => l.prova === prova);
          const di = (tipo) => sue.filter((l) => l.tipo === tipo);
          const tempi = sue.map((l) => l.ms);
          return [
            `\`${prova}\``,
            letti(di('colophon')),
            letti(di('frontespizio')),
            letti(di('copertina')),
            accenti(sue),
            cirillici(sue),
            `${secondi(mediana(tempi))} / ${secondi(Math.max(...tempi))}`,
            PESI[prova.split('/').slice(0, 2).join('/')] ?? '',
          ];
        }),
      ),
    );

    // Il dettaglio per campo solo per le prove fatte su tutte le foto.
    const complete = prove.filter(
      (p) => new Set(principali.filter((l) => l.prova === p).map((l) => l.tipo)).size >= 3,
    );
    const campi = [...new Set(principali.flatMap((l) => l.campi.map((c) => c.campo)))];
    pezzi.push(
      '### Campo per campo, tutte le foto principali',
      tabella(
        ['Campo', ...complete.map((p) => `\`${p}\``)],
        campi.map((campo) => [
          campo,
          ...complete.map((p) =>
            letti(
              principali.filter((l) => l.prova === p),
              (c) => c.campo === campo,
            ),
          ),
        ]),
      ),
    );

    const confronto = differenze(principali, 'paddle/v5-latin/', 'paddle/v6-tiny/');
    if (confronto) pezzi.push('### Colophon: dove i due modelli PaddleOCR differiscono', confronto);

    pezzi.push('### Foto extra, misurate a parte');
    if (!extra.length) pezzi.push('Nessuna foto extra tra i campioni.');
    else {
      const righe = [];
      for (const l of extra.toSorted(
        (a, b) => a.tipo.localeCompare(b.tipo) || a.prova.localeCompare(b.prova),
      )) {
        const normale = principali.find(
          (p) => p.prova === l.prova && p.libro === l.libro && p.tipo === l.tipo.split('-')[0],
        );
        righe.push([
          l.tipo,
          l.libro,
          `\`${l.prova}\``,
          letti([l]),
          normale ? letti([normale]) : '-',
          secondi(l.ms),
        ]);
      }
      pezzi.push(
        tabella(
          ['Extra', 'Libro', 'Prova', 'Letti', 'Stessa pagina, foto normale', 'Secondi'],
          righe,
        ),
      );
    }
  }
  await writeFile('samples/rapporto-ocr.md', `${pezzi.join('\n\n')}\n`);
  console.log('Scritto samples/rapporto-ocr.md');
}
