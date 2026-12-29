/**
 * Correzione leggera di luce e dominante gialla di una copertina fotografata in casa. Codice puro.
 *
 * Il riferimento è la carta: i punti più chiari e quasi senza colore. Se non ce ne sono, come in
 * una copertina tutta colorata, la tinta non si tocca.
 */

/** Oltre questa saturazione un punto chiaro è colorato davvero, non è bianco sotto una lampada. */
const QUASI_BIANCO = 0.3;
/** Meno di così non basta a fidarsi: può essere un riflesso. */
const QUOTA_MINIMA = 0.03;
const FORZA = 0.7;
/** Se è quasi tutta dello stesso colore tenue, probabilmente la carta è proprio di quel colore. */
const QUOTA_UNIFORME = 0.7;
const FORZA_UNIFORME = 0.3;
const CHIARO = 240;

export function correggi(dati: Uint8ClampedArray<ArrayBuffer>): Uint8ClampedArray<ArrayBuffer> {
  const punti = dati.length / 4;
  const passo = 4 * Math.max(1, Math.floor(punti / 40_000));
  const conteggi = new Uint32Array(256);
  let esaminati = 0;
  for (let i = 0; i < dati.length; i += passo) {
    const l = Math.round(luce(dati, i));
    conteggi[l] = (conteggi[l] ?? 0) + 1;
    esaminati++;
  }
  if (!esaminati) return dati;
  const livello = (quota: number) => {
    let restano = esaminati * quota;
    for (let v = 0; v < 256; v++) {
      restano -= conteggi[v] ?? 0;
      if (restano <= 0) return v;
    }
    return 255;
  };
  const [scuro, chiaro] = [livello(0.01), livello(0.99)];

  const carta = [0, 0, 0];
  let quanti = 0;
  for (let i = 0; i < dati.length; i += passo) {
    if (luce(dati, i) < Math.max(100, 0.75 * chiaro)) continue;
    const [r, g, b] = [dati[i] ?? 0, dati[i + 1] ?? 0, dati[i + 2] ?? 0];
    const massimo = Math.max(r, g, b);
    if ((massimo - Math.min(r, g, b)) / massimo > QUASI_BIANCO) continue;
    carta[0] = (carta[0] ?? 0) + r;
    carta[1] = (carta[1] ?? 0) + g;
    carta[2] = (carta[2] ?? 0) + b;
    quanti++;
  }
  const quota = quanti / esaminati;
  const conCarta = quota >= QUOTA_MINIMA;

  let guadagni = [1, 1, 1];
  if (conCarta) {
    const [r = 1, g = 1, b = 1] = carta.map((somma) => somma / quanti);
    const grigio = 0.299 * r + 0.587 * g + 0.114 * b;
    const forza = quota > QUOTA_UNIFORME ? FORZA_UNIFORME : FORZA;
    guadagni = [r, g, b].map((c) => entro(0.8, (grigio / c) ** forza, 1.25));
  }
  const schiarita = entro(1, CHIARO / Math.max(1, chiaro), conCarta ? 1.25 : 1.05);
  // Un velo grigio sui neri si toglie solo se ci sono davvero dei chiari e degli scuri.
  const velo = chiaro - scuro > 80 ? Math.min(12, scuro * 0.4) : 0;
  const stesa = (255 / (255 - velo)) * schiarita;

  const tabelle = guadagni.map((guadagno) =>
    Uint8ClampedArray.from({ length: 256 }, (_, v) => (v - velo) * stesa * guadagno),
  );
  const esito = new Uint8ClampedArray(dati.length);
  for (let i = 0; i < dati.length; i += 4) {
    for (let c = 0; c < 3; c++) esito[i + c] = tabelle[c]?.[dati[i + c] ?? 0] ?? 0;
    esito[i + 3] = dati[i + 3] ?? 255;
  }
  return esito;
}

const luce = (dati: Uint8ClampedArray, i: number) =>
  0.299 * (dati[i] ?? 0) + 0.587 * (dati[i + 1] ?? 0) + 0.114 * (dati[i + 2] ?? 0);

const entro = (minimo: number, valore: number, massimo: number) =>
  Math.min(massimo, Math.max(minimo, valore));
