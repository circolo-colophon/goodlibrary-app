import { useCallback, useEffect } from 'react';
import type { NomeTabella } from '../../archivio/deposito';
import { componiLibreria } from '../../dominio/libreria';
import type { Libro } from '../../dominio/schemi';
import { archivio, colori, servizio, useDati, useSync } from '../dati';
import { Copertina } from '../libreria/Copertina';
import type { Fonte } from '../libreria/colori';
import { autoriDi, NOMI_STATI } from '../libreria/testi';
import { Testata } from '../Testata';
import '../libreria/libreria.css';

const TABELLE: NomeTabella[] = ['libri', 'letture'];
const fonte: Fonte = { copertina: (id) => servizio.copertina(id), colori };

const CAMPI: [string, (libro: Libro) => string | number | null][] = [
  ['Sottotitolo', (l) => l.sottotitolo],
  ['Editore', (l) => l.editore],
  ['Collana', (l) => [l.collana, l.numeroCollana].filter(Boolean).join(', ')],
  ['Anno dell’edizione', (l) => l.annoEdizione],
  ['Prima edizione', (l) => l.annoPrimaEdizione],
  ['Edizione', (l) => l.edizione],
  ['Ristampa', (l) => l.ristampa],
  ['Anno di stampa', (l) => l.annoStampa],
  ['Titolo originale', (l) => l.titoloOriginale],
  ['Traduzione', (l) => l.traduttori.join(', ')],
  ['A cura di', (l) => l.curatori.join(', ')],
  ['Pagine', (l) => l.pagine],
  ['Generi', (l) => l.generi.join(', ')],
  ['ISBN', (l) => l.isbn],
  ['Altro', (l) => l.altro],
];

/** Per ora si legge soltanto: letture, voti e modifiche arrivano con la parte C del piano 6. */
export function PaginaLibro({ id }: { id: string }) {
  const { login } = useSync();
  const carica = useCallback(async () => {
    const [libro, letture] = await Promise.all([
      archivio.leggi('libri', id),
      archivio.elenca('letture'),
      colori.carica(),
    ]);
    return { libro, letture: letture.dati };
  }, [id]);
  const dati = useDati(carica, TABELLE);
  const titolo = dati?.libro?.titolo;
  useEffect(() => {
    if (titolo) document.title = `${titolo} - GoodLibrary`;
  }, [titolo]);

  if (!dati) return null;
  const { libro, letture } = dati;
  const indietro = <a href="#/libri">Torna alla libreria</a>;
  if (!libro) {
    return (
      <div className="pagina">
        <Testata titolo="Libro non trovato" />
        <p>Questo libro non c’è, o è stato cancellato. {indietro}</p>
      </div>
    );
  }
  const [voce] = componiLibreria([libro], letture, login);
  const stato = voce?.lettura?.stato;
  const campi = CAMPI.map(([nome, di]) => ({ nome, valore: di(libro) })).filter((c) => c.valore);
  return (
    <div className="pagina">
      <Testata titolo={libro.titolo} />
      <div className="pagina-libro">
        <Copertina libro={libro} fonte={fonte} grande />
        <div>
          <p className="pagina-libro-autore">{autoriDi(libro)}</p>
          {stato && (
            <p>
              {NOMI_STATI[stato]}
              {voce?.voto && `, voto ${String(voce.voto).replace('.', ',')} su 5`}
            </p>
          )}
          <dl className="dati">
            {campi.map(({ nome, valore }) => (
              <div key={nome}>
                <dt>{nome}</dt>
                <dd>{valore}</dd>
              </div>
            ))}
          </dl>
          <p>{indietro}</p>
        </div>
      </div>
    </div>
  );
}
