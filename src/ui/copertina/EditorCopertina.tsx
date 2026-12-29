import { useEffect, useRef, useState } from 'react';
import {
  type Angoli,
  FOTO_INTERA,
  nomiNellaFoto,
  ORDINE_ANGOLI,
  RIENTRATI,
  ruota,
  sposta,
} from '../../dominio/prospettiva';
import type { Angolo } from '../../dominio/riquadro';
import { libera } from '../../ocr/prepara';
import { Finestra } from '../Finestra';
import { useBlob } from '../useBlob';
import { cercaAngoli, disegnaCopertina, riduci } from './elabora';
import type { Ritocco } from './ritocco';
import { NOMI_ANGOLI, percento, useTrascina } from './trascina';
import './copertina.css';

const LATO_SORGENTE = 1000;
const LATO_RISULTATO = 480;
const INGRANDIMENTO = 2.5;

/** Quattro angoli liberi sulla foto, e accanto la copertina come verrà. */
export function EditorCopertina({
  foto,
  iniziale,
  conferma,
  girabile = false,
  usa,
  escludi,
  chiudi,
}: {
  foto: Blob;
  iniziale: Ritocco;
  conferma: string;
  /** Se nessun altro sa in che verso va la foto. */
  girabile?: boolean;
  usa: (ritocco: Ritocco) => void | Promise<void>;
  /** Dove se ne sistemano molte insieme: lascia questa com'è. */
  escludi?: () => void;
  chiudi: () => void;
}) {
  const indirizzo = useBlob(foto);
  const [angoli, setAngoli] = useState<Angoli>(iniziale.angoli ?? RIENTRATI);
  const [originali, setOriginali] = useState(iniziale.coloriOriginali);
  const [sorgente, setSorgente] = useState<HTMLCanvasElement | null>(null);
  const [nota, setNota] = useState(
    iniziale.angoli ? '' : 'Non ho trovato i bordi del libro: porta tu gli angoli sui suoi.',
  );
  const [errore, setErrore] = useState<string | null>(null);
  const [occupato, setOccupato] = useState(false);
  /** L'angolo che si sta spostando, con le misure della foto a schermo. */
  const [mosso, setMosso] = useState<{ angolo: Angolo; w: number; h: number } | null>(null);
  const cornice = useRef<HTMLDivElement>(null);
  const risultato = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let attivo = true;
    let tela: HTMLCanvasElement | null = null;
    riduci(foto, LATO_SORGENTE).then(
      (pronta) => {
        tela = pronta;
        if (attivo) setSorgente(pronta);
        else libera(pronta);
      },
      () => attivo && setErrore('Questa immagine non si può aprire.'),
    );
    return () => {
      attivo = false;
      if (tela) libera(tela);
    };
  }, [foto]);

  useEffect(() => {
    // Trascinando arrivano più spostamenti che fotogrammi: si disegna solo l'ultimo.
    const turno = requestAnimationFrame(() => {
      if (!sorgente?.width || !risultato.current) return;
      const ritocco = { angoli, coloriOriginali: originali };
      disegnaCopertina(sorgente, risultato.current, ritocco, LATO_RISULTATO);
    });
    return () => cancelAnimationFrame(turno);
  }, [sorgente, angoli, originali]);

  const gesti = useTrascina(
    cornice,
    (angolo, dx, dy) => {
      const area = cornice.current?.getBoundingClientRect();
      if (area) setMosso({ angolo, w: area.width, h: area.height });
      setAngoli((attuali) => sposta(attuali, angolo, dx, dy));
    },
    0.005,
    () => setMosso(null),
  );
  const nomi = nomiNellaFoto(angoli);
  const punti = ORDINE_ANGOLI.map((nome) => `${angoli[nome].x} ${angoli[nome].y}`);
  const contorno = (
    <svg className="contorno" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      <path fillRule="evenodd" d={`M0 0H1V1H0ZM${punti.join('L')}Z`} />
      <polygon points={punti.join(' ')} />
    </svg>
  );

  const cerca = async () => {
    const trovati = await cercaAngoli(foto).catch(() => null);
    if (trovati) setAngoli(trovati);
    setNota(trovati ? 'Bordi trovati.' : 'Non ho trovato i bordi del libro: usa gli angoli.');
  };
  const concludi = async () => {
    setOccupato(true);
    setErrore(null);
    try {
      await usa({ angoli, coloriOriginali: originali });
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    } finally {
      setOccupato(false);
    }
  };

  return (
    <Finestra titolo="Sistema la copertina" chiudi={chiudi}>
      <div className="editor">
        <div className="da-ritagliare">
          {sorgente && (
            <div
              ref={cornice}
              style={{ width: `min(100%, calc(50dvh * ${sorgente.width / sorgente.height}))` }}
            >
              <img src={indirizzo} alt="Foto intera della copertina" draggable={false} />
              {contorno}
              {ORDINE_ANGOLI.map((angolo) => (
                <button
                  key={angolo}
                  type="button"
                  className="angolo"
                  aria-label={`Angolo ${NOMI_ANGOLI[nomi[angolo]]}`}
                  style={{ left: percento(angoli[angolo].x), top: percento(angoli[angolo].y) }}
                  {...gesti(angolo)}
                />
              ))}
              {mosso && (
                <Lente punto={angoli[mosso.angolo]} w={mosso.w} h={mosso.h}>
                  <img src={indirizzo} alt="" />
                  {contorno}
                </Lente>
              )}
            </div>
          )}
        </div>
        <p>
          Porta gli angoli su quelli del libro: trascinali, oppure selezionali e usa le frecce.{' '}
          <span role="status">{nota}</span>
        </p>
        <div className="risultato">
          <canvas
            ref={risultato}
            width={0}
            height={0}
            role="img"
            aria-label="La copertina come sarà salvata"
          />
          <div>
            <p className="nota">Verrà così.</p>
            <label className="opzione">
              <input
                type="checkbox"
                checked={originali}
                onChange={(evento) => setOriginali(evento.target.checked)}
              />
              Colori originali
            </label>
          </div>
        </div>
        <div>
          {errore && (
            <p role="alert" className="errore">
              {errore}
            </p>
          )}
          <div className="azioni">
            <button type="button" disabled={occupato || !sorgente} onClick={() => void concludi()}>
              {conferma}
            </button>
            {girabile && (
              <button type="button" className="secondario" onClick={() => setAngoli(ruota)}>
                Ruota
              </button>
            )}
            <button type="button" className="secondario" onClick={() => setAngoli(intera)}>
              Foto intera
            </button>
            <button type="button" className="secondario" onClick={() => void cerca()}>
              Cerca i bordi
            </button>
            {escludi && (
              <button type="button" className="secondario" onClick={escludi}>
                Escludi
              </button>
            )}
            <button type="button" className="secondario" onClick={chiudi}>
              Annulla
            </button>
          </div>
        </div>
      </div>
    </Finestra>
  );
}

