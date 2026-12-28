/** Operazioni sui livelli di grigio, un byte per pixel. Codice puro: gira anche in Node. */

export interface Grigi {
  dati: Uint8ClampedArray;
  larghezza: number;
  altezza: number;
}

export function inGrigi(rgba: Uint8ClampedArray, larghezza: number, altezza: number): Grigi {
  const dati = new Uint8ClampedArray(larghezza * altezza);
  for (let i = 0, j = 0; i < dati.length; i++, j += 4) {
    dati[i] = 0.299 * (rgba[j] ?? 0) + 0.587 * (rgba[j + 1] ?? 0) + 0.114 * (rgba[j + 2] ?? 0);
  }
  return { dati, larghezza, altezza };
}

/**
 * Riporta ogni zona alla stessa luminosità e allo stesso contrasto, confrontando ogni pixel con
 * media e deviazione del suo intorno. Attenua le ombre del telefono e i fogli ingialliti.
 */
export function contrastoLocale(img: Grigi): Grigi {
  const { dati, larghezza: w, altezza: h } = img;
  const raggio = Math.max(8, Math.round(Math.max(w, h) / 50));
  const riga = w + 1;
  // Tabelle delle somme: la media di un rettangolo qualsiasi costa quattro letture.
  const somme = new Float64Array(riga * (h + 1));
  const quadrati = new Float64Array(riga * (h + 1));
  for (let y = 0; y < h; y++) {
    let s = 0;
    let q = 0;
    for (let x = 0; x < w; x++) {
      const v = dati[y * w + x] ?? 0;
      s += v;
      q += v * v;
      const i = (y + 1) * riga + x + 1;
      somme[i] = (somme[i - riga] ?? 0) + s;
      quadrati[i] = (quadrati[i - riga] ?? 0) + q;
    }
  }
  const esito = new Uint8ClampedArray(dati.length);
  for (let y = 0; y < h; y++) {
    const sopra = Math.max(0, y - raggio) * riga;
    const sotto = Math.min(h, y + raggio + 1) * riga;
    for (let x = 0; x < w; x++) {
      const sx = Math.max(0, x - raggio);
      const dx = Math.min(w, x + raggio + 1);
      const area = ((sotto - sopra) / riga) * (dx - sx);
      const somma = (t: Float64Array) =>
        (t[sotto + dx] ?? 0) - (t[sotto + sx] ?? 0) - (t[sopra + dx] ?? 0) + (t[sopra + sx] ?? 0);
      const media = somma(somme) / area;
      const deviazione = Math.sqrt(Math.max(0, somma(quadrati) / area - media * media));
      // Il minimo impedisce di ingigantire la grana dove non c'è scritto nulla.
      esito[y * w + x] = 170 + (((dati[y * w + x] ?? 0) - media) * 60) / Math.max(12, deviazione);
    }
  }
  return { dati: esito, larghezza: w, altezza: h };
}

/**
 * Pendenza delle righe di testo in gradi, tra -8 e 8; positiva se scendono verso destra.
 * All'angolo giusto le righe si allineano e il profilo orizzontale ha i salti più netti.
 */
export function pendenza({ dati, larghezza: w, altezza: h }: Grigi): number {
  const bordi: [number, number, number][] = [];
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 0; x < w; x += 2) {
      const salto = Math.abs((dati[(y + 1) * w + x] ?? 0) - (dati[(y - 1) * w + x] ?? 0));
      if (salto > 40) bordi.push([x - w / 2, y, salto]);
    }
  }
  let migliore = 0;
  let massimo = -1;
  for (let gradi = -8; gradi <= 8; gradi += 0.5) {
    const tangente = Math.tan((gradi * Math.PI) / 180);
    const profilo = new Float64Array(h * 2);
    for (const [x, y, peso] of bordi) {
      const i = Math.round(y - x * tangente + h / 2);
      profilo[i] = (profilo[i] ?? 0) + peso;
    }
    let nettezza = 0;
    for (let i = 1; i < profilo.length; i++) {
      nettezza += ((profilo[i] ?? 0) - (profilo[i - 1] ?? 0)) ** 2;
    }
    if (nettezza > massimo) {
      massimo = nettezza;
      migliore = gradi;
    }
  }
  return migliore;
}
