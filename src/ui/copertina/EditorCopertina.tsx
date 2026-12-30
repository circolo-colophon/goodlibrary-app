import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { aggancia, type Mappa } from '../../dominio/bordi';
import {
  type Angoli,
  FOTO_INTERA,
  nomiNellaFoto,
  ORDINE_ANGOLI,
  type Punto,
  RIENTRATI,
  ruota,
  sposta,
} from '../../dominio/prospettiva';
import type { Angolo } from '../../dominio/riquadro';
import { libera } from '../../ocr/prepara';
import { Finestra } from '../Finestra';
import { useBlob } from '../useBlob';
import { cercaAngoli, contorniDi, disegnaCopertina, riduci } from './elabora';
import type { Ritocco } from './ritocco';
import { type Area, NOMI_ANGOLI, percento, useTrascina } from './trascina';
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
  const [mosso, setMosso] = useState<({ angolo: Angolo } & Area) | null>(null);
  /** L'ultimo angolo agganciato a un bordo, e dove lo aveva lasciato l'utente. */
  const [agganciato, setAgganciato] = useState<{ angolo: Angolo; prima: Punto } | null>(null);
  /** Dove l'utente non ha voluto l'aggancio: non si insiste. */
  const liberi = useRef(new Set<Angolo>());
  /** Gli angoli durante un gesto: lo stato si aggiorna solo quando finisce. */
  const vivi = useRef(angoli);
  const contorni = useRef<Mappa | null>(null);
  const cornice = useRef<HTMLDivElement>(null);
  const risultato = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let attivo = true;
    let tela: HTMLCanvasElement | null = null;
    riduci(foto, LATO_SORGENTE).then(
      (pronta) => {
        tela = pronta;
        contorni.current = null;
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
    // Tenendo premuta una freccia arrivano più spostamenti che fotogrammi: si disegna solo l'ultimo.
    const turno = requestAnimationFrame(() => {
      if (!sorgente?.width || !risultato.current) return;
      const ritocco = { angoli, coloriOriginali: originali };
      disegnaCopertina(sorgente, risultato.current, ritocco, LATO_RISULTATO);
    });
    return () => cancelAnimationFrame(turno);
  }, [sorgente, angoli, originali]);

  const mostra = useMostra(cornice, mosso, angoli);
  const metti = (nuovi: Angoli | ((attuali: Angoli) => Angoli)) => {
    setAgganciato(null);
    setAngoli(nuovi);
  };
  const gesti = useTrascina(
    cornice,
    {
      inizia: (angolo, area) => {
        vivi.current = angoli;
        setMosso({ angolo, ...area });
      },
      muovi: (angolo, dx, dy) => {
        vivi.current = sposta(vivi.current, angolo, dx, dy);
        mostra.current?.(vivi.current);
      },
      finisci: (angolo, spostato) => {
        setMosso(null);
        if (!spostato) return;
        const lasciati = vivi.current;
        let bordo: Punto | null = null;
        if (sorgente?.width && !liberi.current.has(angolo)) {
          contorni.current ??= contorniDi(sorgente);
          bordo = aggancia(contorni.current, lasciati, angolo);
        }
        metti(bordo ? { ...lasciati, [angolo]: bordo } : lasciati);
        if (bordo) setAgganciato({ angolo, prima: lasciati[angolo] });
        setNota(bordo ? 'Angolo agganciato al bordo.' : '');
      },
      tasto: (angolo, dx, dy, area) => {
        setMosso({ angolo, ...area });
        metti((attuali) => sposta(attuali, angolo, dx, dy));
        setNota('');
      },
      lascia: () => setMosso(null),
    },
    0.005,
  );
  const sgancia = () => {
    if (!agganciato) return;
    const { angolo, prima } = agganciato;
    liberi.current.add(angolo);
    metti((attuali) => ({ ...attuali, [angolo]: prima }));
    setNota('Rimesso dove l’avevi lasciato.');
  };
  const nomi = nomiNellaFoto(angoli);
  const contorno = (
    <svg className="contorno" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      <path fillRule="evenodd" d={forma(angoli).velo} />
      <polygon points={forma(angoli).bordo} />
    </svg>
  );

  const cerca = async () => {
    const trovati = await cercaAngoli(foto).catch(() => null);
    if (trovati) metti(trovati);
    liberi.current.clear();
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
                  data-angolo={angolo}
                  style={{ left: percento(angoli[angolo].x), top: percento(angoli[angolo].y) }}
                  {...gesti(angolo)}
                />
              ))}
              {mosso && (
                <div className="lente" aria-hidden="true">
                  <div style={{ width: mosso.w * INGRANDIMENTO, height: mosso.h * INGRANDIMENTO }}>
                    <img src={indirizzo} alt="" />
                    {contorno}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <p>
          Porta gli angoli su quelli del libro: trascinali, oppure selezionali e usa le frecce.{' '}
          <span role="status">{nota}</span>{' '}
          {agganciato && (
            <button type="button" className="come-link" onClick={sgancia}>
              Annulla l’aggancio
            </button>
          )}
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
              <button type="button" className="secondario" onClick={() => metti(ruota)}>
                Ruota
              </button>
            )}
            <button type="button" className="secondario" onClick={() => metti(intera)}>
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

