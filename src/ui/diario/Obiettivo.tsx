import {
  type CSSProperties,
  type FormEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  aChePunto,
  OBIETTIVO_MASSIMO,
  obiettivoDi,
  obiettivoScritto,
} from '../../dominio/obiettivo';
import type { Utente } from '../../dominio/schemi';
import { archivio } from '../dati';

/** Da dove partono i tasti meno e più, se un obiettivo non c'è ancora. */
const PARTENZA = 12;

/**
 * Quanti libri si vorrebbero finire in un anno. Sta solo qui, nelle Statistiche: nessun avviso
 * altrove, e nessun giudizio su come sta andando. Si cambia solo quello dell'anno in corso.
 */
export function Obiettivo({
  profilo,
  anno,
  letti,
  corrente,
}: {
  profilo: Utente;
  anno: number;
  /** Lo stesso numero di «Libri letti». */
  letti: number;
  corrente: boolean;
}) {
  const [aperto, setAperto] = useState(false);
  const [detto, setDetto] = useState('');
  // Ciò che si è appena salvato si vede subito, senza aspettare che il profilo si rilegga.
  const [salvato, setSalvato] = useState<{ prima: Utente; quanti: number | null } | null>(null);
  const quanti = salvato?.prima === profilo ? salvato.quanti : obiettivoDi(profilo, anno);

  // Chiudendo, il pulsante che aveva il fuoco non c'è più: va a quello che ha preso il suo posto.
  const pulsante = useRef<HTMLButtonElement>(null);
  const eraAperto = useRef(false);
  useLayoutEffect(() => {
    if (eraAperto.current && !aperto) pulsante.current?.focus();
    eraAperto.current = aperto;
  }, [aperto]);

  if (!corrente && quanti === null) return null;

  const apri = () => {
    setDetto('');
    setAperto(true);
  };
  async function salva(nuovo: number | null) {
    await archivio.cambiaObiettivo(anno, nuovo);
    setSalvato({ prima: profilo, quanti: nuovo });
    setDetto(nuovo === null ? 'Obiettivo tolto.' : `Salvato. ${aChePunto(letti, nuovo)}.`);
    setAperto(false);
  }

  return (
    <div className="obiettivo">
      <p role="status" className="nascosto">
        {detto}
      </p>
      {aperto && corrente ? (
        <Modulo anno={anno} attuale={quanti} salva={salva} annulla={() => setAperto(false)} />
      ) : quanti === null ? (
        <button ref={pulsante} type="button" className="come-link" onClick={apri}>
          Fissa un obiettivo per il {anno}
        </button>
      ) : (
        <>
          <div className="obiettivo-riga">
            <p>
              {letti < quanti && <span className="nascosto">Obiettivo per il {anno}: </span>}
              {aChePunto(letti, quanti)}
            </p>
            {corrente && (
              <button ref={pulsante} type="button" className="come-link" onClick={apri}>
                Cambia<span className="nascosto"> l’obiettivo</span>
              </button>
            )}
          </div>
          <div className="obiettivo-barra" aria-hidden="true">
            {letti > 0 && (
              <span
                className="barra"
                style={{ '--parte': Math.min(1, letti / quanti) } as CSSProperties}
              />
            )}
          </div>
        </>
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
