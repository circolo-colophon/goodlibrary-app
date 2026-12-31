// Dalle schede di SBN al numero di pagine da proporre. Codice puro: niente rete né file.

/** L'ISBN con 13 cifre, senza trattini; `null` se la cifra di controllo non torna. */
export function isbn13(testo) {
  const cifre = String(testo ?? '')
    .toUpperCase()
    .replace(/[^0-9X]/g, '');
  if (/^\d{13}$/.test(cifre)) return controllo13(cifre) === cifre[12] ? cifre : null;
  if (!/^\d{9}[\dX]$/.test(cifre) || controllo10(cifre) !== cifre[9]) return null;
  const nuovo = `978${cifre.slice(0, 9)}`;
  return nuovo + controllo13(nuovo);
}

/** La forma con 10 cifre, con cui SBN conosce molti libri di prima del 2007. */
export function isbn10(tredici) {
  if (!tredici.startsWith('978')) return null;
  const nove = tredici.slice(3, 12);
  return nove + controllo10(nove);
}

const somma = (cifre, peso) => [...cifre].reduce((s, cifra, i) => s + Number(cifra) * peso(i), 0);
const controllo13 = (cifre) =>
  String((10 - (somma(cifre.slice(0, 12), (i) => (i % 2 ? 3 : 1)) % 10)) % 10);
const controllo10 = (cifre) => {
  const resto = (11 - (somma(cifre.slice(0, 9), (i) => 10 - i) % 11)) % 11;
  return resto === 10 ? 'X' : String(resto);
};

/**
 * L'ultima pagina numerata in cifre arabe: `XXIII, 294 p.` dà 294. Tra parentesi quadre SBN mette le
 * pagine senza numero, e dopo `p.` le tavole: non contano.
 */
export function ultimaPagina(descrizione) {
  const pagine = /^(.*?\d\]?)\s*p\b/i.exec(descrizione)?.[1] ?? '';
  const numeri = pagine.replace(/\[[^\]]*\]/g, ' ').match(/\d+/g) ?? [];
  return Math.max(0, ...numeri.map(Number)) || null;
}

const volumiIn = (descrizione) => Number(/^\s*(\d+)\s*v(ol|\b)/i.exec(descrizione)?.[1] ?? 0);

const parole = (testo) =>
  String(testo)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\d]+/gu) ?? [];

/** Se due titoli hanno almeno una parola in comune, anche scritta un po' diversa in fondo. */
export function titoliSimili(uno, altro) {
  const [a, b] = [parole(uno), parole(altro)];
  if (a.join(' ') === b.join(' ')) return true;
  const radici = (tutte) => tutte.filter((p) => p.length > 2).map((p) => p.slice(0, 5));
  const sue = new Set(radici(b));
  return radici(a).some((radice) => sue.has(radice));
}

/**
 * Che cosa proporre per un libro. È sicuro un numero letto sul libro vero, o l'unico che SBN conosce
 * per quell'ISBN. Se le ristampe ne hanno di diversi si propone quello della stampa più vicina alla
 * mia; se non si sa quale ho, il più frequente. `pagine` è `null` se non c'è nulla da proporre.
 */
export function proponi({ titolo, stampa = null }, schede, lettoSulLibro = null) {
  const proposta = (pagine, sicuro, tutti = [], nota = null) => ({
    pagine,
    sicuro,
    alternative: [...new Set(tutti)].filter((numero) => numero !== pagine),
    nota,
  });
  if (lettoSulLibro) return proposta(lettoSulLibro, true);
  if (!schede.length) return proposta(null, false, [], 'SBN non conosce questo ISBN.');

  const conNumero = schede.flatMap((scheda) => {
    const pagine = ultimaPagina(scheda.descrizione);
    return pagine ? [{ ...scheda, pagine }] : [];
  });
  const volumi = Math.max(...schede.map(({ descrizione }) => volumiIn(descrizione)));
  if (volumi > 1) {
    const parti = conNumero.map(({ pagine }) => pagine);
    // Con le ristampe di mezzo non si saprebbe quali sommare.
    if (parti.length !== volumi) {
      return proposta(null, false, [], `In SBN è in ${volumi} volumi, senza un numero per tutti.`);
    }
    const totale = parti.reduce((a, b) => a + b, 0);
    const nota = `In SBN è in ${volumi} volumi: ${parti.join(' + ')} pagine. Questa è la somma.`;
    return proposta(totale, false, parti, nota);
  }
  if (!conNumero.length) return proposta(null, false, [], 'In SBN manca il numero di pagine.');

  const quante = new Map();
  for (const { pagine } of conNumero) quante.set(pagine, (quante.get(pagine) ?? 0) + 1);
  const frequenti = [...quante.keys()].sort((a, b) => quante.get(b) - quante.get(a));
  const distanza = ({ anno }) => (stampa ? Math.abs((anno ?? 0) - stampa) : 0);
  const [scelta] = [...conNumero].sort(
    (a, b) => distanza(a) - distanza(b) || quante.get(b.pagine) - quante.get(a.pagine),
  );
  if (!schede.some((scheda) => titoliSimili(titolo, scheda.titolo))) {
    const nota = 'In SBN questo ISBN ha un altro titolo: controlla che sia giusto.';
    return proposta(scelta.pagine, false, frequenti, nota);
  }
  if (quante.size === 1) return proposta(scelta.pagine, true);
  const nota = 'In SBN le ristampe hanno numeri diversi.';
  return proposta(scelta.pagine, false, frequenti, nota);
}
