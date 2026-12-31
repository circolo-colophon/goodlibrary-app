import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { paginaScritta, perPagina } from '../../dominio/citazioni';
import type { Citazione } from '../../dominio/schemi';
import { archivio, citazione as sessione } from '../dati';
import { CampiCitazione } from './Campi';
import { problemaDi } from './sessione';
import { VaiACitazione } from './VaiACitazione';
import './citazioni.css';

/** Il testo com'è scritto: gli a capo sono quelli scelti da chi l'ha salvata. */
export function Testo({ citazione }: { citazione: Citazione }) {
  return (
    <blockquote className="citazione-testo">
      <p>{citazione.testo}</p>
      {citazione.pagina !== null && <footer>Pagina {citazione.pagina}</footer>}
    </blockquote>
  );
}

/**
 * Le citazioni da mostrare, comprese quelle eliminate da quando la pagina è aperta: ognuna lascia il suo
 * posto ad «Annulla». Una rimessa resta finché non torna dall'archivio: sparendo per un attimo
 * porterebbe via il fuoco.
 */
export function useTolte(presenti: Citazione[]) {
  const [voci, setVoci] = useState<{ citazione: Citazione; rimessa: boolean }[]>([]);
  const { mancano, tutte } = useMemo(() => {
    const mancano = voci.filter(({ citazione }) => presenti.every(({ id }) => id !== citazione.id));
    return { mancano, tutte: [...presenti, ...mancano.map(({ citazione }) => citazione)] };
  }, [presenti, voci]);
  const tornate = voci.some((voce) => voce.rimessa && !mancano.includes(voce));
  useEffect(() => {
    if (tornate) setVoci((prima) => prima.filter(({ rimessa }) => !rimessa));
  }, [tornate]);
  return {
    tutte,
    eTolta: (id: string) => voci.some((voce) => voce.citazione.id === id && !voce.rimessa),
    togli: (citazione: Citazione) =>
      setVoci((prima) => [
        ...prima.filter((voce) => voce.citazione.id !== citazione.id),
        { citazione, rimessa: false },
      ]),
    rimetti: (id: string) =>
      setVoci((prima) =>
        prima.map((voce) => (voce.citazione.id === id ? { ...voce, rimessa: true } : voce)),
      ),
  };
}
type Tolte = ReturnType<typeof useTolte>;

