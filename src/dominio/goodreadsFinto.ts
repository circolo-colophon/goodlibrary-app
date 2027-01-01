// Un'esportazione di Goodreads inventata, per i test: stesse colonne e stesse stranezze di una vera.

const COLONNE = [
  'Book Id',
  'Title',
  'Author',
  'Author l-f',
  'Additional Authors',
  'ISBN',
  'ISBN13',
  'My Rating',
  'Publisher',
  'Binding',
  'Number of Pages',
  'Year Published',
  'Original Publication Year',
  'Date Read',
  'Date Added',
  'Bookshelves',
  'Bookshelves with positions',
  'Exclusive Shelf',
  'My Review',
  'Spoiler',
  'Private Notes',
  'Read Count',
  'Owned Copies',
] as const;
export type Campi = Partial<Record<(typeof COLONNE)[number], string>>;

const cella = (testo: string) =>
  /[",\n]/.test(testo) ? `"${testo.replaceAll('"', '""')}"` : testo;

/** Una riga per libro. Ciò che manca prende il valore che ci mette Goodreads. */
export function esportazione(libri: Campi[], colonne: readonly string[] = COLONNE): string {
  const righe = libri.map((libro, i) => {
    const completo: Record<string, string> = {
      'Book Id': String(1000 + i),
      'My Rating': '0',
      'Date Added': '2024/01/02',
      'Exclusive Shelf': 'read',
      'Read Count': '1',
      'Owned Copies': '0',
      ...libro,
      ISBN: `="${libro.ISBN ?? ''}"`,
      ISBN13: `="${libro.ISBN13 ?? ''}"`,
    };
    return colonne.map((nome) => cella(completo[nome] ?? '')).join(',');
  });
  return [colonne.join(','), ...righe].join('\n').concat('\n');
}