/** Tutta la foto, nello stesso verso in cui si trova ora. */
function intera(angoli: Angoli): Angoli {
  const nomi = nomiNellaFoto(angoli);
  return {
    'alto-sinistra': FOTO_INTERA[nomi['alto-sinistra']],
    'alto-destra': FOTO_INTERA[nomi['alto-destra']],
    'basso-destra': FOTO_INTERA[nomi['basso-destra']],
    'basso-sinistra': FOTO_INTERA[nomi['basso-sinistra']],
  };
}

function Lente({
  punto: { x, y },
  w,
  h,
  children,
}: {
  punto: { x: number; y: number };
  w: number;
  h: number;
  children: React.ReactNode;
}) {
  // Sopra il dito; vicino al bordo alto non c'è posto, e allora va dall'altra parte della foto.
  const sopra = `calc(${y * h}px - var(--lente) - 2.5rem)`;
  const spazio =
    y * h > 10 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  const orizzontale = spazio
    ? `clamp(0px, calc(${x * w}px - var(--lente) / 2), calc(100% - var(--lente)))`
    : x < 0.5
      ? 'calc(100% - var(--lente))'
      : '0px';
  return (
    <div
      className="lente"
      aria-hidden="true"
      style={{ left: orizzontale, top: spazio ? sopra : '0px' }}
    >
      <div
        style={{
          width: w * INGRANDIMENTO,
          height: h * INGRANDIMENTO,
          left: `calc(var(--lente) / 2 - 3px - ${x * w * INGRANDIMENTO}px)`,
          top: `calc(var(--lente) / 2 - 3px - ${y * h * INGRANDIMENTO}px)`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
