import { type DragEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import type { TipoFoto } from '../../estrazione/tipi';
import { sessione } from '../dati';
import { type FotoBozza, incollato, TIPI_FOTO } from './bozza';
import { RitagliaFoto } from './RitagliaFoto';
import { Zona } from './Ritaglio';
import { inSecondi } from './registro';
import type { StatoSessione } from './sessione';
import { PAGINE } from './testi';

const immagineIn = (dati: DataTransfer | null): File | undefined =>
  [...(dati?.files ?? [])].find((file) => file.type.startsWith('image/'));

export function PassoFoto({ stato }: { stato: StatoSessione }) {
  const { bozza, inArrivo, rifiutate } = stato;
  const [voluta, setVoluta] = useState<TipoFoto | null>(null);
  const vuota = !Object.keys(bozza.foto).length && !inArrivo.length && !incollato(bozza);

  const mancanti = TIPI_FOTO.filter(
    (tipo) =>
      !bozza.foto[tipo] && !inArrivo.includes(tipo) && !(tipo === 'colophon' && incollato(bozza)),
  );
  // Si va in ordine, ma si può passare a un'altra pagina. Vale anche per una foto incollata.
  const prossima = mancanti.find((tipo) => tipo === voluta) ?? mancanti[0];
  const comandi = useRef<HTMLDivElement>(null);
  const passaA = (tipo: TipoFoto) => {
    setVoluta(tipo);
    // Il pulsante appena premuto sparisce: con la tastiera si prosegue da quello per scattare.
    comandi.current?.querySelector('button')?.focus({ preventScroll: true });
  };
  useEffect(() => {
    const incolla = (evento: ClipboardEvent) => {
      const file = immagineIn(evento.clipboardData);
      if (!file || !prossima) return;
      evento.preventDefault();
      void sessione.aggiungiFoto(prossima, file);
    };
    // Un file lasciato fuori dai riquadri aprirebbe l'immagine al posto dell'app.
    const ferma = (evento: Event) => evento.preventDefault();
    document.addEventListener('paste', incolla);
    document.addEventListener('dragover', ferma);
    document.addEventListener('drop', ferma);
    return () => {
      document.removeEventListener('paste', incolla);
      document.removeEventListener('dragover', ferma);
      document.removeEventListener('drop', ferma);
    };
  }, [prossima]);

  return (
    <>
      <p>
        Fotografa le pagine che vuoi: nessuna è obbligatoria. Le foto si leggono su questo
        dispositivo, mentre prepari la successiva.
      </p>
      <div className="riquadri">
        {TIPI_FOTO.map((tipo) => (
          <RiquadroFoto
            key={tipo}
            tipo={tipo}
            foto={bozza.foto[tipo]}
            inArrivo={inArrivo.includes(tipo)}
            rifiutata={rifiutate[tipo]}
            prossima={tipo === prossima}
            passaQui={mancanti.includes(tipo) ? () => passaA(tipo) : undefined}
          />
        ))}
      </div>
      {bozza.avvio !== null && (
        <p className="nota">Motore di lettura pronto in {inSecondi(bozza.avvio)} s.</p>
      )}
      <details className="scheda" open={incollato(bozza)}>
        <summary>Incolla il testo del colophon</summary>
        <label className="incolla">
          Copia il testo della pagina con il telefono o il computer e incollalo qui. Vale al posto
          della foto del colophon.
          <textarea
            rows={6}
            value={bozza.testo}
            onChange={(evento) => sessione.imposta({ testo: evento.target.value })}
          />
        </label>
      </details>
      <Comandi
        nodo={comandi}
        prossima={prossima}
        // Il «Finito di stampare» spesso non c'è: di solito, arrivati lì, si va avanti.
        basta={!prossima || (prossima === 'finito' && voluta !== 'finito')}
        vuota={vuota}
        daRivedere={TIPI_FOTO.filter(
          (tipo) =>
            rifiutate[tipo] ||
            bozza.foto[tipo]?.avvisi.length ||
            bozza.foto[tipo]?.stato === 'errore',
        )}
      />
    </>
  );
}

/** Sempre a portata di dito: la foto da fare adesso, oppure avanti. */
function Comandi({
  nodo,
  prossima,
  basta,
  vuota,
  daRivedere,
}: {
  nodo: RefObject<HTMLDivElement | null>;
  prossima: TipoFoto | undefined;
  basta: boolean;
  vuota: boolean;
  /** Il motivo è scritto nel riquadro, che può essere fuori dallo schermo. */
  daRivedere: TipoFoto[];
}) {
  const telefono = conFotocamera();
  const prendi = (file: File) => prossima && void sessione.aggiungiFoto(prossima, file);
  return (
    <div ref={nodo} className="comandi">
      <p role="status" className="avviso-foto">
        {daRivedere.length > 0 &&
          `Foto da rivedere: ${daRivedere.map((tipo) => PAGINE[tipo].nome).join(', ')}`}
      </p>
      {prossima && (
        <div className="da-cercare">
          <Disegno tipo={prossima} />
          <p>
            <strong>{PAGINE[prossima].nome}</strong> <small>{PAGINE[prossima].dove}</small>
          </p>
        </div>
      )}
      <div className="azioni">
        {prossima && (
          <>
            <PrendiFoto
              nome={PAGINE[prossima].nome}
              fotocamera={telefono}
              prendi={prendi}
              secondario={basta}
            >
              {telefono ? 'Scatta la prossima' : 'Scegli la prossima'}
            </PrendiFoto>
            {telefono && (
              <PrendiFoto
                nome={PAGINE[prossima].nome}
                fotocamera={false}
                prendi={prendi}
                secondario
              >
                Galleria
              </PrendiFoto>
            )}
          </>
        )}
        <button
          type="button"
          className={basta ? undefined : 'secondario'}
          onClick={() => sessione.imposta({ passo: 'scheda' })}
        >
          {vuota ? 'Scrivi i dati a mano' : 'Continua'}
        </button>
      </div>
    </div>
  );
}

/** Il telefono ha una fotocamera da aprire subito; sul computer si sceglie un file. */
const conFotocamera = () => matchMedia('(pointer: coarse)').matches;

function RiquadroFoto({
  tipo,
  foto,
  inArrivo,
  rifiutata,
  prossima,
  passaQui,
}: {
  tipo: TipoFoto;
  foto: FotoBozza | undefined;
  inArrivo: boolean;
  rifiutata: string | undefined;
  prossima: boolean;
  /** Manca se la pagina c'è già. */
  passaQui: (() => void) | undefined;
}) {
  const [ritaglia, setRitaglia] = useState(false);
  const [sopra, setSopra] = useState(false);
  const { nome } = PAGINE[tipo];
  const prendi = (file: File) => void sessione.aggiungiFoto(tipo, file);
  const { ritaglio } = sessione.leggiStato().bozza;

  return (
    <section
      className="riquadro"
      aria-label={nome}
      data-sopra={sopra || undefined}
      onDragOver={(evento: DragEvent) => {
        evento.preventDefault();
        setSopra(true);
      }}
      onDragLeave={() => setSopra(false)}
      onDrop={(evento: DragEvent) => {
        evento.preventDefault();
        setSopra(false);
        const file = immagineIn(evento.dataTransfer);
        if (file) prendi(file);
      }}
    >
      <h2>{nome}</h2>
      {foto && (
        <div className="anteprima">
          <Zona
            tipo={tipo}
            misure={foto}
            altezza={5}
            alt={`La tua foto: ${nome}`}
            {...(tipo === 'copertina' && ritaglio && { zona: ritaglio })}
          />
        </div>
      )}
      <div className="stato-foto">
        <p role="status">{inArrivo ? 'Preparo la foto…' : foto && <StatoLettura foto={foto} />}</p>
        {prossima && <p className="nota">È la prossima.</p>}
        {!foto && !inArrivo && !passaQui && <p className="nota">Vale il testo incollato.</p>}
        {foto?.avvisi.map((avviso) => (
          <p key={avviso} className="avviso-foto">
            {avviso === 'scura'
              ? 'La foto sembra troppo scura: forse conviene rifarla con più luce.'
              : 'La foto sembra sfocata: forse conviene rifarla.'}
          </p>
        ))}
        {rifiutata && (
          <p role="alert" className="errore">
            {rifiutata}
          </p>
        )}
      </div>
      {passaQui && !prossima && (
        <div className="azioni">
          <Azione nome={nome} esegui={passaQui}>
            Passa a questa
          </Azione>
        </div>
      )}
      {foto && (
        <div className="azioni">
          <PrendiFoto nome={nome} fotocamera={conFotocamera()} prendi={prendi} secondario>
            Rifai
          </PrendiFoto>
          <Azione nome={nome} esegui={() => void sessione.gira(tipo)}>
            Ruota
          </Azione>
          <Azione nome={nome} esegui={() => setRitaglia(true)}>
            Ritaglia
          </Azione>
          <Azione nome={nome} esegui={() => sessione.togli(tipo)}>
            Togli
          </Azione>
          <AzioniLettura tipo={tipo} foto={foto} />
        </div>
      )}
      {ritaglia && foto && (
        <RitagliaFoto
          // Se intanto la lettura ha raddrizzato la foto, il riquadro riparte da quella nuova.
          key={foto.id}
          tipo={tipo}
          foto={foto}
          iniziale={tipo === 'copertina' ? ritaglio : null}
          chiudi={() => setRitaglia(false)}
          usa={(riquadro) => {
            setRitaglia(false);
            void sessione.ritaglia(tipo, riquadro);
          }}
        />
      )}
    </section>
  );
}

function Azione({
  nome,
  esegui,
  children,
}: {
  nome: string;
  esegui: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      className="secondario"
      aria-label={`${children}: ${nome}`}
      onClick={esegui}
    >
      {children}
    </button>
  );
}

export function AzioniLettura({ tipo, foto }: { tipo: TipoFoto; foto: FotoBozza }) {
  const { nome } = PAGINE[tipo];
  if (foto.stato === 'letta') return null;
  if (foto.stato === 'annullata' || foto.stato === 'errore') {
    return (
      <Azione nome={nome} esegui={() => sessione.rileggi(tipo)}>
        Leggi di nuovo
      </Azione>
    );
  }
  return (
    <Azione nome={nome} esegui={() => sessione.annulla(tipo)}>
      Annulla la lettura
    </Azione>
  );
}

function PrendiFoto({
  nome,
  fotocamera,
  prendi,
  secondario,
  children,
}: {
  nome: string;
  fotocamera: boolean;
  prendi: (file: File) => void;
  secondario: boolean;
  children: string;
}) {
  const campo = useRef<HTMLInputElement>(null);
  // La foto è della pagina chiesta al tocco, anche se intanto «la prossima» è cambiata.
  const alTocco = useRef(prendi);
  return (
    <>
      <button
        type="button"
        className={secondario ? 'secondario' : undefined}
        aria-label={`${children}: ${nome}`}
        onClick={() => {
          alTocco.current = prendi;
          sessione.inizia();
          campo.current?.click();
        }}
      >
        {children}
      </button>
      <input
        ref={campo}
        type="file"
        accept="image/*"
        hidden
        {...(fotocamera && { capture: 'environment' as const })}
        onChange={(evento) => {
          const file = evento.target.files?.[0];
          // Così si può scegliere di nuovo lo stesso file.
          evento.target.value = '';
          if (file) alTocco.current(file);
        }}
      />
    </>
  );
}

/** A che punto è la lettura di una foto, e alla fine quanti secondi ha richiesto. */
export function StatoLettura({ foto }: { foto: FotoBozza }): ReactNode {
  switch (foto.stato) {
    case 'attesa':
      return 'In attesa di essere letta';
    case 'motore':
      return (
        <>
          Preparo il motore di lettura. La prima volta scarica circa 25 MB. <Trascorsi />
        </>
      );
    case 'lettura':
      return (
        <>
          Lettura in corso <Trascorsi key="lettura" />
        </>
      );
    case 'annullata':
      return 'Lettura annullata';
    case 'errore':
      return <span className="errore">Lettura non riuscita. {foto.errore}</span>;
    case 'letta': {
      const righe = foto.righe.length === 1 ? '1 riga' : `${foto.righe.length} righe`;
      const versi = foto.tentativi > 1 ? `, ${foto.tentativi} tentativi` : '';
      return `Letta in ${inSecondi(foto.ms ?? 0)} s${versi}: ${foto.righe.length ? righe : 'nessun testo'}`;
    }
  }
}

function Trascorsi() {
  const [secondi, setSecondi] = useState(0);
  useEffect(() => {
    const orologio = setInterval(() => setSecondi((s) => s + 1), 1000);
    return () => clearInterval(orologio);
  }, []);
  // Lo screen reader non deve leggere un numero nuovo ogni secondo.
  return <span aria-hidden="true">({secondi} s)</span>;
}

/** Quale pagina cercare: pochi segni al posto giusto. */
function Disegno({ tipo }: { tipo: TipoFoto }) {
  const righe: Record<TipoFoto, string> = {
    copertina: 'M22 26h36M28 34h24M20 84h40',
    frontespizio: 'M28 24h24M20 40h40M26 48h28M32 92h16',
    colophon: 'M18 20h26M18 26h38M18 32h20M18 80h40M18 86h32M18 92h36',
    finito: 'M26 78h28M22 84h36M28 90h24',
  };
  return (
    <svg className="disegno" viewBox="0 0 80 110" aria-hidden="true">
      <rect x="8" y="6" width="64" height="98" rx={tipo === 'copertina' ? 4 : 1} />
      {tipo === 'copertina' ? (
        <path d="M14 6v98M24 44h32v30h-32z" />
      ) : (
        <path d={tipo === 'frontespizio' ? 'M8 6l-4 3v92l4 3' : 'M72 6l4 3v92l-4 3'} />
      )}
      <path className="testo" d={righe[tipo]} />
    </svg>
  );
}
