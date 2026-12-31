import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ancoraValidi,
  conFiltri,
  daFiltrare,
  type Filtri,
  NESSUN_FILTRO,
  opzioni,
  quantiAttivi,
} from '../../dominio/filtri';
import {
  cercaVoci,
  conta,
  FILTRI,
  type Filtro,
  filtra,
  ORDINI,
  type Ordine,
  ordina,
  preparaRicerca,
  type VoceLibreria,
} from '../../dominio/libreria';
import { ApriAggiungi } from '../ApriAggiungi';
import { ASPETTI, scegliAspetto, useAspetto, useLargo } from '../aspetto';
import { useAvviso } from '../avvisi';
import { Icona } from '../Icona';
import { Testata } from '../Testata';
import { CampoCerca } from './CampoCerca';
import type { Fonte } from './colori';
import { useRientro } from './crescita';
import { PannelloFiltri } from './PannelloFiltri';
import { InEvidenza, Mensole } from './Scaffale';
import { NOMI_FILTRI, NOMI_ORDINI, quantiLibri } from './testi';
import { Griglia, InLettura } from './Vetrina';
import { inArrivo, LibriInVolo, useVoli, viaDi } from './Volo';
import './libreria.css';

/** Come si era lasciata la libreria: aprire una scheda e tornare indietro non fa perdere il segno. */
export interface Memoria {
  filtro: Filtro;
  filtri: Filtri;
  ordine: Ordine;
  cercato: string;
  /** Cerca anche nelle proprie recensioni. */
  recensioni: boolean;
  scelto: string | null;
  scorrimento: number;
}
export const nuovaMemoria = (): Memoria => ({
  filtro: 'tutti',
  filtri: NESSUN_FILTRO,
  ordine: 'aggiunta',
  cercato: '',
  recensioni: false,
  scelto: null,
  scorrimento: 0,
});

export interface AzioniLibreria {
  /** Segna il libro come finito oggi. Restituisce la funzione per annullare. */
  finisci(voce: VoceLibreria): Promise<() => Promise<void>>;
}