/** Una mia citazione, da correggere, copiare o eliminare. Va dentro un elenco. */
export function MiaCitazione({
  citazione,
  tolte: { eTolta, togli, rimetti },
  children,
}: {
  citazione: Citazione;
  tolte: Tolte;
  /** Da quale libro viene, se non lo si sa già. */
  children?: ReactNode;
}) {
  const [corregge, setCorregge] = useState(false);
  const [detto, setDetto] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const correggi = useRef<HTMLButtonElement>(null);
  const annulla = useRef<HTMLButtonElement>(null);
  const daRimettere = useRef(false);
  const { id } = citazione;
  const tolta = eTolta(id);

  // I pulsanti toccati spariscono: chi usa la tastiera riparte da quello che ne prende il posto.
  // biome-ignore lint/correctness/useExhaustiveDependencies: conta quando si cambia, non il resto.
  useEffect(() => {
    if (!daRimettere.current) return;
    daRimettere.current = false;
    (tolta ? annulla : correggi).current?.focus({ preventScroll: true });
  }, [tolta, corregge]);

  const prova = async (lavoro: () => Promise<void>) => {
    setErrore(null);
    setDetto('');
    daRimettere.current = true;
    try {
      await lavoro();
    } catch (problema) {
      daRimettere.current = false;
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
  };
  const avviso = errore && (
    <p role="alert" className="errore">
      {errore}
    </p>
  );

  if (tolta) {
    return (
      <li className="citazione">
        <p role="status" className="appena-finito">
          Citazione eliminata.{' '}
          <button
            ref={annulla}
            type="button"
            className="secondario"
            onClick={() =>
              void prova(async () => {
                await archivio.salva('citazioni', citazione);
                rimetti(id);
              })
            }
          >
            Annulla
          </button>
        </p>
        {avviso}
      </li>
    );
  }
  return (
    <li className="citazione" id={`citazione-${id}`}>
      {children}
      {corregge ? (
        <Correggi
          citazione={citazione}
          chiudi={() => {
            daRimettere.current = true;
            setCorregge(false);
          }}
        />
      ) : (
        <>
          <Testo citazione={citazione} />
          <div className="azioni">
            <button
              ref={correggi}
              type="button"
              className="secondario"
              onClick={() => {
                setDetto('');
                setCorregge(true);
              }}
            >
              Correggi
            </button>
            <button
              type="button"
              className="secondario"
              onClick={async () => {
                setErrore(null);
                try {
                  await navigator.clipboard.writeText(citazione.testo);
                  setDetto('Copiata.');
                } catch {
                  setErrore('Non riesco a copiarla: tieni premuto sul testo per selezionarlo.');
                }
              }}
            >
              Copia
            </button>
            <button
              type="button"
              className="secondario"
              onClick={() =>
                void prova(async () => {
                  // Com'è nell'archivio: intanto può averla corretta un altro mio dispositivo.
                  togli(await archivio.cancellaCitazione(id));
                })
              }
            >
              Elimina
            </button>
            <span role="status">{detto}</span>
          </div>
          {avviso}
        </>
      )}
    </li>
  );
}

function Correggi({ citazione, chiudi }: { citazione: Citazione; chiudi: () => void }) {
  const [testo, setTesto] = useState(citazione.testo);
  const [pagina, setPagina] = useState(citazione.pagina === null ? '' : String(citazione.pagina));
  const [errore, setErrore] = useState<string | null>(null);
  const salva = async (evento: FormEvent) => {
    evento.preventDefault();
    const problema = problemaDi(testo, pagina);
    setErrore(problema);
    if (problema) return;
    try {
      await archivio.correggiCitazione(citazione.id, {
        testo,
        pagina: paginaScritta(pagina) ?? null,
      });
      chiudi();
    } catch (guasto) {
      setErrore(`Non salvata. ${guasto instanceof Error ? guasto.message : 'Riprova.'}`);
    }
  };
  return (
    <form className="modulo" onSubmit={(evento) => void salva(evento)}>
      <CampiCitazione
        testo={testo}
        pagina={pagina}
        scrivi={setTesto}
        scriviPagina={setPagina}
        subito
      />
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <div className="azioni">
        <button type="submit">Salva</button>
        <button type="button" className="secondario" onClick={chiudi}>
          Lascia com’era
        </button>
      </div>
    </form>
  );
}

/** Nella scheda di un mio libro. Senza citazioni resta solo il pulsante per aggiungerne una. */
export function MieCitazioni({
  libroId,
  citazioni,
  aggiungi,
}: {
  libroId: string;
  citazioni: Citazione[];
  /** Falso per un libro della lista dei desideri, e per chi non ha ancora un nome. */
  aggiungi: boolean;
}) {
  const tolte = useTolte(citazioni);
  const [salvata] = useState(() => sessione.leggiStato().salvata);
  const sezione = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!salvata) return;
    sessione.vista();
    // Si è appena salvata: la si mostra, dovunque sia finita nell'ordine delle pagine.
    const attesa = requestAnimationFrame(() => {
      const nodo = document.getElementById(`citazione-${salvata}`) ?? sezione.current;
      nodo?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(attesa);
  }, [salvata]);
  const tutte = perPagina(tolte.tutte);
  const collegamento = aggiungi && (
    <div className="azioni">
      <VaiACitazione libroId={libroId} />
    </div>
  );
  if (!tutte.length) return collegamento;
  return (
    <section ref={sezione} aria-labelledby="mie-citazioni">
      <h2 id="mie-citazioni">Le tue citazioni</h2>
      <p role="status" className={salvata ? 'nota' : 'nascosto'}>
        {salvata && 'Citazione salvata.'}
      </p>
      <ul className="citazioni">
        {tutte.map((citazione) => (
          <MiaCitazione key={citazione.id} citazione={citazione} tolte={tolte} />
        ))}
      </ul>
      {collegamento}
    </section>
  );
}

/** Nella scheda del libro di un amico: si leggono soltanto. */
export function CitazioniDi({ nome, citazioni }: { nome: string; citazioni: Citazione[] }) {
  if (!citazioni.length) return null;
  return (
    <section aria-labelledby="sue-citazioni">
      <h2 id="sue-citazioni">Le citazioni di {nome}</h2>
      <ul className="citazioni">
        {perPagina(citazioni).map((citazione) => (
          <li key={citazione.id} className="citazione">
            <Testo citazione={citazione} />
          </li>
        ))}
      </ul>
    </section>
  );
}
