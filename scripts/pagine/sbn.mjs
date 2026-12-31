// Chiede al catalogo SBN le schede di un ISBN, con Z39.50: è l'accesso che SBN offre ai programmi
// (https://opac.sbn.it/accesso-z39.50-a-opac-sbn). Del protocollo c'è solo ciò che serve qui.
// Verso SBN parte soltanto l'ISBN.
import { connect } from 'node:net';

const SCADENZA = 30_000;
const SCHEDE_MASSIME = 40;

// BER: ogni pezzo è etichetta, lunghezza, contenuto.

const CONTESTO = 2;
const UNIVERSALE = 0;

function etichetta(classe, composto, numero) {
  const primo = (classe << 6) | (composto << 5);
  if (numero < 31) return Buffer.from([primo | numero]);
  const cifre = [numero & 127];
  for (let n = numero >> 7; n; n >>= 7) cifre.unshift(128 | (n & 127));
  return Buffer.from([primo | 31, ...cifre]);
}

function lunghezza(n) {
  if (n < 128) return Buffer.from([n]);
  const byte = [];
  for (let resto = n; resto; resto = Math.floor(resto / 256)) byte.unshift(resto % 256);
  return Buffer.from([128 | byte.length, ...byte]);
}

/** `contenuto` è un testo, dei byte, o un elenco di altri pezzi. */
export function pezzo(numero, contenuto, { classe = CONTESTO } = {}) {
  const composto = Array.isArray(contenuto);
  const dati = composto ? Buffer.concat(contenuto) : Buffer.from(contenuto);
  return Buffer.concat([etichetta(classe, composto ? 1 : 0, numero), lunghezza(dati.length), dati]);
}

export function intero(numero, valore) {
  const byte = [];
  for (let resto = valore; resto; resto = Math.floor(resto / 256)) byte.unshift(resto % 256);
  // Il primo bit è il segno.
  if (!byte.length || byte[0] > 127) byte.unshift(0);
  return pezzo(numero, Buffer.from(byte));
}

function oid(...numeri) {
  const [a, b, ...altri] = numeri;
  return Buffer.from([
    a * 40 + b,
    ...altri.flatMap((numero) => {
      const cifre = [numero & 127];
      for (let n = numero >> 7; n; n >>= 7) cifre.unshift(128 | (n & 127));
      return cifre;
    }),
  ]);
}
const BIB1 = oid(1, 2, 840, 10003, 3, 1);
const UNIMARC = oid(1, 2, 840, 10003, 5, 1);

/** Il pezzo che comincia in `da`; `null` se non è ancora arrivato tutto. */
export function leggiPezzo(byte, da = 0) {
  let i = da;
  const prossimo = () => (i < byte.length ? byte[i++] : null);
  const primo = prossimo();
  if (primo === null) return null;
  let numero = primo & 31;
  if (numero === 31) {
    numero = 0;
    for (let altro = 128; altro & 128; ) {
      altro = prossimo();
      if (altro === null) return null;
      numero = numero * 128 + (altro & 127);
    }
  }
  const composto = Boolean(primo & 32);
  let quanto = prossimo();
  if (quanto === null) return null;
  if (quanto === 128) {
    // Lunghezza non dichiarata: finisce con due zeri.
    const inizio = i;
    while (byte[i] !== 0 || byte[i + 1] !== 0) {
      const figlio = leggiPezzo(byte, i);
      if (!figlio) return null;
      i = figlio.dopo;
    }
    return { numero, composto, dati: byte.subarray(inizio, i), dopo: i + 2 };
  }
  if (quanto > 128) {
    const cifre = quanto & 127;
    if (i + cifre > byte.length) return null;
    quanto = 0;
    for (let n = 0; n < cifre; n++) quanto = quanto * 256 + byte[i++];
  }
  if (i + quanto > byte.length) return null;
  return { numero, composto, dati: byte.subarray(i, i + quanto), dopo: i + quanto };
}

export function figli(dati) {
  const trovati = [];
  for (let i = 0; i < dati.length; ) {
    const figlio = leggiPezzo(dati, i);
    if (!figlio) throw new Error('Risposta di SBN incompleta.');
    trovati.push(figlio);
    i = figlio.dopo;
  }
  return trovati;
}

const comeNumero = (dati) => dati.reduce((somma, byte) => somma * 256 + byte, 0);

/** Le schede UNIMARC dentro una risposta, a qualunque profondità. */
function schedeIn(dati) {
  return figli(dati).flatMap((figlio) => {
    if (figlio.composto) return schedeIn(figlio.dati);
    const inizio = figlio.dati.subarray(0, 5).toString('latin1');
    return figlio.dati.length > 24 && /^\d{5}$/.test(inizio) ? [figlio.dati] : [];
  });
}

/** Da una scheda si tiene solo ciò che serve: titolo, edizione, anno e quante pagine. */
export function leggiScheda(byte) {
  const base = Number(byte.subarray(12, 17).toString('latin1'));
  const campi = new Map();
  for (let i = 24; i + 12 <= base; i += 12) {
    const voce = byte.subarray(i, i + 12).toString('latin1');
    const [nome, quanto, da] = [voce.slice(0, 3), Number(voce.slice(3, 7)), Number(voce.slice(7))];
    if (!campi.has(nome)) campi.set(nome, byte.subarray(base + da, base + da + quanto).toString());
  }
  const sotto = (campo, lettera) =>
    (campi.get(campo) ?? '')
      .split('\u001f')
      .slice(1)
      .find((parte) => parte.startsWith(lettera))
      ?.slice(1)
      // Alcuni titoli hanno segni che dicono dove comincia l'ordine alfabetico.
      .replace(/\p{Cc}/gu, '')
      .trim() ?? '';
  return {
    titolo: sotto('200', 'a'),
    anno: Number(/\d{4}/.exec(sotto('210', 'd'))?.[0]) || null,
    descrizione: sotto('215', 'a'),
  };
}

