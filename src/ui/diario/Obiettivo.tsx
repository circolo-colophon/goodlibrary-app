import {
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  aChePunto,
  annoDaFissare,
  conObiettivo,
  OBIETTIVO_MASSIMO,
  obiettivoDi,
  obiettivoScritto,
  quantiLibri,
} from '../../dominio/obiettivo';
import type { Utente } from '../../dominio/schemi';
import { archivio } from '../dati';

/** Da dove partono i tasti meno e più, se un obiettivo non c'è ancora. */
const PARTENZA = 12;

/**
 * Quanti libri si vorrebbero finire in un anno. Sta solo qui, nelle Statistiche: nessun avviso
 * altrove, e nessun giudizio su come sta andando. Si cambia quello dell'anno in corso e, dal 15
 * dicembre, quello del prossimo: il pulsante per fissarlo sta nella pagina dell'anno in corso.
 */
export function Obiettivo({
  profilo,
  anno,
  oggi,
  letti,
  apriAnno,
  children,
}: {
  profilo: Utente;
  anno: number;
  oggi: string;
  /** Lo stesso numero di «Libri letti». */
  letti: number;
  /** Per guardare un altro anno. */
  apriAnno: (anno: number) => void;
  /** Il pulsante che sta accanto a «Fissa un obiettivo», se c'è. */
  children?: ReactNode;
}) {
  const corrente = Number(oggi.slice(0, 4));
  const prossimo = annoDaFissare(oggi);
  /** L'anno di cui si sta scrivendo l'obiettivo. */
  const [aperto, setAperto] = useState<number | null>(null);
  const [detto, setDetto] = useState('');
  /** L'anno, diverso da quello che si guarda, di cui si è appena fissato l'obiettivo. */
  const [fissato, setFissato] = useState<number | null>(null);
  // Ciò che si è appena salvato si vede subito, senza aspettare che il profilo si rilegga.
  const [salvato, setSalvato] = useState<{ prima: Utente; dopo: Utente } | null>(null);
  const attuale = salvato?.prima === profilo ? salvato.dopo : profilo;
  const quanti = obiettivoDi(attuale, anno);
  const cambiabile = anno === corrente || anno === prossimo;
  // A Capodanno, con l'app aperta, diventa l'anno che si guarda: la sua riga c'è già.
  const appenaFissato = fissato === null || fissato === anno ? null : obiettivoDi(attuale, fissato);
  const daFissare = anno === corrente && obiettivoDi(attuale, prossimo) === null;

  // Chiudendo, il pulsante che aveva il fuoco non c'è più: va a quello che ha preso il suo posto, o
  // al riquadro se non ce n'è nessuno.
  const riquadro = useRef<HTMLDivElement>(null);
  const cambia = useRef<HTMLButtonElement>(null);
  const fissa = useRef<HTMLButtonElement>(null);
  const vai = useRef<HTMLButtonElement>(null);
  const eraAperto = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (eraAperto.current !== null && aperto === null) {
      const suo =
        eraAperto.current === anno
          ? (cambia.current ?? fissa.current)
          : (fissa.current ?? vai.current);
      (suo ?? riquadro.current)?.focus();
    }
    eraAperto.current = aperto;
  }, [aperto, anno]);

  const apri = (quale: number) => {
    setDetto('');
    setFissato(null);
    setAperto(quale);
  };
  async function salva(quale: number, nuovo: number | null) {
    await archivio.cambiaObiettivo(quale, nuovo);
    setSalvato({ prima: profilo, dopo: conObiettivo(attuale, quale, nuovo) });
    setDetto(
      nuovo === null
        ? 'Obiettivo tolto.'
        : quale > corrente
          ? `Salvato. Obiettivo per il ${quale}: ${quantiLibri(nuovo)}.`
          : `Salvato. ${aChePunto(letti, nuovo)}.`,
    );
    setFissato(nuovo !== null && quale !== anno ? quale : null);
    setAperto(null);
  }
  const modulo = (quale: number) => (
    <Modulo
      key={quale}
      anno={quale}
      attuale={obiettivoDi(attuale, quale)}
      salva={(nuovo) => salva(quale, nuovo)}
      annulla={() => setAperto(null)}
    />
  );

  /** Di un anno non ancora cominciato si dice solo il numero, senza «0 di» e senza barra. */
  const cominciato = anno <= corrente || letti > 0;
  const fissaAperto = daFissare && aperto === prossimo;
  if (quanti === null && !daFissare && !children && !detto) return null;

  return (
    <div ref={riquadro} className="obiettivo" tabIndex={-1}>
      <p role="status" className="nascosto">
        {detto}
      </p>
      {quanti !== null && aperto === anno && cambiabile && modulo(anno)}
      {quanti !== null && !(aperto === anno && cambiabile) && (
        <>
          <div className="obiettivo-riga">
            <p>
              {cominciato ? (
                <>
                  {letti < quanti && <span className="nascosto">Obiettivo per il {anno}: </span>}
                  {aChePunto(letti, quanti)}
                </>
              ) : (
                `Obiettivo per il ${anno}: ${quantiLibri(quanti)}`
              )}
            </p>
            {cambiabile && (
              <button ref={cambia} type="button" className="come-link" onClick={() => apri(anno)}>
                Cambia<span className="nascosto"> l’obiettivo</span>
              </button>
            )}
          </div>
          {cominciato && (
            <div className="obiettivo-barra" aria-hidden="true">
              {letti > 0 && (
                <span
                  className="barra"
                  style={{ '--parte': Math.min(1, letti / quanti) } as CSSProperties}
                />
              )}
            </div>
          )}
        </>
      )}
      {fissaAperto && modulo(prossimo)}
      {fissato !== null && appenaFissato !== null && (
        <div className="obiettivo-riga">
          <p>
            Obiettivo per il {fissato}: {quantiLibri(appenaFissato)}
          </p>
          <button ref={vai} type="button" className="come-link" onClick={() => apriAnno(fissato)}>
            Apri il {fissato}
          </button>
        </div>
      )}
      {((daFissare && !fissaAperto) || children) && (
        <div className="azioni">
          {daFissare && !fissaAperto && (
            <button ref={fissa} type="button" className="secondario" onClick={() => apri(prossimo)}>
              Fissa un obiettivo per il {prossimo}
            </button>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

function Modulo({
  anno,
  attuale,
  salva,
  annulla,
}: {
  anno: number;
  attuale: number | null;
  salva: (quanti: number | null) => Promise<void>;
  annulla: () => void;
}) {
  const id = useId();
  const [testo, setTesto] = useState(String(attuale ?? PARTENZA));
  const [detto, setDetto] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const quanti = obiettivoScritto(testo);

  // Il fuoco va alla domanda e non alla casella: sul telefono si aprirebbe la tastiera.
  const modulo = useRef<HTMLFormElement>(null);
  useEffect(() => modulo.current?.focus(), []);

  const sposta = (passo: number) => {
    const nuovo = Math.min(OBIETTIVO_MASSIMO, Math.max(1, (quanti ?? attuale ?? PARTENZA) + passo));
    setTesto(String(nuovo));
    setDetto(String(nuovo));
    setErrore(null);
  };
  const prova = async (nuovo: number | null) => {
    try {
      await salva(nuovo);
    } catch (problema) {
      setErrore(`Non salvato. ${problema instanceof Error ? problema.message : 'Riprova.'}`);
    }
  };
  const invia = (evento: FormEvent) => {
    evento.preventDefault();
    if (quanti === null) setErrore(`Scrivi un numero da 1 a ${OBIETTIVO_MASSIMO}.`);
    else void prova(quanti);
  };

  return (
    <form
      ref={modulo}
      className="modulo obiettivo-modulo"
      tabIndex={-1}
      aria-labelledby={`${id}-domanda`}
      onSubmit={invia}
    >
      <label id={`${id}-domanda`} htmlFor={id}>
        Quanti libri vuoi leggere nel {anno}?
      </label>
      <div className="obiettivo-quanti">
        {/* Non `disabled`: in fondo alla corsa il fuoco andrebbe perso. */}
        <button
          type="button"
          className="tondo"
          aria-label="Un libro in meno"
          aria-disabled={quanti === 1}
          onClick={() => sposta(-1)}
        >
          <span aria-hidden="true">−</span>
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          maxLength={3}
          value={testo}
          onChange={(evento) => {
            setTesto(evento.target.value);
            setErrore(null);
          }}
          aria-invalid={errore !== null && quanti === null}
          aria-describedby={`${id}-nota`}
        />
        <button
          type="button"
          className="tondo"
          aria-label="Un libro in più"
          aria-disabled={quanti === OBIETTIVO_MASSIMO}
          onClick={() => sposta(1)}
        >
          <span aria-hidden="true">+</span>
        </button>
      </div>
      <p role="status" className="nascosto">
        {detto}
      </p>
      <p id={`${id}-nota`} className="nota">
        Da 1 a {OBIETTIVO_MASSIMO}. Nell’app lo vedi solo tu.
      </p>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <div className="azioni">
        <button type="submit">Salva</button>
        <button type="button" className="secondario" onClick={annulla}>
          Annulla
        </button>
        {attuale !== null && (
          <button type="button" className="come-link" onClick={() => void prova(null)}>
            Togli l’obiettivo
          </button>
        )}
      </div>
    </form>
  );
}
