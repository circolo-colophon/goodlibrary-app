/** Cifra di controllo di un ISBN a 10 o 13 cifre, già senza trattini. */
export function isbnValido(cifre: string): boolean {
  if (/^97[89]\d{10}$/.test(cifre)) {
    const somma = [...cifre].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0);
    return somma % 10 === 0;
  }
  if (/^\d{9}[\dX]$/.test(cifre)) {
    const somma = [...cifre].reduce((t, c, i) => t + (c === 'X' ? 10 : Number(c)) * (10 - i), 0);
    return somma % 11 === 0;
  }
  return false;
}

export interface IsbnLetto {
  /** Come stampato, con i trattini se ci sono. */
  valore: string;
  conEtichetta: boolean;
}

/** L'ISBN in una riga, solo se la cifra di controllo torna. */
export function leggiIsbn(riga: string): IsbnLetto | null {
  const etichetta = /\b(?:[il1]sbn|ean)(?:[-\s]?1[03](?=\s*:))?[^\dOIl]{0,6}/i.exec(riga);
  const prove = etichetta
    ? [riga.slice(etichetta.index + etichetta[0].length)]
    : [...riga.matchAll(/(?<!\d)97[89][\d\s-]{10,17}/g)].map((m) => m[0]);
  for (const prova of prove) {
    // Dopo l'etichetta ci sono solo cifre: una lettera simile è un errore dell'OCR.
    const testo = prova.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/[–—]/g, '-');
    for (const lunghezza of [13, 10]) {
      let cifre = '';
      let fine = 0;
      while (fine < testo.length && cifre.length < lunghezza) {
        const segno = testo[fine] ?? '';
        if (/[\dXx]/.test(segno)) cifre += segno.toUpperCase();
        else if (!/[\s.-]/.test(segno)) break;
        fine++;
      }
      if (!isbnValido(cifre)) continue;
      const scritto = testo.slice(0, fine).replace(/[\s.]/g, '').toUpperCase();
      return { valore: scritto.replace(/^-+|-+$/g, ''), conEtichetta: Boolean(etichetta) };
    }
  }
  return null;
}