export function VistaLibreria({
  voci,
  fonte,
  memoria,
  azioni,
  diAltri,
}: {
  voci: VoceLibreria[];
  fonte: Fonte;
  memoria: Memoria;
  azioni?: AzioniLibreria;
  /** Per i libri di un amico: titolo della pagina e che cosa scriverci sotto. */
  diAltri?: { titolo: string; sotto: ReactNode };
}) {
  const aspetto = useAspetto();
  const largo = useLargo();
  const [filtroScelto, setFiltro] = useState(memoria.filtro);
  const [filtriScelti, setFiltri] = useState(memoria.filtri);
  const apriFiltri = useRef<HTMLButtonElement>(null);
  const [pannello, setPannello] = useState(false);
  const [ordine, setOrdine] = useState(memoria.ordine);
  const [cercato, setCercato] = useState(memoria.cercato);
  const [recensioni, setRecensioni] = useState(memoria.recensioni);
  const [scelto, setScelto] = useState(memoria.scelto);
  const [cerca, setCerca] = useState(memoria.cercato !== '');
  const [finito, setFinito] = useState<{ voce: VoceLibreria; annulla: () => Promise<void> }>();
  const [errore, setErrore] = useState<string | null>(null);
  useAvviso('libreria', finito !== undefined || errore !== null);
  useEffect(() => {
    const filtri = filtriScelti;
    Object.assign(memoria, { filtro: filtroScelto, filtri, ordine, cercato, recensioni, scelto });
  }, [memoria, filtroScelto, filtriScelti, ordine, cercato, recensioni, scelto]);
  useScorrimento(memoria);
  useRientro();

  const conti = useMemo(() => conta(voci), [voci]);
  // Il gruppo che si guardava può svuotarsi, per esempio finendo l'unico libro in lettura.
  const filtro = conti[filtroScelto] ? filtroScelto : 'tutti';
  const scelte = useMemo(() => opzioni(voci), [voci]);
  const filtri = useMemo(() => ancoraValidi(filtriScelti, scelte), [filtriScelti, scelte]);
  const attivi = quantiAttivi(filtri);
  const ordinate = useMemo(() => ordina(voci, ordine), [voci, ordine]);
  // Di un amico si cercano i libri, non le recensioni.
  const haRecensioni = useMemo(
    () => !diAltri && voci.some(({ letture }) => letture.some((l) => l.recensione.trim())),
    [voci, diAltri],
  );
  const nelleRecensioni = recensioni && haRecensioni;
  const { voci: visibili, simili } = useMemo(
    () => cercaVoci(conFiltri(filtra(ordinate, filtro), filtri), cercato, nelleRecensioni),
    [ordinate, filtro, filtri, cercato, nelleRecensioni],
  );

  const inVista = visibili.find(({ libro }) => libro.id === scelto) ?? visibili[0];
  const voli = useVoli(visibili);
  const { scambia } = voli;
  const scegli = useCallback(
    (id: string) => {
      const dopo = visibili.find(({ libro }) => libro.id === id);
      if (inVista && dopo && dopo !== inVista) scambia(inVista, dopo);
      setScelto(id);
    },
    [visibili, inVista, scambia],
  );
  const idInVista = inVista?.libro.id ?? '';
  const via = useMemo(() => viaDi(voli, idInVista), [voli, idInVista]);

  if (!voci.length) {
    return (
      <>
        <Testata titolo="Libreria" aggiungi={false}>
          <CambiaAspetto />
        </Testata>
        <p>Non c’è ancora nessun libro. Bastano tre foto: copertina, frontespizio e colophon.</p>
        <p>
          <ApriAggiungi className="bottone">Aggiungi il primo libro</ApriAggiungi>
        </p>
        <p>
          È la prima volta? <a href="#/aiuto">Leggi come funziona</a>.
        </p>
        {aspetto === 'scaffale' && <div className="mensola-vuota" aria-hidden="true" />}
      </>
    );
  }

  const prova = async (lavoro: () => Promise<void>) => {
    setErrore(null);
    try {
      await lavoro();
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
  };
  const finisci =
    azioni &&
    ((voce: VoceLibreria) =>
      void prova(async () => setFinito({ voce, annulla: await azioni.finisci(voce) })));

  const avvisi = (
    <>
      <div role="status">
        {finito && (
          <p className="appena-finito">
            «{finito.voce.libro.titolo}» è tra i libri letti.{' '}
            <button
              type="button"
              className="secondario"
              onClick={() =>
                prova(async () => {
                  await finito.annulla();
                  setFinito(undefined);
                })
              }
            >
              Annulla
            </button>
          </p>
        )}
      </div>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </>
  );
  const pulsanteCerca = !largo && (
    <button
      type="button"
      className="tondo"
      aria-label={cerca ? 'Chiudi la ricerca' : 'Cerca nella libreria'}
      aria-expanded={cerca}
      onClick={() => {
        setCerca(!cerca);
        setCercato('');
      }}
    >
      <Icona nome={cerca ? 'chiudi' : 'cerca'} />
    </button>
  );
  const campo = (largo || cerca) && (
    <CampoCerca
      nome="Cerca nella libreria"
      esempio="Titolo, autore, genere…"
      cercato={cercato}
      cambia={setCercato}
      prepara={() => preparaRicerca(voci)}
      subito={!largo}
    />
  );
  const stati = conti.tutti > 0 && (
    <Stati conti={conti} filtro={filtro} scegli={setFiltro} conNumeri={largo} />
  );
  const scegliOrdine = <ScegliOrdine ordine={ordine} scegli={setOrdine} />;
  const altriFiltri = daFiltrare(scelte) && (
    <>
      <button
        ref={apriFiltri}
        type="button"
        className="apri-filtri"
        aria-haspopup="dialog"
        data-attivi={attivi > 0 || undefined}
        onClick={() => setPannello(true)}
      >
        Filtri
        {attivi > 0 && (
          <>
            {' '}
            <span aria-hidden="true">{attivi}</span>
            <span className="nascosto">{attivi === 1 ? '(1 attivo)' : `(${attivi} attivi)`}</span>
          </>
        )}
      </button>
      {pannello && (
        <PannelloFiltri
          filtri={filtri}
          opzioni={scelte}
          trovati={visibili.length}
          cambia={setFiltri}
          chiudi={() => setPannello(false)}
        />
      )}
    </>
  );
  const cerco = cercato.trim() !== '';
  const nessuno = !visibili.length && (
    <div className="nessuno">
      <p>
        {!cerco
          ? 'Nessun libro con questi filtri.'
          : attivi || filtro !== 'tutti'
            ? `Con questi filtri nessun libro corrisponde a «${cercato.trim()}».`
            : `Nessun libro corrisponde a «${cercato.trim()}».`}
      </p>
      <button
        type="button"
        className="secondario"
        onClick={() => {
          setFiltro('tutti');
          setFiltri(NESSUN_FILTRO);
          setCercato('');
        }}
      >
        Mostra tutti i libri
      </button>
    </div>
  );
  const esito = (
    <div className="esito-ricerca">
      {/* Se non c'è nulla lo spiega già `nessuno`, più sotto. */}
      <p role="status" className={visibili.length ? '' : 'nascosto'}>
        {(cerco || attivi > 0) &&
          (simili
            ? `Non c’è «${cercato.trim()}». Con un errore di battitura: ${quantiLibri(visibili.length)}.`
            : visibili.length
              ? quantiLibri(visibili.length)
              : 'Nessun libro')}
      </p>
      {cerco && haRecensioni && (
        <label className="opzione">
          <input
            type="checkbox"
            checked={recensioni}
            onChange={(evento) => setRecensioni(evento.target.checked)}
          />
          <span>Cerca anche nelle mie recensioni</span>
        </label>
      )}
      {attivi > 0 && visibili.length > 0 && (
        <button
          type="button"
          className="come-link"
          onClick={() => {
            setFiltri(NESSUN_FILTRO);
            // Il pulsante toccato sparisce: la tastiera riparte da qui.
            apriFiltri.current?.focus();
          }}
        >
          Togli i filtri
        </button>
      )}
    </div>
  );

  if (aspetto === 'vetrina') {
    return (
      <div className="vetrina">
        <Testata titolo={diAltri?.titolo ?? 'Libreria'} aggiungi={!diAltri}>
          {largo && campo}
          {pulsanteCerca}
          <CambiaAspetto />
        </Testata>
        {diAltri?.sotto}
        {!largo && campo}
        {esito}
        {/* Chi cerca o filtra vuole vedere subito i risultati. */}
        {!cerco && !attivi && (
          <InLettura
            voci={voci}
            fonte={fonte}
            finisci={finisci}
            mostraTutti={() => setFiltro('in-lettura')}
          />
        )}
        {avvisi}
        <div className="scelte">
          {stati}
          {scegliOrdine}
          {altriFiltri}
        </div>
        {nessuno || (
          <Griglia voci={visibili} fonte={fonte} appenaFinito={finito?.voce.libro.id ?? null} />
        )}
      </div>
    );
  }

  const scaffale = (
    <div className="vista-scaffale">
      {!diAltri && <h1 className="nascosto">Libreria</h1>}
      {inVista && (
        <InEvidenza
          voce={inVista}
          fonte={fonte}
          mio={azioni !== undefined}
          vuota={inArrivo(voli, idInVista)}
          nuovo={voli.elenco.length > 0}
        />
      )}
      <div className="lato-mensole">
        {avvisi}
        <div className="scelte">
          {stati}
          {scegliOrdine}
          {altriFiltri}
          {largo && campo}
          {pulsanteCerca}
          <CambiaAspetto />
        </div>
        {!largo && campo}
        {esito}
        {nessuno}
        {inVista && (
          <Mensole voci={visibili} fonte={fonte} scelto={idInVista} via={via} scegli={scegli} />
        )}
      </div>
      <LibriInVolo voli={voli} scelto={idInVista} fonte={fonte} />
    </div>
  );
  if (!diAltri) return scaffale;
  return (
    <>
      <Testata titolo={diAltri.titolo} aggiungi={false} />
      {diAltri.sotto}
      {scaffale}
    </>
  );
}

/** Riporta la pagina dov'era, e la segue mentre scorre. */
function useScorrimento(memoria: Memoria): void {
  const prima = useRef(memoria.scorrimento);
  useEffect(() => {
    // Al prossimo disegno l'elenco è già misurato, e la pagina abbastanza lunga.
    let attesa = requestAnimationFrame(() => {
      attesa = 0;
      window.scrollTo(0, prima.current);
    });
    const segna = () => {
      attesa ||= requestAnimationFrame(() => {
        attesa = 0;
        memoria.scorrimento = window.scrollY;
      });
    };
    window.addEventListener('scroll', segna, { passive: true });
    return () => {
      cancelAnimationFrame(attesa);
      window.removeEventListener('scroll', segna);
    };
  }, [memoria]);
}

function CambiaAspetto() {
  const altro = useAspetto() === 'vetrina' ? 'scaffale' : 'vetrina';
  const testo = `Passa a ${ASPETTI[altro].nome}`;
  return (
    <button
      type="button"
      className="tondo"
      aria-label={testo}
      title={testo}
      onClick={() => scegliAspetto(altro)}
    >
      <Icona nome={altro} />
    </button>
  );
}

function Stati({
  conti,
  filtro,
  scegli,
  conNumeri,
}: {
  conti: Record<Filtro, number>;
  filtro: Filtro;
  scegli: (filtro: Filtro) => void;
  conNumeri: boolean;
}) {
  const presenti = FILTRI.filter((f) => conti[f] > 0);
  // Con «Tutti» da solo non c'è nulla da scegliere.
  if (presenti.length < 2) return null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset è per i moduli.
    <div role="group" aria-label="Filtra per stato" className="filtri">
      {presenti.map((f) => (
        <button key={f} type="button" aria-pressed={f === filtro} onClick={() => scegli(f)}>
          {NOMI_FILTRI[f]}
          {conNumeri && <span> {conti[f]}</span>}
        </button>
      ))}
    </div>
  );
}

function ScegliOrdine({ ordine, scegli }: { ordine: Ordine; scegli: (ordine: Ordine) => void }) {
  return (
    <label className="ordine">
      <span className="nascosto">Ordina per</span>
      <select
        value={ordine}
        onChange={(evento) => {
          const nuovo = ORDINI.find((o) => o === evento.target.value);
          if (nuovo) scegli(nuovo);
        }}
      >
        {ORDINI.map((o) => (
          <option key={o} value={o}>
            {NOMI_ORDINI[o]}
          </option>
        ))}
      </select>
    </label>
  );
}
