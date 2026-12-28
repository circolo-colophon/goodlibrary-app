import type { Frase } from './frasi';
import { leggiPersone } from './nomi';

export interface Credito {
  ruoli: ('traduttori' | 'curatori')[];
  nomi: string[];
  frase: Frase;
  /** Riguarda un altro testo contenuto nel libro, per esempio un saggio in appendice. */
  secondario: boolean;
}

const INIZIO_RUOLO =
  /^(?:e |con |nuova |prima |edizione |testo |testi |introduzion|prefazion|postfazion|presentazion|premessa|saggio|un saggio|uno scritto|scritt[oi]|not[ae]\b|traduz|trad\b|tradott|traduttor|traduttrice|version|a cura|cura\b|curat|scelta|revision|comment|apparat|cronologi|antologi|illustrazion|disegn|immagin|copertina|progetto|grafic)/i;
const TRADUCE = /\b(?:traduz\p{L}*|trad\b|tradott\p{L}*|traduttor\p{L}*|traduttrice|version[ei])/iu;
const CURA = /\bcura\b|\bcurat[oaei]\b|\bcurat(?:ore|ori|rice)\b/i;
/** È il lavoro della redazione, non quello di un curatore. */
const CURA_EDITORIALE = /\bcura editoriale\b/gi;
const ALTRO_LAVORO =
  /grafic|copertina|immagin|redazion|redazional|impaginazion|stampa|foto|illustrazion|disegn|logo|collana|ufficio|editing/i;

/** Dove finisce l'elenco dei nomi. */
const FINE_NOMI = /\s+con\s+|\s+[-–—]\s+|[(©;\d]|,\s*(?=\d)|\.\s*$/;

function separa(testo: string): string[] {
  const parti = testo.split(/\s*;\s*|(?<=\p{L}{3})\.\s+[-–—]?\s*(?=\p{Lu})|\s+\/\s+/u);
  // `Introduzione di Anna Verdi, traduzione di Carlo Neri`: solo se prima della virgola c'è già
  // un nome, altrimenti è un elenco di ruoli della stessa persona.
  return parti.flatMap((parte) => {
    const taglio =
      /\s(?:di|da)\s.+?(,\s*|\s+e\s+)(?=(?:con |a )?(?:traduz|cura\b|introduz|not[ae]\b|prefaz|postfaz))/i.exec(
        parte,
      );
    if (!taglio?.[1]) return [parte];
    const fine = taglio.index + taglio[0].length;
    return [parte.slice(0, fine - taglio[1].length), parte.slice(fine)];
  });
}

/** Una riga che attribuisce un lavoro a qualcuno: non è mai titolo né autore. */
export const sembraCredito = (testo: string) =>
  INIZIO_RUOLO.test(testo) &&
  (TRADUCE.test(testo) || CURA.test(testo) || /\s(?:di|da)\b/i.test(testo));

/** Traduttori e curatori dichiarati in una pagina qualsiasi. */
export function leggiCrediti(frasi: Frase[]): Credito[] {
  const crediti: Credito[] = [];
  let contesto = 0;
  for (const frase of frasi) {
    // Il © e la traduzione che seguono `Per il saggio di ...` riguardano solo quel saggio.
    if (/^per (?:il|la|lo|l'|i|gli|le) ?\S+(?: \S+)? (?:di|da)\b/i.test(frase.testo)) {
      contesto = 3;
    } else if (contesto > 0) contesto--;
    const testo = frase.testo.replace(/\b(traduzione|cura)(di)\b/gi, '$1 $2');
    for (const parte of separa(testo)) {
      if (!INIZIO_RUOLO.test(parte)) continue;
      for (const stacco of parte.matchAll(/\s(?:di|da)\s+|\s*:\s*/gi)) {
        const ruolo = parte.slice(0, stacco.index);
        const resto = parte.slice(stacco.index + stacco[0].length).split(FINE_NOMI)[0] ?? '';
        const nomi = leggiPersone(resto).map((p) => p.nome);
        if (!nomi.length) continue;
        const ruoli: Credito['ruoli'] = [];
        if (!ALTRO_LAVORO.test(ruolo) && ruolo.split(' ').length <= 9) {
          if (TRADUCE.test(ruolo)) ruoli.push('traduttori');
          if (CURA.test(ruolo.replace(CURA_EDITORIALE, ''))) ruoli.push('curatori');
        }
        if (ruoli.length) crediti.push({ ruoli, nomi, frase, secondario: contesto > 0 });
        break;
      }
    }
  }
  return crediti;
}
