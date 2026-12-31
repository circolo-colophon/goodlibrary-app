import { useMemo, useRef, useState } from 'react';
import { cercaVoci, ordina, preparaRicerca, type VoceLibreria } from '../../dominio/libreria';
import { QUANTI_CINQUE } from '../../dominio/personale';
import type { Libro } from '../../dominio/schemi';
import { archivio, fonte } from '../dati';
import { Finestra } from '../Finestra';
import { CampoCerca } from '../libreria/CampoCerca';
import { Copertina } from '../libreria/Copertina';
import { useSalva } from './salva';

/** Quanti se ne disegnano per volta: gli altri si trovano cercandoli, o chiedendone altri. */
const PER_VOLTA = 30;

/** I libri che mi rappresentano: fino a cinque, tra quelli che ho, nell'ordine che voglio. */
export function SceltaCinque({
  voci,
  cinque,
  chiudi,
}: {
  /** I miei libri, senza quelli che desidero soltanto. */
  voci: VoceLibreria[];
  cinque: Libro[];
  chiudi: () => void;
}) {
  // Ciò che si vede cambia al tocco, senza aspettare l'archivio.
  const [scelti, setScelti] = useState(() => cinque.map(({ id }) => id));
  const [detto, setDetto] = useState('');
  const [cercato, setCercato] = useState('');
  const [quanti, setQuanti] = useState(PER_VOLTA);
  const elenco = useRef<HTMLOListElement>(null);
  const titoloElenco = useRef<HTMLHeadingElement>(null);
  const { salva, errore } = useSalva();

  const perId = useMemo(() => new Map(voci.map((voce) => [voce.libro.id, voce.libro])), [voci]);
  const ordinate = useMemo(() => ordina(voci, 'voto'), [voci]);
  const { voci: trovate, simili } = useMemo(
    () => cercaVoci(ordinate, cercato),
    [ordinate, cercato],
  );
  // Un libro può sparire mentre si guarda, da un altro dispositivo.
  const miei = scelti.flatMap((id) => perId.get(id) ?? []);
  const ids = miei.map(({ id }) => id);

  const metti = (nuovi: string[], frase: string) => {
    setScelti(nuovi);
    setDetto(frase);
    salva(() => archivio.scegliCinque(nuovi));
  };
  const sposta = (i: number, dove: -1 | 1) => {
    const [libro, j] = [miei[i], i + dove];
    if (!libro || j < 0 || j >= ids.length) return;
    const nuovi = ids.filter((id) => id !== libro.id);
    nuovi.splice(j, 0, libro.id);
    metti(nuovi, `«${libro.titolo}» ora è il numero ${j + 1} di ${nuovi.length}.`);
  };
  const togli = (libro: Libro) =>
    metti(
      ids.filter((id) => id !== libro.id),
      `Tolto «${libro.titolo}».`,
    );
  const tocca = (libro: Libro) => {
    if (ids.includes(libro.id)) togli(libro);
    else if (ids.length >= QUANTI_CINQUE) {
      setDetto('Sono già cinque. Per metterne un altro, prima togline uno.');
    } else {
      metti([...ids, libro.id], `«${libro.titolo}» è il numero ${ids.length + 1}.`);
    }
  };
  /** Il pulsante toccato sparisce: la tastiera passa al libro che ne prende il posto. */
  const togliDallElenco = (libro: Libro, i: number) => {
    const righe = elenco.current?.querySelectorAll<HTMLElement>('[data-togli]');
    (righe?.[i + 1] ?? righe?.[i - 1] ?? titoloElenco.current)?.focus();
    togli(libro);
  };

  return (
    <Finestra titolo="I libri che ti rappresentano" chiudi={chiudi}>
      <div className="scelta-cinque">
        <p>
          Scegline fino a cinque. Stanno in cima alla tua pagina, e li vedono gli amici. Ogni tocco
          si salva da solo.
        </p>
        <h3 ref={titoloElenco} tabIndex={-1}>
          {ids.length ? `Scelti: ${ids.length} di ${QUANTI_CINQUE}` : 'Non ne hai scelto nessuno'}
        </h3>
        <ol ref={elenco} className="cinque-scelti">
          {miei.map((libro, i) => (
            <li key={libro.id}>
              <Copertina libro={libro} fonte={fonte} />
              <strong className="titolo-libro">{libro.titolo}</strong>
              <div>
                <button
                  type="button"
                  className="tondo"
                  aria-label={`Sposta prima «${libro.titolo}»`}
                  aria-disabled={i === 0}
                  onClick={() => sposta(i, -1)}
                >
                  <Freccia />
                </button>
                <button
                  type="button"
                  className="tondo"
                  aria-label={`Sposta dopo «${libro.titolo}»`}
                  aria-disabled={i === miei.length - 1}
                  onClick={() => sposta(i, 1)}
                >
                  <Freccia giu />
                </button>
                <button
                  type="button"
                  className="come-link"
                  data-togli
                  aria-label={`Togli «${libro.titolo}»`}
                  onClick={() => togliDallElenco(libro, i)}
                >
                  Togli
                </button>
              </div>
            </li>
          ))}
        </ol>
        <p role="status" className="nota cinque-detto">
          {detto}
        </p>
        {errore && (
          <p role="alert" className="errore">
            {errore}
          </p>
        )}
        <h3>I tuoi libri</h3>
        <CampoCerca
          nome="Cerca tra i tuoi libri"
          esempio="Titolo, autore, genere…"
          cercato={cercato}
          cambia={(testo) => {
            setCercato(testo);
            setQuanti(PER_VOLTA);
          }}
          prepara={() => preparaRicerca(voci)}
        />
        <p role="status" className="nota">
          {cercato.trim() &&
            (!trovate.length
              ? `Nessun libro corrisponde a «${cercato.trim()}».`
              : simili && `Non c’è «${cercato.trim()}». Questi gli somigliano.`)}
        </p>
        <ul className="cinque-tra">
          {trovate.slice(0, quanti).map(({ libro }) => (
            <li key={libro.id}>
              <button
                type="button"
                className="scegli-libro"
                aria-pressed={ids.includes(libro.id)}
                onClick={() => tocca(libro)}
              >
                <Copertina libro={libro} fonte={fonte} />
                <span className="titolo-libro">{libro.titolo}</span>
              </button>
            </li>
          ))}
        </ul>
        {trovate.length > quanti && (
          <button
            type="button"
            className="secondario"
            onClick={() => setQuanti(quanti + PER_VOLTA)}
          >
            Mostra altri libri
          </button>
        )}
        <div className="azioni personale-fondo">
          <button type="button" onClick={chiudi}>
            Fatto
          </button>
        </div>
      </div>
    </Finestra>
  );
}

function Freccia({ giu = false }: { giu?: boolean }) {
  return (
    <svg className="icona" viewBox="0 0 24 24" aria-hidden="true">
      <path d={giu ? 'M6 10l6 6 6-6' : 'M6 14l6-6 6 6'} />
    </svg>
  );
}
