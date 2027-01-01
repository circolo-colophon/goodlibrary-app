import {
  type CSSProperties,
  type KeyboardEvent,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { inchiostroSu } from '../../dominio/colori';
import { cartoncinoDi, type Dorso, disponi, dorsoDi } from '../../dominio/forme';
import { statoDi, type VoceLibreria } from '../../dominio/libreria';
import type { Destinazione } from '../../dominio/schemi';
import { VaiACitazione } from '../citazioni/VaiACitazione';
import { indirizzoLibro } from '../rotte';
import { Fascia } from '../stagioni/Fascia';
import { Cornice } from './Cornice';
import { type Fonte, useColori, useCopertina } from './colori';
import { useMisura, useRigheVisibili } from './righe';
import { autoriDi, edizioneDi, NOMI_FILTRI } from './testi';

/** In rem, come in libreria.css: altezza di una mensola con i suoi libri, e spazio tra i dorsi. */
const MENSOLA = 15.25;
const TRA_I_DORSI = 0.125;

interface Posto {
  voce: VoceLibreria;
  dorso: Dorso;
}
interface Reparto {
  nome: string;
  mensole: Posto[][];
}

const idDorso = (id: string) => `dorso-${id}`;

/**
 * Prima ciò che si sta leggendo, poi gli altri libri che si hanno, e quelli che si vorrebbero. In
 * fondo i libri di cui chi guarda non ha detto nulla.
 */
const REPARTI: (Destinazione | null)[] = [
  'in-lettura',
  'da-leggere',
  'letto',
  'abbandonato',
  'desiderato',
  null,
];

/** Il libro scelto, con la copertina in vista. */
export function InEvidenza({
  voce,
  fonte,
  mio,
}: {
  voce: VoceLibreria;
  fonte: Fonte;
  /** Di un amico si può solo aprire la scheda. */
  mio: boolean;
}) {
  const { libro, letto } = voce;
  const cita = mio && statoDi(voce) === 'in-lettura';
  // Le parole del primo libro ci sono già; quelle dei successivi compaiono.
  const [primo] = useState(libro.id);
  const [nuovo, setNuovo] = useState(false);
  if (!nuovo && libro.id !== primo) setNuovo(true);
  return (
    <section className="in-evidenza" aria-live="polite" aria-label="Libro scelto">
      <Fascia />
      <Cornice voce={voce} fonte={fonte} />
      <div key={libro.id} className="in-evidenza-testo" data-nuovo={nuovo || undefined}>
        <h2 className="titolo-libro">{libro.titolo}</h2>
        <p>{autoriDi(libro)}</p>
        <p className="in-evidenza-edizione">{edizioneDi(libro)}</p>
        {letto && <p className="nascosto">Letto</p>}
        <a className="bottone secondario" href={indirizzoLibro(libro.id)}>
          Apri la scheda
        </a>
        {cita && <VaiACitazione libroId={libro.id} />}
      </div>
    </section>
  );
}

const remInPixel = () => Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

/** Lo spazio per i dorsi, in rem: segue anche la dimensione del testo scelta nel browser. */
function misuraMensole(nodo: HTMLElement): number {
  const { paddingLeft, paddingRight } = getComputedStyle(nodo);
  const margini = Number.parseFloat(paddingLeft) + Number.parseFloat(paddingRight);
  return (nodo.clientWidth - margini) / remInPixel();
}

export function Mensole({
  voci,
  fonte,
  scelto,
  scegli,
}: {
  voci: VoceLibreria[];
  fonte: Fonte;
  scelto: string;
  scegli: (id: string) => void;
}) {
  const contenitore = useRef<HTMLDivElement>(null);
  const spazio = useMisura(contenitore, misuraMensole, (a, b) => a === b);
  const reparti = useMemo(() => (spazio ? dividi(voci, spazio) : []), [voci, spazio]);

  // Con Tab si entra nello scaffale una volta sola, poi ci si muove con le frecce.
  const [indicato, setIndicato] = useState<string | null>(null);
  const daFocalizzare = useRef(false);
  const raggiungibile =
    indicato && voci.some(({ libro }) => libro.id === indicato) ? indicato : scelto;
  useEffect(() => {
    if (!daFocalizzare.current) return;
    daFocalizzare.current = false;
    document.getElementById(idDorso(raggiungibile))?.focus();
  }, [raggiungibile]);

  const tocca = useCallback(
    (id: string) => {
      setIndicato(id);
      scegli(id);
    },
    [scegli],
  );

  function conFrecce(evento: KeyboardEvent) {
    if (evento.altKey || evento.ctrlKey || evento.metaKey) return;
    const meta = vicino(
      reparti.flatMap(({ mensole }) => mensole),
      raggiungibile,
      evento.key,
    );
    if (!meta) return;
    evento.preventDefault();
    if (meta === raggiungibile) return;
    daFocalizzare.current = true;
    setIndicato(meta);
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: le frecce arrivano dai pulsanti dentro.
    <div ref={contenitore} className="scaffale" onKeyDown={conFrecce}>
      {reparti.map((reparto) => (
        <RepartoMensole
          key={reparto.nome}
          reparto={reparto}
          fonte={fonte}
          scelto={scelto}
          raggiungibile={raggiungibile}
          tocca={tocca}
        />
      ))}
    </div>
  );
}

function dividi(voci: VoceLibreria[], spazio: number): Reparto[] {
  const posti = voci.map((voce) => ({ voce, dorso: dorsoDi(voce.libro) }));
  const reparti = REPARTI.map((stato) => {
    const suoi = posti.filter(({ voce }) => statoDi(voce) === stato);
    const larghezze = suoi.map(({ dorso }) => dorso.larghezza);
    return {
      nome: stato ? NOMI_FILTRI[stato] : 'Senza stato',
      mensole: disponi(larghezze, spazio, TRA_I_DORSI).map((indici) =>
        indici.flatMap((i) => suoi[i] ?? []),
      ),
    };
  }).filter(({ mensole }) => mensole.length);
  // Se nessun libro ha uno stato, dirlo non aiuta.
  const [primo] = reparti;
  if (reparti.length === 1 && primo?.nome === 'Senza stato') primo.nome = 'Tutti i libri';
  return reparti;
}

/** A destra e a sinistra si passa da una mensola all'altra; su e giù si resta sotto lo stesso punto. */
function vicino(mensole: Posto[][], da: string, tasto: string): string | null {
  const tutti = mensole.flat();
  const idDi = (posto: Posto | undefined) => posto?.voce.libro.id ?? da;
  const qui = tutti.findIndex(({ voce }) => voce.libro.id === da);
  if (tasto === 'ArrowRight') return idDi(tutti[qui + 1]);
  if (tasto === 'ArrowLeft') return idDi(tutti[qui - 1]);
  if (tasto === 'Home') return idDi(tutti[0]);
  if (tasto === 'End') return idDi(tutti.at(-1));
  if (tasto !== 'ArrowUp' && tasto !== 'ArrowDown') return null;
  const riga = mensole.findIndex((m) => m.some(({ voce }) => voce.libro.id === da));
  const altra = mensole[riga + (tasto === 'ArrowUp' ? -1 : 1)];
  const centro = (mensola: Posto[], quale: number) =>
    mensola.slice(0, quale).reduce((t, { dorso }) => t + dorso.larghezza + TRA_I_DORSI, 0) +
    (mensola[quale]?.dorso.larghezza ?? 0) / 2;
  const mia = mensole[riga];
  if (!altra || !mia) return da;
  const x = centro(
    mia,
    mia.findIndex(({ voce }) => voce.libro.id === da),
  );
  const distanze = altra.map((_, i) => Math.abs(centro(altra, i) - x));
  return idDi(altra[distanze.indexOf(Math.min(...distanze))]);
}

function RepartoMensole({
  reparto: { nome, mensole },
  fonte,
  scelto,
  raggiungibile,
  tocca,
}: {
  reparto: Reparto;
  fonte: Fonte;
  scelto: string;
  raggiungibile: string;
  tocca: (id: string) => void;
}) {
  const contenitore = useRef<HTMLDivElement>(null);
  const [prima, dopo] = useRigheVisibili(contenitore, mensole.length, MENSOLA * remInPixel());
  return (
    <section aria-label={nome}>
      <h2>{nome}</h2>
      <div
        ref={contenitore}
        className="mensole"
        style={{ height: `${mensole.length * MENSOLA}rem` }}
      >
        {mensole.map((posti, i) => {
          // Quella raggiungibile con Tab c'è sempre, anche se è fuori dallo schermo.
          const serve =
            (i >= prima && i < dopo) || posti.some(({ voce }) => voce.libro.id === raggiungibile);
          return (
            serve && (
              <div
                key={posti[0]?.voce.libro.id}
                className="mensola"
                style={{ top: `${i * MENSOLA}rem` }}
              >
                {posti.map(({ voce, dorso }) => (
                  <DorsoLibro
                    key={voce.libro.id}
                    voce={voce}
                    dorso={dorso}
                    fonte={fonte}
                    scelto={voce.libro.id === scelto}
                    raggiungibile={voce.libro.id === raggiungibile}
                    tocca={tocca}
                  />
                ))}
              </div>
            )
          );
        })}
      </div>
    </section>
  );
}

const DorsoLibro = memo(function DorsoLibro({
  voce: { libro },
  dorso,
  fonte,
  scelto,
  raggiungibile,
  tocca,
}: {
  voce: VoceLibreria;
  dorso: Dorso;
  fonte: Fonte;
  scelto: boolean;
  raggiungibile: boolean;
  tocca: (id: string) => void;
}) {
  const colori = useColori(libro, fonte);
  // Serve l'immagine solo la prima volta, per ricavarne il colore.
  useCopertina(libro, fonte, { attiva: fonte.colori.daImparare(libro), attesa: 200 });
  const stile = {
    '--larghezza': `${dorso.larghezza}rem`,
    '--altezza': `${dorso.altezza}rem`,
    '--corpo': `${dorso.corpo}rem`,
    ...(colori && {
      '--copertina': colori.fondo,
      '--inchiostro': inchiostroSu(colori.fondo),
      '--fascia': colori.fascia,
    }),
  } as CSSProperties;
  return (
    <button
      type="button"
      id={idDorso(libro.id)}
      className="dorso"
      aria-label={[libro.titolo, autoriDi(libro)].filter(Boolean).join(', ')}
      aria-pressed={scelto}
      tabIndex={raggiungibile ? 0 : -1}
      data-cartoncino={colori ? undefined : cartoncinoDi(libro.id)}
      style={stile}
      onClick={() => tocca(libro.id)}
    >
      <span className="dorso-titolo">
        {dorso.righe.map((riga, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: due righe possono essere uguali.
          <span key={i} className="dorso-riga">
            {riga}
          </span>
        ))}
      </span>
    </button>
  );
});
