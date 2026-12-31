import { perConfronto, somiglianza } from './normalizza';
import type { Libro } from './schemi';

// I generi tra cui scegliere: un elenco comune, più quelli che ognuno si inventa. Nei libri restano
// parole: un genere inventato esiste finché un libro lo usa, e non c'è un elenco da tenere in ordine.

export const GENERI = [
  'Romanzo',
  'Racconti',
  'Giallo e thriller',
  'Fantascienza',
  'Fantasy',
  'Horror',
  'Romanzo storico',
  'Poesia',
  'Teatro',
  'Lettere e diari',
  'Biografie e memorie',
  'Saggistica',
  'Filosofia',
  'Storia',
  'Scienza',
  'Viaggi',
  'Fumetti',
  'Ragazzi',
] as const;

/** Quanti se ne possono scegliere per un libro. Uno che ne ha di più, per esempio unito, li tiene. */
export const GENERI_MASSIMI = 3;
export const GENERE_LUNGO = 40;

const COMUNI = new Map(GENERI.map((nome, i) => [perConfronto(nome), { nome, posto: i }]));

export const stessoGenere = (a: string, b: string): boolean => perConfronto(a) === perConfronto(b);
export const haGenere = (generi: string[], genere: string): boolean =>
  generi.some((suo) => stessoGenere(suo, genere));

/** I generi di un libro dopo averne messi (`true`) e tolti (`false`) alcuni; gli altri restano. */
export function conGeneri(generi: string[], scelte: Iterable<[string, boolean]>): string[] {
  let nuovi = generi;
  for (const [genere, presente] of scelte) {
    if (haGenere(nuovi, genere) === presente) continue;
    nuovi = presente ? [...nuovi, genere] : nuovi.filter((suo) => !stessoGenere(suo, genere));
  }
  return nuovi;
}

type ConGeneri = Pick<Libro, 'autori' | 'generi'>;

/**
 * Tutti i generi da proporre per un libro: quelli che ha già, quelli degli altri `libri` degli
 * stessi autori, i più usati, e il resto dell'elenco comune.
 */
export function generiDaProporre(libri: ConGeneri[], { autori, generi }: ConGeneri): string[] {
  const suoi = new Set(autori.map(perConfronto).filter(Boolean));
  const voci = new Map<string, { grafie: Map<string, number>; volte: number; autore: number }>();
  const voce = (chiave: string) => {
    const gia = voci.get(chiave) ?? { grafie: new Map(), volte: 0, autore: 0 };
    voci.set(chiave, gia);
    return gia;
  };
  const conta = (nome: string, conAutore: boolean) => {
    const chiave = perConfronto(nome);
    if (!chiave) return;
    const { grafie } = voce(chiave);
    grafie.set(nome, (grafie.get(nome) ?? 0) + 1);
    voce(chiave).volte++;
    if (conAutore) voce(chiave).autore++;
  };
  for (const chiave of COMUNI.keys()) voce(chiave);
  for (const libro of libri) {
    const conAutore = libro.autori.some((autore) => suoi.has(perConfronto(autore)));
    for (const genere of libro.generi) conta(genere, conAutore);
  }
  const presenti = generi.map(perConfronto).filter(Boolean);
  for (const genere of generi) if (!voci.has(perConfronto(genere))) conta(genere, false);
  const posto = (chiave: string) => {
    const i = presenti.indexOf(chiave);
    return i < 0 ? presenti.length : i;
  };
  return [...voci]
    .map(([chiave, { grafie, volte, autore }]) => {
      // La grafia più usata; a pari merito quella con la maiuscola, che viene prima.
      const [usata] = [...grafie].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1));
      const comune = COMUNI.get(chiave);
      const nome = comune?.nome ?? usata?.[0] ?? chiave;
      return { nome, volte, autore, comune: comune?.posto ?? GENERI.length, mio: posto(chiave) };
    })
    .sort(
      (a, b) =>
        a.mio - b.mio ||
        b.autore - a.autore ||
        b.volte - a.volte ||
        a.comune - b.comune ||
        a.nome.localeCompare(b.nome, 'it'),
    )
    .map(({ nome }) => nome);
}

const DA_IGNORARE = new Set(['e', 'ed', 'di', 'libro', 'libri', 'genere']);
/** Altri modi di chiamare un genere comune, ridotti come in `radici`. */
const ANCHE: Record<string, (typeof GENERI)[number]> = {
  sagg: 'Saggistica',
  poliziesc: 'Giallo e thriller',
  autobiograf: 'Biografie e memorie',
};

/** Le parole senza la vocale finale: `gialli` e `giallo` diventano uguali. */
const radici = (testo: string): string[] =>
  perConfronto(testo)
    .split(' ')
    .filter((parola) => !DA_IGNORARE.has(parola))
    .map((parola) => parola.replace(/[aeiou]+$/, ''))
    .filter(Boolean);

/**
 * Il genere tra quelli `noti` che `scritto` sembra indicare: un'altra forma, una parte o un errore
 * di battitura. `uguale` se cambiano solo maiuscole, accenti o segni: non c'è nulla da chiedere.
 */
export function genereSimile(
  scritto: string,
  noti: readonly string[],
): { nome: string; uguale: boolean } | null {
  const identico = noti.find((nome) => stessoGenere(nome, scritto));
  if (identico) return { nome: identico, uguale: true };
  const sue = radici(scritto);
  if (!sue.length) return null;
  const parti = noti.map((nome) => ({ nome, radici: radici(nome) }));
  const comprese = parti.filter((p) => sue.every((radice) => p.radici.includes(radice)));
  const anche = ANCHE[sue.join(' ')];
  const chiave = perConfronto(scritto);
  const nome =
    comprese.find((p) => p.radici.length === sue.length)?.nome ??
    noti.find((noto) => noto === anche) ??
    comprese[0]?.nome ??
    (chiave.length < 5
      ? undefined
      : noti.find((noto) => somiglianza(chiave, perConfronto(noto)) >= 0.8));
  return nome ? { nome, uguale: false } : null;
}

/** Un genere nuovo come si salverà, o perché non va. */
export function nuovoGenere(testo: string): { nome: string } | { errore: string } {
  const nome = testo.replace(/\s+/g, ' ').trim();
  // Nella scheda i generi si scrivono in fila, separati da virgole.
  if (nome.includes(',')) return { errore: 'Un genere alla volta, senza virgole.' };
  if (!perConfronto(nome)) return { errore: 'Scrivi il nome del genere.' };
  return { nome: nome.charAt(0).toUpperCase() + nome.slice(1) };
}