/** Il contorno del libro e, tutto intorno, il velo che copre ciò che resta fuori. */
function forma(angoli: Angoli) {
  const punti = ORDINE_ANGOLI.map((nome) => `${angoli[nome].x} ${angoli[nome].y}`);
  return { velo: `M0 0H1V1H0ZM${punti.join('L')}Z`, bordo: punti.join(' ') };
}

/**
 * Durante un gesto muove a mano maniglia, contorno e lente, senza passare da React e senza rileggere
 * misure. Alla fine lo stato porta le stesse posizioni, e qui si toglie ciò che si era aggiunto.
 */
function useMostra(
  cornice: RefObject<HTMLElement | null>,
  mosso: ({ angolo: Angolo } & Area) | null,
  angoli: Angoli,
): RefObject<((nuovi: Angoli) => void) | null> {
  const mostra = useRef<((nuovi: Angoli) => void) | null>(null);
  // Prima che si veda: la lente nasce già al suo posto.
  useLayoutEffect(() => {
    const dove = cornice.current;
    if (!dove || !mosso) return;
    const { angolo, w, h } = mosso;
    const maniglia = dove.querySelector<HTMLElement>(`[data-angolo="${angolo}"]`);
    const lente = dove.querySelector<HTMLElement>('.lente');
    const foto = lente?.querySelector<HTMLElement>('div');
    const veli = [...dove.querySelectorAll('.contorno path')];
    const bordi = [...dove.querySelectorAll('.contorno polygon')];
    if (!maniglia || !lente || !foto) return;
    const lato = lente.offsetWidth;
    const mezzo = lente.clientWidth / 2;
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const partenza = angoli[angolo];
    const disegna = (nuovi: Angoli) => {
      const [x, y] = [nuovi[angolo].x * w, nuovi[angolo].y * h];
      const { velo, bordo } = forma(nuovi);
      for (const nodo of veli) nodo.setAttribute('d', velo);
      for (const nodo of bordi) nodo.setAttribute('points', bordo);
      const [dx, dy] = [x - partenza.x * w, y - partenza.y * h];
      maniglia.style.transform = `translate(${dx}px, ${dy}px) translate(-50%, -50%)`;
      // Sopra il dito; vicino al bordo alto non c'è posto, e allora va dall'altra parte della foto.
      const spazio = y > 10 * rem;
      const sinistra = spazio
        ? Math.min(w - lato, Math.max(0, x - lato / 2))
        : x < w / 2
          ? w - lato
          : 0;
      const sopra = spazio ? y - lato - 2.5 * rem : 0;
      lente.style.transform = `translate(${sinistra}px, ${sopra}px)`;
      const [fx, fy] = [mezzo - x * INGRANDIMENTO, mezzo - y * INGRANDIMENTO];
      foto.style.transform = `translate(${fx}px, ${fy}px)`;
    };
    disegna(angoli);
    mostra.current = disegna;
    return () => {
      mostra.current = null;
      maniglia.style.transform = '';
    };
  }, [cornice, mosso, angoli]);
  return mostra;
}
