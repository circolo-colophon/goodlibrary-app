import { memo, useRef } from 'react';
import { inCorso, type VoceLibreria } from '../../dominio/libreria';
import { useLargo } from '../aspetto';
import { VaiACitazione } from '../citazioni/VaiACitazione';
import { indirizzoLibro } from '../rotte';
import { Copertina, Segnalibro } from './Copertina';
import { type Fonte, useColori } from './colori';
import { useMisura, useRigheVisibili } from './righe';
import { autoriDi, edizioneDi } from './testi';

/** I libri che si stanno leggendo: il cominciato più di recente in grande, gli altri accanto. */
export function InLettura({
  voci,
  fonte,
  finisci,
  mostraTutti,
}: {
  voci: VoceLibreria[];
  fonte: Fonte;
  /** Manca quando si guardano i libri di un altro: si possono solo aprire. */
  finisci: ((voce: VoceLibreria) => void) | undefined;
  mostraTutti: () => void;
}) {
  const largo = useLargo();
  const [primo, ...altri] = inCorso(voci);
  if (!primo) return null;
  const { libro } = primo;
  const posto = largo ? 2 : 3;
  // Se ne resta fuori uno solo, tanto vale mostrarlo.
  const visibili = altri.length <= posto + 1 ? altri : altri.slice(0, posto);
  return (
    <section className="in-lettura" aria-label="In lettura">
      <Copertina key={libro.id} libro={libro} fonte={fonte} grande />
      <div className="in-lettura-testo">
        <p>
          <strong>{finisci ? 'Stai leggendo' : 'In lettura ora'}</strong>
        </p>
        <h2>{libro.titolo}</h2>
        <p className="in-lettura-autore">
          {largo
            ? [autoriDi(libro), edizioneDi(libro)].filter(Boolean).join(', ')
            : autoriDi(libro)}
        </p>
        <div className="azioni">
          {finisci && (
            <button type="button" onClick={() => finisci(primo)}>
              L’ho finito
            </button>
          )}
          {finisci && <VaiACitazione libroId={libro.id} />}
          <a className="bottone secondario" href={indirizzoLibro(libro.id)}>
            Apri la scheda
          </a>
        </div>
      </div>
      {visibili.length > 0 && (
        <div className="anche-in-lettura">
          <h3>Anche in lettura</h3>
          <ul>
            {visibili.map((voce) => (
              <li key={voce.libro.id}>
                <a href={indirizzoLibro(voce.libro.id)}>
                  <Copertina libro={voce.libro} fonte={fonte} />
                  <span>
                    <strong>{voce.libro.titolo}</strong>
                    <span>{autoriDi(voce.libro)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          {visibili.length < altri.length && (
            <button type="button" className="secondario" onClick={mostraTutti}>
              Vedili tutti e {altri.length + 1}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

interface Misure {
  colonne: number;
  altezza: number;
}

/** Le colonne le decide il CSS e le tessere sono tutte alte uguali: qui si misura soltanto. */
function misuraGriglia(griglia: HTMLElement): Misure {
  const stile = getComputedStyle(griglia);
  const tessera = griglia.firstElementChild?.getBoundingClientRect().height ?? 0;
  return {
    colonne: stile.gridTemplateColumns.split(' ').length,
    altezza: tessera && tessera + Number.parseFloat(stile.rowGap),
  };
}
const stesseMisure = (a: Misure, b: Misure) => a.colonne === b.colonne && a.altezza === b.altezza;

export function Griglia({
  voci,
  fonte,
  appenaFinito,
}: {
  voci: VoceLibreria[];
  fonte: Fonte;
  appenaFinito: string | null;
}) {
  const elenco = useRef<HTMLUListElement>(null);
  const misure = useMisura(elenco, misuraGriglia, stesseMisure);
  const { colonne, altezza } = misure ?? { colonne: 1, altezza: 0 };
  const righe = Math.ceil(voci.length / colonne);
  const [prima, dopo] = useRigheVisibili(elenco, righe, altezza);
  // Una tessera serve sempre, per misurarla.
  const ultima = Math.max(dopo, prima + 1);
  return (
    <ul
      ref={elenco}
      className="griglia"
      style={{
        paddingTop: prima * altezza,
        paddingBottom: Math.max(0, righe - ultima) * altezza,
      }}
    >
      {voci.slice(prima * colonne, ultima * colonne).map((voce, i) => (
        <li key={voce.libro.id} aria-posinset={prima * colonne + i + 1} aria-setsize={voci.length}>
          <Tessera voce={voce} fonte={fonte} scende={appenaFinito === voce.libro.id} />
        </li>
      ))}
    </ul>
  );
}

const Tessera = memo(function Tessera({
  voce: { libro, letto },
  fonte,
  scende,
}: {
  voce: VoceLibreria;
  fonte: Fonte;
  scende: boolean;
}) {
  const colori = useColori(libro, fonte);
  return (
    <a className="tessera" href={indirizzoLibro(libro.id)}>
      <span className="tessera-copertina">
        <Copertina libro={libro} fonte={fonte} />
        {letto && <Segnalibro scuro={colori?.chiara ?? false} scende={scende} />}
      </span>
      <span className="didascalia">
        <strong>{libro.titolo}</strong>
        <span>{autoriDi(libro)}</span>
        {letto && <span className="nascosto">Letto</span>}
      </span>
    </a>
  );
});
