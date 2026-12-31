import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  aCaso,
  COLORI,
  conEmblema,
  descrivi,
  type Emblema,
  emblemaDi,
  SFONDI,
  SIMBOLI,
  type Simbolo,
  simboliLetti,
  TUTTI_GLI_SFONDI,
  TUTTI_I_COLORI,
  TUTTI_I_SIMBOLI,
} from '../../dominio/emblemi';
import type { Utente } from '../../dominio/schemi';
import { archivio, servizio } from '../dati';
import { Finestra } from '../Finestra';
import { indirizzoAmico } from '../rotte';
import { useVisibili } from '../visibili';
import { Medaglione } from './Medaglione';

const PASSI = ['Emblema', 'Colore', 'Sfondo'] as const;
type Passo = (typeof PASSI)[number];

/** Il mio medaglione, accanto al nome, e la finestra per cambiarlo. */
export function IlTuoEmblema({ io }: { io: Utente }) {
  const [aperto, setAperto] = useState(false);
  const { simbolo } = emblemaDi(io);
  return (
    <div className="il-tuo-emblema">
      <Medaglione persona={io} misura={96} />
      <div>
        <strong>{io.nome}</strong>
        <p className="nota">{simbolo ? SIMBOLI[simbolo].racconto : 'Le tue iniziali.'}</p>
        <div className="azioni">
          <button type="button" className="secondario" onClick={() => setAperto(true)}>
            Cambia l’emblema
          </button>
          <a className="bottone secondario" href={indirizzoAmico(io.login)}>
            La tua pagina
          </a>
        </div>
      </div>
      {aperto && <SceltaEmblema io={io} chiudi={() => setAperto(false)} />}
    </div>
  );
}

function SceltaEmblema({ io, chiudi }: { io: Utente; chiudi: () => void }) {
  // Ciò che si vede cambia al tocco, senza aspettare l'archivio.
  const [mio, setMio] = useState(io);
  const [passo, setPasso] = useState<Passo>('Emblema');
  const [proposta, setProposta] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const emblema = emblemaDi(mio);
  const { salva } = useSalva(setErrore);

  const scegli = (parte: Partial<Emblema>) => {
    setMio((prima) => conEmblema(prima, parte));
    setProposta('');
    salva(parte);
  };
  const proponi = () => {
    const nuovo = aCaso(emblema);
    scegli(nuovo);
    setProposta(`${descrivi(nuovo)}.`);
  };
  const con = (parte: Partial<Emblema>) => conEmblema(mio, parte);

  return (
    <Finestra titolo="Il tuo emblema" chiudi={chiudi}>
      <div className="scelta-emblema">
        <div className="emblema-cima">
          <div className="emblema-anteprima">
            <Medaglione persona={mio} misura={112} />
            <div>
              <strong>{emblema.simbolo ? SIMBOLI[emblema.simbolo].nome : 'Le tue iniziali'}</strong>
              {emblema.simbolo && <p className="nota">{SIMBOLI[emblema.simbolo].racconto}</p>}
            </div>
          </div>
          <div className="emblema-passi">
            {PASSI.map((uno, i) => (
              <button
                key={uno}
                type="button"
                aria-current={uno === passo ? 'step' : undefined}
                onClick={() => setPasso(uno)}
              >
                <span className="nascosto">Passo {i + 1} di 3: </span>
                {uno}
              </button>
            ))}
          </div>
        </div>
        <p role="status" className="nascosto">
          {proposta}
        </p>
        {errore && (
          <p role="alert" className="errore">
            {errore}
          </p>
        )}
        {passo === 'Emblema' && <Simboli mio={mio} scegli={(simbolo) => scegli({ simbolo })} />}
        {passo === 'Colore' && (
          <Gruppo titolo="Colore">
            {TUTTI_I_COLORI.map((colore) => (
              <Opzione
                key={colore}
                gruppo="colore"
                scelta={colore === emblema.colore}
                scegli={() => scegli({ colore })}
                persona={con({ colore })}
                nome={COLORI[colore]}
              />
            ))}
          </Gruppo>
        )}
        {passo === 'Sfondo' && (
          <Gruppo titolo="Sfondo">
            {TUTTI_GLI_SFONDI.map((sfondo) => (
              <Opzione
                key={sfondo}
                gruppo="sfondo"
                scelta={sfondo === emblema.sfondo}
                scegli={() => scegli({ sfondo })}
                persona={con({ sfondo })}
                nome={SFONDI[sfondo]}
              />
            ))}
          </Gruppo>
        )}
        <p className="nota">
          Il tuo emblema lo vedono tutti gli iscritti, come il tuo nome: anche chi non è tuo amico.
          Nei posti piccoli lo sfondo non si vede.
        </p>
        <div className="azioni emblema-fondo">
          <button type="button" onClick={chiudi}>
            Fatto
          </button>
          <button type="button" className="secondario" onClick={proponi}>
            A caso
          </button>
        </div>
      </div>
    </Finestra>
  );
}

