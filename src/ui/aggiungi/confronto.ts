import type { Letto } from '../../dominio/ritrova';
import { estrai } from '../../estrazione/estrai';
import type { Estrazione, Noti, RigaIngresso } from '../../estrazione/tipi';
import { componi, type Scelte, separa } from './scheda';

/** Sotto questa confidenza dell'OCR una riga può essere letta male, e non basta a escludere. */
const NITIDA = 0.9;

type Pagine = { [foto in 'copertina' | 'frontespizio' | 'colophon' | 'finito']?: RigaIngresso[] };

/** Ciò che si sa del libro finora, per cercarlo tra quelli che ci sono già. */
export function lettoDa(pagine: Pagine, estrazione: Estrazione, scelte: Scelte): Letto {
  const viste = componi(estrazione, scelte);
  const testo = (campo: string) => viste.find((v) => v.campo === campo)?.testo ?? '';
  const nitido = (campo: 'titolo' | 'autori') => {
    if (scelte[campo]) return true;
    const fonte = viste.find((v) => v.campo === campo)?.fonte;
    const righe = fonte && pagine[fonte.foto];
    return Boolean(righe && fonte.righe.every((i) => (righe[i]?.confidenza ?? 0) >= NITIDA));
  };
  // Un dato incerto non basta a dire che è un'altra edizione.
  const certo = (campo: string) => {
    const vista = viste.find((v) => v.campo === campo);
    return vista?.stato === 'da-controllare' ? null : vista?.testo.trim() || null;
  };
  // Un titolo scritto a mano vale più di ciò che si legge in copertina.
  const righe = scelte.titolo ? [] : [...(pagine.copertina ?? []), ...(pagine.frontespizio ?? [])];
  return {
    titolo: testo('titolo'),
    sottotitolo: testo('sottotitolo'),
    autori: separa(testo('autori')),
    righe: righe.map((riga) => riga.testo),
    sicuro: nitido('titolo') && nitido('autori'),
    edizione: {
      editore: certo('editore'),
      collana: certo('collana'),
      annoEdizione: Number(certo('annoEdizione')) || null,
      isbn: certo('isbn'),
    },
  };
}

/** Lo stesso, con la sola copertina. */
export const lettoDaCopertina = (righe: RigaIngresso[], noti: Noti = {}): Letto =>
  lettoDa({ copertina: righe }, estrai({ copertina: righe }, noti), {});
