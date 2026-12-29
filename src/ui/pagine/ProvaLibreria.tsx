import { useEffect, useMemo, useState } from 'react';
import { creaLettura, creaLibro, modificaLettura } from '../../dominio/crea';
import { oggi } from '../../dominio/date';
import { sorte } from '../../dominio/forme';
import { componiLibreria } from '../../dominio/libreria';
import type { Lettura, Libro, Stato } from '../../dominio/schemi';
import { type Fonte, RegistroColori } from '../libreria/colori';
import { type AzioniLibreria, nuovaMemoria, VistaLibreria } from '../libreria/VistaLibreria';

/*
 * Pagina nascosta, solo da `#/prova-libreria`: duemila libri inventati per vedere se lo scorrimento
 * è fluido. Vivono in memoria: non passano dall'archivio, quindi non si possono sincronizzare.
 */

const QUANTI = 2_000;
const IO = 'prova';
const COSE = ['faro', 'sale', 'inverno', 'giardino', 'silenzio', 'treno', 'mare', 'orologio'];
const DI = ['di carta', 'e la neve', 'dei bugiardi', 'senza nome', 'che non dorme', 'di Livia'];
const NOMI = ['Anna', 'Bruno', 'Šárka', 'Łucja', 'Nives', 'Elio', 'Jordi', 'Ada'];
const COGNOMI = ['Verdi', 'Bianchi', 'Dvořák', 'Nowak', 'Cadorin', 'De Dardi', 'Černý', 'Moro'];
const EDITORI = ['Edizioni del Molo', 'Carta Bianca', 'Il Pontile', null];

function scegli<V>(voci: readonly V[], seme: string): V {
  return voci[Math.floor(sorte(seme) * voci.length)] as V;
}

function inventa(i: number): { libro: Libro; lettura: Lettura | null } {
  const giorno = new Date(Date.UTC(2020, 0, 1 + i));
  const lungo = i % 9 === 0 ? ', ovvero storia vera e verosimile di una lunga attesa' : '';
  const libro = {
    ...creaLibro(
      {
        titolo: `Il ${scegli(COSE, `a${i}`)} ${scegli(DI, `b${i}`)}${lungo}`,
        autori: [`${scegli(NOMI, `c${i}`)} ${scegli(COGNOMI, `d${i}`)}`],
        editore: scegli(EDITORI, `e${i}`),
        annoEdizione: 1950 + (i % 75),
        pagine: i % 3 ? 90 + ((i * 37) % 800) : null,
        copertina: i % 4 !== 0,
      },
      IO,
      giorno,
    ),
    id: `libro-inventato-${i}-prova0`,
  };
  const stato: Stato | null =
    i < 3
      ? 'in-lettura'
      : scegli(['letto', 'letto', 'letto', 'da-leggere', 'da-leggere', 'abbandonato'], `f${i}`);
  return {
    libro,
    lettura: creaLettura(
      { libroId: libro.id, utente: IO, stato, voto: ((i % 10) + 1) / 2 },
      giorno,
    ),
  };
}

/** Immagini vere, da decodificare come le foto: poche e ripetute, preparate prima di cominciare. */
async function disegnaCopertine(): Promise<Blob[]> {
  const immagini: Blob[] = [];
  for (let n = 0; n < 24; n++) {
    const tela = document.createElement('canvas');
    tela.width = 400;
    tela.height = 600;
    const disegno = tela.getContext('2d');
    if (!disegno) break;
    disegno.fillStyle = `hsl(${n * 47} ${n % 5 ? 55 : 8}% ${n % 3 ? 45 : 92}%)`;
    disegno.fillRect(0, 0, 400, 600);
    for (let i = 0; i < 1_500; i++) {
      disegno.fillStyle = `hsl(${n * 47 + 150} 60% ${(i * 31) % 100}% / 0.25)`;
      disegno.fillRect((i * 7919) % 400, 220 + ((i * 104_729) % 300), 9, 9);
    }
    const jpeg = await new Promise<Blob | null>((fatto) => tela.toBlob(fatto, 'image/jpeg', 0.9));
    if (jpeg) immagini.push(jpeg);
  }
  return immagini;
}

const memoria = nuovaMemoria();
const inventati = () => Array.from({ length: QUANTI }, (_, i) => inventa(i));

export function ProvaLibreria() {
  const [libri] = useState(inventati);
  const [finiti, setFiniti] = useState<Record<string, Lettura>>({});
  const [immagini, setImmagini] = useState<Blob[] | null>(null);
  useEffect(() => {
    void disegnaCopertine().then(setImmagini);
  }, []);
  const fonte = useMemo<Fonte>(
    () => ({
      copertina: async (id) => immagini?.[Math.floor(sorte(id) * immagini.length)] ?? null,
      colori: new RegistroColori({ leggi: async () => null, scrivi: async () => {} }),
    }),
    [immagini],
  );
  const voci = useMemo(
    () =>
      componiLibreria(
        libri.map(({ libro }) => libro),
        libri.flatMap(({ lettura }) => (lettura && (finiti[lettura.id] ?? lettura)) || []),
        IO,
      ),
    [libri, finiti],
  );
  const azioni = useMemo<AzioniLibreria>(
    () => ({
      async finisci({ lettura }) {
        if (!lettura) return async () => {};
        const finita = modificaLettura(lettura, { stato: 'letto', fine: oggi() });
        setFiniti((prima) => ({ ...prima, [lettura.id]: finita }));
        return async () => setFiniti((prima) => ({ ...prima, [lettura.id]: lettura }));
      },
    }),
    [],
  );
  if (!immagini) return <p>Preparo {QUANTI} libri inventati…</p>;
  return <VistaLibreria voci={voci} fonte={fonte} memoria={memoria} azioni={azioni} />;
}
