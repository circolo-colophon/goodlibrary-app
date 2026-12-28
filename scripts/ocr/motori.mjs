// Mette in public/ocr/ il motore e i modelli, serviti poi dal nostro sito e mai da terzi.
// I modelli di PaddleOCR non sono su npm: si scaricano una volta e se ne controlla l'impronta.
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
const ORIGINE =
  'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0';
const MODELLI = JSON.parse(await readFile(new URL('./modelli.json', import.meta.url), 'utf8'));

const impronta = (byte) => createHash('sha256').update(byte).digest('hex');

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
    console.log(`Scarico ${nome}`);
    const risposta = await fetch(`${ORIGINE}/${nome}`);
    if (!risposta.ok) throw new Error(`${nome}: risposta ${risposta.status}`);
    const byte = Buffer.from(await risposta.arrayBuffer());
    if (impronta(byte) !== attesa) throw new Error(`${nome}: impronta diversa da quella attesa`);
    await writeFile(file, byte);
  }),
);
