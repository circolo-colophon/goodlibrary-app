// Mette in public/ocr/ i motori e i modelli, serviti poi dal nostro sito e mai da terzi.
// I modelli di PaddleOCR non sono su npm: si scaricano una volta e se ne controlla l'impronta.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const USCITA = 'public/ocr';
const COPIE = {
  'tesseract/worker.min.js': 'tesseract.js/dist/worker.min.js',
  'tesseract/tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract/tesseract-core-simd-lstm.wasm.js':
    'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract/tesseract-core-relaxedsimd-lstm.wasm.js':
    'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract/best_int/ita.traineddata.gz':
    '@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz',
  'tesseract/completo/ita.traineddata.gz': '@tesseract.js-data/ita/4.0.0/ita.traineddata.gz',
  'ort-1.24.3/ort-wasm-simd-threaded.jsep.mjs':
    'onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs',
  'ort-1.24.3/ort-wasm-simd-threaded.jsep.wasm':
    'onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm',
};
const ORIGINE =
  'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0';
const MODELLI = JSON.parse(await readFile(new URL('./modelli.json', import.meta.url), 'utf8'));

// Con --sito mette solo ciò che l'app pubblicata usa davvero, senza i motori in prova.
const sito = process.argv.includes('--sito');
const serve = (nome) => !sito || !/tesseract|v6_small/.test(nome);

const impronta = (byte) => createHash('sha256').update(byte).digest('hex');

for (const [uscita, origine] of Object.entries(COPIE)) {
  if (!serve(uscita)) continue;
  const file = join(USCITA, uscita);
  await mkdir(dirname(file), { recursive: true });
  await copyFile(join('node_modules', origine), file);
}
await mkdir(join(USCITA, 'paddle'), { recursive: true });
await Promise.all(
  Object.entries(MODELLI).map(async ([nome, attesa]) => {
    if (!serve(nome)) return;
    const file = join(USCITA, 'paddle', nome);
    const presente = await readFile(file).catch(() => null);
    if (presente && impronta(presente) === attesa) return;
    console.log(`Scarico ${nome}`);
    const risposta = await fetch(`${ORIGINE}/${nome}`);
    if (!risposta.ok) throw new Error(`${nome}: risposta ${risposta.status}`);
    const byte = Buffer.from(await risposta.arrayBuffer());
    if (impronta(byte) !== attesa) throw new Error(`${nome}: impronta diversa da quella attesa`);
    await writeFile(file, byte);
  }),
);