export class Sbn {
  #presa = null;
  #ultima = 0;

  constructor({ host = 'opac.sbn.it', porta = 2100, pausa = 1_000 } = {}) {
    Object.assign(this, { host, porta, pausa });
  }

  /** Le schede di un ISBN: nessuna se SBN non lo conosce. Un errore non è mai «nessuna». */
  async cerca(isbn) {
    try {
      if (!this.#presa) await this.#apri();
      await this.#aspetta();
      const quante = await this.#trova(isbn);
      const schede = [];
      for (let n = 1; n <= Math.min(quante, SCHEDE_MASSIME); n++) {
        await this.#aspetta();
        schede.push(...(await this.#prendi(n)));
      }
      if (quante && !schede.length) throw new Error('SBN non ha mandato le schede.');
      return schede.map(leggiScheda);
    } catch (errore) {
      this.chiudi();
      throw errore;
    }
  }

  chiudi() {
    this.#presa?.destroy();
    this.#presa = null;
  }

  /** Mai più di una richiesta per volta, e mai prima della pausa. */
  async #aspetta() {
    const manca = this.#ultima + this.pausa - Date.now();
    if (manca > 0) await new Promise((fatto) => setTimeout(fatto, manca));
    this.#ultima = Date.now();
  }

  async #apri() {
    const presa = connect({ host: this.host, port: this.porta });
    presa.setTimeout(SCADENZA, () => presa.destroy(new Error('SBN non risponde.')));
    this.#presa = presa;
    // Chi aspetta una risposta ha i propri ascoltatori: questo evita solo che un errore arrivato
    // tra una richiesta e l'altra chiuda il programma.
    presa.on('error', () => {});
    presa.on('close', () => {
      if (this.#presa === presa) this.#presa = null;
    });
    const risposta = await this.#scambia(
      pezzo(20, [
        pezzo(3, Buffer.from([0x05, 0xe0])),
        pezzo(4, Buffer.from([0x05, 0xc0])),
        intero(5, 1 << 20),
        intero(6, 1 << 20),
        pezzo(111, 'numeri-di-pagina'),
      ]),
      21,
    );
    if (!risposta.get(12)?.[0]) throw new Error('SBN non accetta il collegamento.');
  }

  async #trova(isbn) {
    // BIB-1: attributo 1 (che cosa si cerca) = 7 (ISBN).
    const attributi = pezzo(44, [
      pezzo(16, [intero(120, 1), intero(121, 7)], { classe: UNIVERSALE }),
    ]);
    const domanda = pezzo(1, [
      pezzo(6, BIB1, { classe: UNIVERSALE }),
      pezzo(0, [pezzo(102, [attributi, pezzo(45, isbn)])]),
    ]);
    const risposta = await this.#scambia(
      pezzo(22, [
        intero(13, 0),
        intero(14, 1),
        intero(15, 0),
        pezzo(16, Buffer.from([0xff])),
        pezzo(17, 'default'),
        pezzo(18, [pezzo(105, 'nopac')]),
        pezzo(104, UNIMARC),
        pezzo(21, [domanda]),
      ]),
      23,
    );
    if (!risposta.get(22)?.[0]) throw new Error('SBN ha rifiutato la ricerca.');
    return comeNumero(risposta.get(23) ?? []);
  }

  async #prendi(quale) {
    const risposta = await this.#scambia(
      pezzo(24, [
        pezzo(31, 'default'),
        intero(30, quale),
        intero(29, 1),
        pezzo(19, [pezzo(0, 'F')]),
        pezzo(104, UNIMARC),
      ]),
      25,
    );
    return schedeIn(risposta.get(28) ?? Buffer.alloc(0));
  }

  /** Manda una richiesta e aspetta la sua risposta, divisa nei suoi pezzi. */
  #scambia(richiesta, attesa) {
    const presa = this.#presa;
    if (!presa) return Promise.reject(new Error('Il collegamento con SBN è caduto.'));
    return new Promise((risolvi, rifiuta) => {
      let arrivati = Buffer.alloc(0);
      const finisci = (errore, risposta) => {
        presa.off('data', arriva);
        presa.off('close', chiusa);
        presa.off('error', finisci);
        if (errore) rifiuta(errore);
        else risolvi(risposta);
      };
      const chiusa = () => finisci(new Error('SBN ha chiuso il collegamento.'));
      const arriva = (parte) => {
        arrivati = Buffer.concat([arrivati, parte]);
        try {
          const intera = leggiPezzo(arrivati);
          if (!intera) return;
          if (intera.numero !== attesa) throw new Error('Risposta di SBN inattesa.');
          finisci(null, new Map(figli(intera.dati).map(({ numero, dati }) => [numero, dati])));
        } catch (errore) {
          finisci(errore);
        }
      };
      presa.on('data', arriva);
      presa.on('close', chiusa);
      presa.on('error', finisci);
      presa.write(richiesta);
    });
  }
}
