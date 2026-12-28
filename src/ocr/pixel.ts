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

/**
 * Quanto è sfocata, da 0 a 1. Confronta i salti tra pixel vicini con quelli della stessa immagine
 * sfocata apposta: se cambiano poco, era già sfocata (Crété e altri, 2007). A differenza di una
 * semplice misura dei contorni non dipende da quanto testo c'è nella pagina.
 */
export function sfocatura({ dati, larghezza: w, altezza: h }: Grigi): number {
  const raggio = 4;
  const lungo = (passo: number, altro: number, quanti: number, linee: number) => {
    let salti = 0;
    let persi = 0;
    for (let linea = 0; linea < linee; linea += 2) {
      const inizio = linea * altro;
      const v = (i: number) => dati[inizio + Math.min(quanti - 1, Math.max(0, i)) * passo] ?? 0;
      let somma = 0;
      for (let i = -raggio; i <= raggio; i++) somma += v(i);
      for (let i = 1; i < quanti; i++) {
        const prima = somma;
        somma += v(i + raggio) - v(i - raggio - 1);
        const salto = Math.abs(v(i) - v(i - 1));
        // Sotto questa soglia è la grana del sensore, che fa sembrare nitida anche una foto mossa.
        if (salto < 6) continue;
        salti += salto;
        persi += Math.max(0, salto - Math.abs(somma - prima) / (2 * raggio + 1));
      }
    }
    return { salti, quanto: salti ? 1 - persi / salti : 1 };
  };
  // Il mosso ha una direzione sola: conta la peggiore. Una direzione quasi senza contorni non dice
  // nulla; se non ce ne sono in nessuna delle due, non si legge comunque niente.
  const due = [lungo(1, w, w, h), lungo(w, 1, h, w)];
  const massimo = Math.max(...due.map((d) => d.salti));
  return Math.max(...due.filter((d) => d.salti >= massimo * 0.1).map((d) => d.quanto));
}

/** Il grigio sotto cui sta la quota richiesta dei pixel. */
export function percentile({ dati }: Grigi, quota: number): number {
  const conteggi = new Uint32Array(256);
  for (const v of dati) conteggi[v] = (conteggi[v] ?? 0) + 1;
  let restano = dati.length * quota;
  for (let v = 0; v < 256; v++) {
    restano -= conteggi[v] ?? 0;
    if (restano <= 0) return v;
  }
  return 255;
}
