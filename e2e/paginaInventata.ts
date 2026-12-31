import type { Page } from '@playwright/test';

// Una pagina di romanzo che non esiste, e la sua "foto": curva verso la rilegatura, con il bordo della
// pagina accanto, come vengono davvero fotografando un libro aperto.

/** Le righe com'è composta la pagina; quelle con uno spazio davanti cominciano un capoverso. */
export const RIGHE = [
  'La lanterna girava piano, e a ogni giro la stanza di car-',
  'ta tornava bianca come la prima volta. Ada contò fino a',
  'sette, poi smise di contare e ascoltò il vento.',
  ' Nessuno, nel paese basso, avrebbe creduto che un faro',
  'potesse stare in piedi così, piegato foglio su foglio, sen-',
  'za un chiodo e senza un sasso. Eppure le barche rientra-',
  'vano tutte, e al mattino le reti erano stese ad asciugare',
  'lungo il muro del cimitero, dove nessuno le toccava.',
  ' Il custode salì con il lume in mano. Aveva le scarpe',
  'bagnate e un modo di guardare i gradini che pareva una',
  'domanda. Si fermò sulla porta, a prendere fiato, e per un',
  'poco non disse nulla di quello che era venuto a dire.',
  ' Non è il mare che fa rumore, pensò Ada. È la casa che',
  'gli risponde, con tutte le sue finestre insieme.',
  ' Quella notte lasciarono aperta la porta grande. Il ven-',
  'to entrò fino alla cucina, spense due candele e se ne an-',
  'dò com’era venuto, portandosi via soltanto l’odore della',
  'colla e qualche parola detta a bassa voce.',
  ' Al mattino sulla scala c’era la sabbia, una striscia sot-',
  'tile e diritta, come se qualcuno fosse salito senza alzare',
  'i piedi. Ada la raccolse con la mano e la mise in tasca.',
];
export const NUMERO = 48;

const [LARGA, ALTA] = [900, 1300];
const MARGINE = 90;
const altezza = (i: number) => 150 + i * 47;

/** Le righe come le restituirebbe il motore, letta la pagina spianata: per quello finto. */
export const LETTE = [
  { testo: String(NUMERO), x: MARGINE, y: 70, w: 40 },
  ...RIGHE.map((testo, i) => ({
    testo: testo.trim(),
    x: MARGINE + (testo.startsWith(' ') ? 36 : 0),
    y: altezza(i),
    w: Math.min(720, 28 + testo.trim().length * 12.4),
  })),
].map(({ testo, x, y, w }) => ({
  testo,
  confidenza: 0.99,
  box: { x: x / LARGA, y: y / ALTA, w: w / LARGA, h: 28 / ALTA },
  altezza: 28 / ALTA,
}));

/** A che altezza della pagina spianata sta una riga, da 0 a 1. */
export const quotaDi = (riga: number): number => (altezza(riga) + 14) / ALTA;

export async function fotoPagina(
  pagina: Page,
  {
    curva = 60,
    gradi = 0,
    vuota = false,
  }: { curva?: number; gradi?: number; vuota?: boolean } = {},
) {
  const dati = await pagina.evaluate(
    ({ righe, numero, larga, alta, margine, curva, gradi, vuota }) => {
      const tela = (w: number, h: number) => {
        const una = document.createElement('canvas');
        [una.width, una.height] = [w, h];
        const disegno = una.getContext('2d');
        if (!disegno) throw new Error('canvas');
        return { una, disegno };
      };
      // Al doppio, così le lettere restano nitide anche dopo averle piegate.
      const piana = tela(larga * 2, alta * 2);
      piana.disegno.scale(2, 2);
      piana.disegno.fillStyle = '#f4efe2';
      piana.disegno.fillRect(0, 0, larga, alta);
      piana.disegno.fillStyle = '#1c1a18';
      piana.disegno.textBaseline = 'top';
      piana.disegno.font = '28px Georgia, serif';
      if (!vuota) {
        piana.disegno.fillText(String(numero), margine, 70);
        righe.forEach((riga, i) => {
          const rientro = riga.startsWith(' ') ? 36 : 0;
          piana.disegno.fillText(riga.trim(), margine + rientro, 150 + i * 47, 720 - rientro);
        });
      }
      const foto = tela(larga * 2, alta * 2);
      foto.disegno.fillStyle = '#b9b2a2';
      foto.disegno.fillRect(0, 0, larga * 2, alta * 2);
      foto.disegno.translate(larga, alta);
      foto.disegno.rotate((gradi * Math.PI) / 180);
      foto.disegno.translate(-larga, -alta);
      // Una colonna alla volta, sempre più in basso avvicinandosi alla rilegatura.
      for (let x = 0; x < larga * 2; x++) {
        const giu = 2 * curva * Math.max(0, (x / (larga * 2) - 0.45) / 0.55) ** 2;
        foto.disegno.drawImage(piana.una, x, 0, 1, alta * 2, x, giu, 1, alta * 2);
      }
      return foto.una.toDataURL('image/jpeg', 0.92).split(',')[1] ?? '';
    },
    {
      righe: RIGHE,
      numero: NUMERO,
      larga: LARGA,
      alta: ALTA,
      margine: MARGINE,
      curva,
      gradi,
      vuota,
    },
  );
  return { name: 'pagina.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(dati, 'base64') };
}
