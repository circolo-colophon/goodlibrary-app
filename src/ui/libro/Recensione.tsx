import { useCallback, useEffect, useRef, useState } from 'react';
import { modificaLettura } from '../../dominio/crea';
import { type Lettura, RECENSIONE_MASSIMA } from '../../dominio/schemi';
import { archivio, servizio, visibili } from '../dati';

/** Si salva sul dispositivo poco dopo l'ultima lettera, e comunque ogni tanto a chi non si ferma. */
const DOPO_L_ULTIMA_LETTERA = 800;
const AL_MASSIMO = 5_000;

type Testo = Pick<Lettura, 'recensione' | 'spoiler'>;

/** Testo semplice: React lo scrive come testo, quindi eventuali tag HTML si leggono e basta. */
function TestoRecensione({ children, scoperta = false }: { children: string; scoperta?: boolean }) {
  const testo = useRef<HTMLParagraphElement>(null);
  // Il pulsante che la copriva è sparito: chi usa la tastiera riparte da qui.
  useEffect(() => {
    if (scoperta) testo.current?.focus({ preventScroll: true });
  }, [scoperta]);
  return (
    <p ref={testo} className="recensione" tabIndex={scoperta ? -1 : undefined}>
      {children.trim()}
    </p>
  );
}

/** La recensione di un altro: se contiene spoiler si vede solo dopo averlo chiesto. */
export function RecensioneDi({ nome, lettura }: { nome: string; lettura: Testo }) {
  const [mostra, setMostra] = useState(false);
  if (!lettura.recensione.trim()) return null;
  if (lettura.spoiler && !mostra) {
    return (
      <button type="button" className="spoiler" onClick={() => setMostra(true)}>
        <strong>Contiene spoiler</strong>
        <span>Tocca per leggere la recensione di {nome}</span>
      </button>
    );
  }
  return <TestoRecensione scoperta={mostra}>{lettura.recensione}</TestoRecensione>;
}

/** La propria recensione, da leggere e da scrivere. */
export function MiaRecensione({ lettura }: { lettura: Lettura }) {
  const [scrive, setScrive] = useState(false);
  const pulsante = useRef<HTMLButtonElement>(null);
  const daRimettere = useRef(false);
  useEffect(() => {
    if (scrive || !daRimettere.current) return;
    daRimettere.current = false;
    pulsante.current?.focus({ preventScroll: true });
  }, [scrive]);
  if (scrive) {
    return (
      <Editor
        lettura={lettura}
        chiudi={() => {
          daRimettere.current = true;
          setScrive(false);
        }}
      />
    );
  }
  const scritta = Boolean(lettura.recensione.trim());
  return (
    <>
      {scritta && (
        <>
          <TestoRecensione>{lettura.recensione}</TestoRecensione>
          {lettura.spoiler && (
            <p className="nota">
              Contiene spoiler: gli amici la vedono coperta finché non toccano.
            </p>
          )}
        </>
      )}
      <button ref={pulsante} type="button" className="secondario" onClick={() => setScrive(true)}>
        {scritta ? 'Modifica la recensione' : 'Scrivi una recensione'}
      </button>
    </>
  );
}

const STATI = {
  fermo: 'Si salva da sola mentre scrivi.',
  'da-salvare': 'Salvo…',
  salvata: 'Salvata.',
} as const;

function Editor({ lettura, chiudi }: { lettura: Lettura; chiudi: () => void }) {
  const [testo, setTesto] = useState<Testo>({
    recensione: lettura.recensione,
    spoiler: lettura.spoiler,
  });
  const [stato, setStato] = useState<keyof typeof STATI>('fermo');
  const [errore, setErrore] = useState<string | null>(null);
  /** Ciò che è scritto ma non ancora nell'archivio. */
  const inSospeso = useRef<Testo | null>(null);
  /** L'ultima versione che si sa nell'archivio: se è diversa, l'ha cambiata un altro dispositivo. */
  const nota = useRef(lettura.recensione);
  const [cambiata, setCambiata] = useState(false);
  const attesa = useRef<ReturnType<typeof setTimeout>>(undefined);
  const daQuando = useRef(0);
  const coda = useRef<Promise<boolean>>(Promise.resolve(true));

  const { id } = lettura;
  const salva = useCallback((): Promise<boolean> => {
    clearTimeout(attesa.current);
    // Uno alla volta: il secondo salvataggio deve partire da ciò che ha scritto il primo.
    coda.current = coda.current.then(async () => {
      const nuovo = inSospeso.current;
      if (!nuovo) return true;
      inSospeso.current = null;
      try {
        const attuale = await visibili.miaLettura(id);
        if (!attuale) throw new Error('Nel frattempo questa lettura è stata tolta.');
        if (attuale.recensione !== nota.current) setCambiata(true);
        await archivio.salva('letture', modificaLettura(attuale, nuovo));
        nota.current = nuovo.recensione;
        setErrore(null);
        if (!inSospeso.current) setStato('salvata');
        return true;
      } catch (problema) {
        inSospeso.current ??= nuovo;
        setErrore(
          `Non salvata. ${problema instanceof Error ? problema.message : 'Riprova.'} Il testo è ancora qui: copialo se serve.`,
        );
        return false;
      }
    });
    return coda.current;
  }, [id]);

  const cambia = (parte: Partial<Testo>) => {
    const nuovo = { ...testo, ...parte };
    setTesto(nuovo);
    setStato('da-salvare');
    if (!inSospeso.current) daQuando.current = Date.now();
    inSospeso.current = nuovo;
    clearTimeout(attesa.current);
    const resta = AL_MASSIMO - (Date.now() - daQuando.current);
    attesa.current = setTimeout(
      () => void salva(),
      Math.max(0, Math.min(DOPO_L_ULTIMA_LETTERA, resta)),
    );
  };

  // Finché si scrive non parte nessun invio a ogni pausa. Cambiando pagina o app si salva subito.
  useEffect(() => {
    const riprendi = servizio.staScrivendo();
    const nascosta = () => {
      if (document.visibilityState === 'hidden') void salva();
    };
    document.addEventListener('visibilitychange', nascosta);
    window.addEventListener('pagehide', nascosta);
    return () => {
      document.removeEventListener('visibilitychange', nascosta);
      window.removeEventListener('pagehide', nascosta);
      void salva().finally(riprendi);
    };
  }, [salva]);

  return (
    <div className="modulo">
      <label>
        La tua recensione
        <textarea
          className="scrivi-recensione"
          rows={8}
          maxLength={RECENSIONE_MASSIMA}
          value={testo.recensione}
          // biome-ignore lint/a11y/noAutofocus: il campo compare perché lo si è chiesto.
          autoFocus
          onChange={(evento) => cambia({ recensione: evento.target.value })}
        />
      </label>
      <label className="opzione">
        <input
          type="checkbox"
          checked={testo.spoiler}
          onChange={(evento) => cambia({ spoiler: evento.target.checked })}
        />
        <span>
          Contiene spoiler
          <small>Gli amici la vedono coperta finché non toccano.</small>
        </span>
      </label>
      <p role="status" className="nota">
        {!errore && STATI[stato]}
        {cambiata &&
          ' Su un altro dispositivo era diversa: ho tenuto questa, l’altra resta nella cronologia se era già stata inviata.'}
      </p>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
      <div className="azioni">
        <button type="button" onClick={async () => (await salva()) && chiudi()}>
          Fatto
        </button>
      </div>
    </div>
  );
}
