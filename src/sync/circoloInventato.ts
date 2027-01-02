import { creaUtente } from '../dominio/crea';
import { leggi, scriviJson } from '../dominio/formato';
import { percorsoDi } from '../dominio/percorsi';
import { VERSIONE_SCHEMA } from '../dominio/schemi';

// Un circolo grande e del tutto inventato, sempre uguale a sé stesso. Solo per test e misure.

const COSE = ['faro', 'treno', 'giardino', 'mulino', 'ponte', 'quaderno', 'inverno', 'pozzo'];
const QUALI = ['di carta', 'dei bugiardi', 'sommerso', 'senza nome', 'di Ada', 'che non c’era'];
const AUTORI = ['Ada Moro', 'Nives Cadorin', 'Anna Verdi', 'Łucja Nowak', 'Elio Bastianich'];
const EDITORI = ['Edizioni del Molo', 'Carta Bianca', 'Il Pozzo'];
const STATI = ['letto', 'letto', 'in-lettura', 'da-leggere'] as const;
/** Ogni quanti libri ce n'è uno che hanno anche altri, perché «Chi ce l'ha?» trovi più copie. */
const COMUNE = 5;

/** `p01`, `p02`… */
export const personaInventata = (n: number): string => `p${String(n + 1).padStart(2, '0')}`;

/**
 * I file del ramo: un profilo a testa, e per ogni libro una lettura e, se si passa un'immagine, una
 * copertina. Sono tutti amici tra loro.
 */
export function circoloInventato({
  persone = 30,
  libri = 3_300,
  copertina = null as Uint8Array | null,
  /** Da quale numero partono: due circoli con numeri diversi si possono sommare. */
  primo = 0,
} = {}): Record<string, string | Uint8Array> {
  const file: Record<string, string | Uint8Array> = {
    'schema.json': `${JSON.stringify({ versione: VERSIONE_SCHEMA }, null, 2)}\n`,
  };
  for (let n = 0; n < persone; n++) {
    const login = personaInventata(n);
    const utente = creaUtente(login, `Persona ${n + 1}`, [], { diPrima: true, verso: {} });
    file[percorsoDi('utenti', utente)] = scriviJson('utenti', utente);
  }
  for (let i = primo; i < primo + libri; i++) {
    const login = personaInventata(i % persone);
    // Lo stesso numero vuol dire la stessa opera, nelle librerie di persone diverse.
    const opera = i % COMUNE === 0 ? i % 100 : i;
    const quando = new Date(Date.UTC(2026, 0, 1) - i * 7_200_000).toISOString().replace('.000', '');
    const libro = leggi('libri', {
      schema: VERSIONE_SCHEMA,
      id: `inventato-${i}-${String(i).padStart(6, '0')}`,
      titolo: `Il ${COSE[opera % 8]} ${QUALI[opera % 6]} ${opera}`,
      autori: [AUTORI[opera % 5]],
      editore: EDITORI[opera % 3],
      annoEdizione: 1950 + (opera % 70),
      pagine: 100 + ((opera * 97) % 800),
      generi: ['Romanzo'],
      copertina: copertina !== null,
      copertinaDa: copertina && login,
      copertinaDritta: copertina && true,
      creatoDa: login,
      creatoIl: quando,
      modificatoDa: login,
      modificatoIl: quando,
    });
    const stato = STATI[i % 4] ?? 'letto';
    const lettura = leggi('letture', {
      schema: VERSIONE_SCHEMA,
      id: `01${String(i).padStart(24, '0')}`,
      libroId: libro.id,
      utente: login,
      stato,
      ...(stato === 'letto' && { fine: quando.slice(0, 10), voto: 1 + (i % 9) / 2 }),
      recensione:
        i % 4 ? '' : 'Parla di pali e di fili, ma soprattutto di chi resta quando tutto finisce.',
      creatoIl: quando,
      modificatoIl: quando,
    });
    file[percorsoDi('libri', libro)] = scriviJson('libri', libro);
    file[percorsoDi('letture', lettura)] = scriviJson('letture', lettura);
    if (copertina) file[`copertine/${libro.id}.jpg`] = copertina;
  }
  return file;
}