/** Ogni tocco si salva subito qui; agli altri si manda tutto insieme, quando la finestra si chiude. */
function useSalva(setErrore: (testo: string | null) => void) {
  const coda = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    const finito = servizio.staScegliendo();
    return () => void coda.current.finally(finito);
  }, []);
  const salva = useCallback(
    (parte: Partial<Emblema>) => {
      coda.current = coda.current
        .then(() => archivio.cambiaEmblema(parte))
        .then(
          () => setErrore(null),
          (problema: unknown) =>
            setErrore(`Non salvato. ${problema instanceof Error ? problema.message : 'Riprova.'}`),
        );
    },
    [setErrore],
  );
  return { salva };
}

function Simboli({ mio, scegli }: { mio: Utente; scegli: (simbolo: Simbolo | null) => void }) {
  const dati = useVisibili();
  const letti = useMemo(
    () => (dati ? simboliLetti(dati.libri, dati.letture, dati.io) : new Set<Simbolo>()),
    [dati],
  );
  const { simbolo: scelto } = emblemaDi(mio);
  const elenco = (gruppo: 'libri' | 'animali') => {
    const suoi = TUTTI_I_SIMBOLI.filter((simbolo) => SIMBOLI[simbolo].gruppo === gruppo);
    return [...suoi.filter((s) => letti.has(s)), ...suoi.filter((s) => !letti.has(s))].map(
      (simbolo) => (
        <Opzione
          key={simbolo}
          gruppo="emblema"
          scelta={simbolo === scelto}
          scegli={() => scegli(simbolo)}
          // Senza motivo: qui si confrontano i simboli.
          persona={conEmblema(mio, { simbolo, sfondo: 'unita' })}
          nome={SIMBOLI[simbolo].nome}
          opera={SIMBOLI[simbolo].opera}
          letto={letti.has(simbolo)}
        />
      ),
    );
  };
  // Comparirebbero in un altro ordine un attimo dopo.
  if (!dati) return null;
  return (
    <>
      <Gruppo titolo="Dal tuo nome">
        <Opzione
          gruppo="emblema"
          scelta={scelto === null}
          scegli={() => scegli(null)}
          persona={conEmblema(mio, { simbolo: null, sfondo: 'unita' })}
          nome="Le iniziali"
        />
      </Gruppo>
      <Gruppo titolo="Dai libri">{elenco('libri')}</Gruppo>
      <Gruppo titolo="Animali">{elenco('animali')}</Gruppo>
    </>
  );
}

function Gruppo({ titolo, children }: { titolo: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend>{titolo}</legend>
      <div className="emblema-opzioni">{children}</div>
    </fieldset>
  );
}

function Opzione({
  gruppo,
  scelta,
  scegli,
  persona,
  nome,
  opera,
  letto = false,
}: {
  gruppo: string;
  scelta: boolean;
  scegli: () => void;
  persona: Utente;
  nome: string;
  opera?: string;
  letto?: boolean;
}) {
  return (
    <label className="emblema-opzione">
      <input type="radio" name={gruppo} checked={scelta} onChange={scegli} />
      <Medaglione persona={persona} misura={64} />
      <span>{nome}</span>
      {opera && <small>{opera}</small>}
      {letto && <small className="emblema-letto">L’hai letto</small>}
    </label>
  );
}
