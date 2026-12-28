// Prende il posto di OpenCV e ONNX Runtime nella pagina (vedi `alias` in vite.config.ts).
// PaddleOCR.js li importa comunque, ma con `worker: true` usa solo le copie dentro il worker.
// OpenCV nella pagina violerebbe la CSP e peserebbe 10 MB.
export default {};
