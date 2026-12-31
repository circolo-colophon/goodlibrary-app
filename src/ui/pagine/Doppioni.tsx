import { useRef, useState } from 'react';
import type { Unione } from '../../archivio/archivio';
import type { Visibile } from '../../archivio/visibili';
import { modificaLibro } from '../../dominio/crea';
import { dataInParole, oggi } from '../../dominio/date';
import type { Lettura, Libro } from '../../dominio/schemi';
import { DatiEdizione } from '../aggiungi/GiaPresente';
import { archivio, fonte, visibili } from '../dati';
import { Unisci } from '../doppioni/Unisci';
import { dimentica, useDoppioni, useUnioni } from '../doppioni/unioni';
import { Copertina } from '../libreria/Copertina';
import { indirizzoLibro } from '../rotte';
import { useVisibili } from '../visibili';
import '../libreria/libreria.css';
import '../aggiungi/aggiungi.css';
import '../doppioni/doppioni.css';

const chiave = ([a, b]: [Libro, Libro]) => `${a.id} ${b.id}`;

/** Libri miei che sembrano lo stesso: si uniscono, oppure si dice che non lo sono. */
export function Doppioni() {
  const dati = useVisibili();
  const doppioni = useDoppioni(dati);
  const unioni = useUnioni();
  const [scelta, setScelta] = useState<string | null>(null);
  const [esclusa, setEsclusa] = useState<[Libro, Libro] | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const zona = useRef<HTMLDivElement>(null);
  if (!dati || !doppioni) return null;

  const letture = (...libri: Libro[]) =>
    dati.letture.filter((l) => l.utente === dati.io && libri.some(({ id }) => id === l.libroId));
  // Il pulsante toccato sparisce: la tastiera riparte dall'inizio dell'elenco.
  const daCapo = () => {
    window.scrollTo(0, 0);
    zona.current?.focus({ preventScroll: true });
  };
  const prova = async (lavoro: () => Promise<void>) => {
    setErrore(null);
    try {
      await lavoro();
      daCapo();
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
  };
  /** Lo si scrive nel primo dei due: arriva così anche sugli altri miei dispositivi. */
  const segna = (coppia: [Libro, Libro], distinti: boolean) =>
    void prova(async () => {
      const [primo, { id }] = coppia;
      const attuale = await visibili.libro(primo.id);
      if (!attuale) throw new Error('Nel frattempo questo libro è stato cancellato.');
      const altri = attuale.distintoDa.filter((altro) => altro !== id);
      const distintoDa = distinti ? [...altri, id] : altri;
      await archivio.salva('libri', modificaLibro(attuale, { distintoDa }, dati.io));
      setEsclusa(distinti ? coppia : null);
    });
  const annulla = (unione: Unione) =>
    void prova(async () => {
      await archivio.annullaUnione(unione);
      dimentica(unione);
    });

  const aperta = doppioni.find((coppia) => chiave(coppia) === scelta);
  if (aperta) {
    return (
      <Unisci
        key={scelta}
        tieni={aperta[0]}
        togli={aperta[1]}
        letture={letture(...aperta)}
        conCitazioni={dati.citazioni.some(
          (c) => c.utente === dati.io && aperta.some(({ id }) => id === c.libroId),
        )}
        chiudi={() => {
          setScelta(null);
          setEsclusa(null);
          // Prima l'elenco deve tornare al suo posto.
          requestAnimationFrame(daCapo);
        }}
      />
    );
  }
  return (
    <div className="doppioni" ref={zona} tabIndex={-1}>
      <div role="status">
        {esclusa && (
          <p className="appena-finito">
            «{esclusa[0].titolo}»: non te lo chiedo più.{' '}
            <button type="button" className="secondario" onClick={() => segna(esclusa, false)}>
              Annulla
            </button>
          </p>
        )}
        {unioni.map((unione) => (
          <p key={`${unione.tolto.id} ${unione.dopo.modificatoIl}`} className="appena-finito">
            <span>
              «<a href={indirizzoLibro(unione.dopo.id)}>{unione.dopo.titolo}</a>» ora è un libro
              solo.
            </span>
            <button
              type="button"
              className="secondario"
              aria-label={`Annulla l’unione di «${unione.dopo.titolo}»`}
              onClick={() => annulla(unione)}
            >
              Annulla l’unione
            </button>
          </p>
        ))}
      </div>
      {unioni.length > 0 && <p className="nota">Si può annullare finché non chiudi l’app.</p>}
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      {doppioni.length ? (
        <p>
          Questi libri sembrano gli stessi. Unendoli resta una scheda sola, con le letture di tutti
          e due.
        </p>
      ) : (
        <p>
          {unioni.length || esclusa ? 'Non ci sono altri doppioni.' : 'Non ci sono doppioni.'}{' '}
          <a href="#/libri">Torna alla libreria</a>
        </p>
      )}
      {doppioni.map((coppia) => (
        <section key={chiave(coppia)} className="doppione" aria-label={coppia[0].titolo}>
          <h2 className="titolo-libro">{coppia[0].titolo}</h2>
          <ul>
            {coppia.map((libro) => (
              <li key={libro.id}>
                <Copertina libro={libro} fonte={fonte} />
                <div>
                  <DatiEdizione libro={libro} />
                  <DiQuesto libro={libro} letture={letture(libro)} />
                </div>
              </li>
            ))}
          </ul>
          <div className="azioni">
            <button type="button" onClick={() => setScelta(chiave(coppia))}>
              Unisci…
            </button>
            <button type="button" className="secondario" onClick={() => segna(coppia, true)}>
              Non sono doppioni
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}

function DiQuesto({ libro, letture }: { libro: Libro; letture: Lettura[] }) {
  const n = letture.length;
  return (
    <p className="nota">
      {libro.creatoIl && `Aggiunto il ${dataInParole(oggi(new Date(libro.creatoIl)))}. `}
      {n === 0 ? 'Nessuna lettura.' : n === 1 ? 'Una lettura.' : `${n} letture.`}{' '}
      <a href={indirizzoLibro(libro.id)}>Apri la scheda</a>
    </p>
  );
}

/** In Impostazioni, solo se c'è qualcosa da guardare o da annullare. */
export function PossibiliDoppioni({ dati }: { dati: Visibile }) {
  const doppioni = useDoppioni(dati);
  const unioni = useUnioni();
  const quanti = doppioni?.length ?? 0;
  if (!quanti && !unioni.length) return null;
  return (
    <section aria-labelledby="possibili-doppioni">
      <h3 id="possibili-doppioni">Possibili doppioni</h3>
      <p>
        {quanti === 1
          ? 'Un libro sembra esserci due volte nella tua libreria.'
          : quanti
            ? `${quanti} coppie di libri della tua libreria sembrano uguali.`
            : 'I doppioni sono a posto. L’ultima unione si può ancora annullare.'}
      </p>
      <a className="bottone secondario" href="#/doppioni">
        {quanti ? 'Guarda i doppioni' : 'Guarda le unioni'}
      </a>
    </section>
  );
}
