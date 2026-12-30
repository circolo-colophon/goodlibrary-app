// Mette in public/ocr/ il motore e i modelli, serviti poi dal nostro sito e mai da terzi.
// I modelli di PaddleOCR non sono su npm: si scaricano una volta e se ne controlla l'impronta, da
// qualunque parte arrivino. Prima dalla nostra copia, così il sito si compila anche se l'origine sparisce.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const USCITA = 'public/ocr';
const COPIE = {
  'ort-1.24.3/ort-wasm-simd-threaded.jsep.mjs':
    'onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs',
  'ort-1.24.3/ort-wasm-simd-threaded.jsep.wasm':
    'onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm',
};
const FONTI = {
  // Una Release di questa repository. Se cambia un modello serve una Release nuova: mai modificarla.
  'la nostra copia':
    'https://github.com/circolo-colophon/goodlibrary-app/releases/download/modelli-ocr-1',
  "l'origine":
    'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0',
};
const TEMPO_MASSIMO = 60_000;
const MODELLI = JSON.parse(await readFile(new URL('./modelli.json', import.meta.url), 'utf8'));

const impronta = (byte) => createHash('sha256').update(byte).digest('hex');

/** Dalla prima fonte che dà il file giusto. Uno con un'impronta diversa vale come mancante. */
async function scarica(nome, attesa) {
  const problemi = [];
  for (const [fonte, indirizzo] of Object.entries(FONTI)) {
    try {
      const risposta = await fetch(`${indirizzo}/${nome}`, {
        signal: AbortSignal.timeout(TEMPO_MASSIMO),
      });
      if (!risposta.ok) throw new Error(`risposta ${risposta.status}`);
      const byte = Buffer.from(await risposta.arrayBuffer());
      if (impronta(byte) !== attesa) throw new Error('impronta diversa da quella attesa');
      console.log(`${nome}: scaricato da ${fonte}`);
      return byte;
    } catch (errore) {
      problemi.push(`${fonte}: ${errore.message}`);
      console.warn(`${nome}: non da ${fonte} (${errore.message})`);
    }
  }
  throw new Error(`${nome} non si può scaricare. ${problemi.join('; ')}`);
}

for (const [uscita, origine] of Object.entries(COPIE)) {
  const file = join(USCITA, uscita);
  await mkdir(dirname(file), { recursive: true });
  await copyFile(join('node_modules', origine), file);
}
await mkdir(join(USCITA, 'paddle'), { recursive: true });
await Promise.all(
  Object.entries(MODELLI).map(async ([nome, attesa]) => {
    const file = join(USCITA, 'paddle', nome);
    const presente = await readFile(file).catch(() => null);
    if (presente && impronta(presente) === attesa) return;
    await writeFile(file, await scarica(nome, attesa));
  }),
);
