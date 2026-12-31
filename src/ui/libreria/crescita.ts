import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { calco, fermo, pronta } from '../movimento';
import './crescita.css';

/*
 * In Vetrina la copertina toccata cresce fino al suo posto nella scheda, e tornando indietro rientra
 * dov'era. A muoversi è una copia sopra la pagina, che intanto è già quella nuova e si può toccare.
 */

const DURATA = 340;
const CURVA = 'cubic-bezier(0.3, 0, 0.1, 1)';
/** Quanto si aspetta che nella pagina nuova compaia il posto d'arrivo, prima di lasciar perdere. */
const PAZIENZA = 700;
/** La copertina più alta della scheda, in pixel: la copia dev'essere nitida anche lì. */
const ALTA = 400;

interface Viaggio {
  id: string;
  /** Lo strato sopra la pagina, con la copia di com'era in partenza. */
  strato: HTMLElement;
  copia: HTMLElement;
  da: DOMRect;
  scade: ReturnType<typeof setTimeout>;
  moto?: Animation;
}
let viaggio: Viaggio | null = null;
/** Da dove si è aperta l'ultima scheda: lo stesso libro può stare anche nel riquadro in alto. */
let provenienza: { id: string; dove: 'griglia' | 'riquadro' | 'accanto' | 'cinque' } | null = null;
/** Il browser ha già mostrato il ritorno, seguendo il dito: un secondo movimento sarebbe di troppo. */
let giaMostrato = false;

const siVede = ({ top, bottom, height }: DOMRect) =>
  height > 0 && Math.min(innerHeight, bottom) - Math.max(0, top) >= height / 2;

/** Il posto d'arrivo si nasconde finché la copia è in viaggio: il libro è uno solo. */
const nascondi = (posto: HTMLElement) => posto.setAttribute('data-attesa', '');
const mostraPosti = () => {
  for (const posto of document.querySelectorAll('[data-attesa]')) {
    posto.removeAttribute('data-attesa');
  }
};

function smetti(): void {
  if (!viaggio) return;
  clearTimeout(viaggio.scade);
  mostraPosti();
  viaggio.moto?.cancel();
  viaggio.strato.remove();
  viaggio = null;
}

function parti(id: string, nodo: HTMLElement | null | undefined): void {
  // Chi torna indietro a metà strada riparte da dov'è.
  const da =
    viaggio?.id === id && viaggio.moto
      ? viaggio.strato.getBoundingClientRect()
      : nodo?.getBoundingClientRect();
  smetti();
  if (!nodo || !da || !siVede(da) || fermo()) return;
  const copia = calco(nodo, ALTA);
  copia.removeAttribute('data-attesa');
  const strato = document.createElement('div');
  strato.className = 'crescita';
  strato.setAttribute('aria-hidden', 'true');
  strato.append(copia);
  metti(strato, da);
  metti(copia, { left: 0, top: 0, width: da.width, height: da.height });
  document.body.append(strato);
  viaggio = { id, strato, copia, da, scade: setTimeout(smetti, PAZIENZA) };
}

function metti(
  nodo: HTMLElement,
  { left, top, width, height }: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): void {
  const misure = { left, top, width, height };
  for (const [nome, valore] of Object.entries(misure)) nodo.style.setProperty(nome, `${valore}px`);
}

/** `allungata`: nella scheda la copertina ha la forma vera del libro, non sempre 2:3. */
function arriva(meta: HTMLElement, allungata: boolean): void {
  if (!viaggio) return;
  const { strato, copia, da } = viaggio;
  clearTimeout(viaggio.scade);
  const immagine = copia.querySelector('canvas');
  const { left, top, width, height } = meta.getBoundingClientRect();
  const alta = allungata && immagine ? (width * immagine.height) / immagine.width : height;
  // Sotto la copia di partenza c'è già quella d'arrivo, con la stessa immagine: in mezzo si scambiano.
  const arrivo = calco(meta);
  arrivo.removeAttribute('data-attesa');
  if (immagine) {
    const sua = document.createElement('canvas');
    [sua.width, sua.height] = [immagine.width, immagine.height];
    sua.getContext('2d')?.drawImage(immagine, 0, 0);
    if (allungata || immagine.dataset.piena) sua.dataset.piena = 'true';
    const faccia = arrivo.matches('.faccia') ? arrivo : arrivo.querySelector('.faccia');
    faccia?.querySelector('canvas')?.remove();
    faccia?.prepend(sua);
  }
  metti(strato, { left, top, width, height: alta });
  metti(arrivo, { left: 0, top: 0, width, height: alta });
  strato.prepend(arrivo);
  nascondi(meta);
  const [x, y] = [da.width / width, da.height / alta];
  copia.style.transform = `scale(${1 / x}, ${1 / y})`;
  copia.animate(
    [{ opacity: 1 }, { opacity: 1, offset: 0.15 }, { opacity: 0, offset: 0.7 }, { opacity: 0 }],
    {
      duration: DURATA,
      fill: 'both',
    },
  );
  const moto = strato.animate(
    [
      { transform: `translate(${da.left - left}px, ${da.top - top}px) scale(${x}, ${y})` },
      { transform: 'none' },
    ],
    { duration: DURATA, easing: CURVA, fill: 'both' },
  );
  viaggio.moto = moto;
  const questo = viaggio;
  const quota = scrollY;
  const segui = () => {
    if (scrollY !== quota) moto.finish();
  };
  addEventListener('scroll', segui, { passive: true });
  moto.onfinish = async () => {
    removeEventListener('scroll', segui);
    if (viaggio === questo) mostraPosti();
    // La copia resta finché quella vera non è disegnata, o al suo posto si vedrebbe un lampo.
    if (immagine) await aspetta(() => meta.querySelector('img')?.complete === true, PAZIENZA);
    await pronta(meta);
    if (viaggio === questo) smetti();
  };
}

/** Riprova a ogni fotogramma. */
function aspetta(vero: () => boolean, quanto: number): Promise<boolean> {
  const inizio = performance.now();
  return new Promise((fatto) => {
    const guarda = () => {
      if (vero()) fatto(true);
      else if (performance.now() - inizio > quanto) fatto(false);
      else requestAnimationFrame(guarda);
    };
    requestAnimationFrame(guarda);
  });
}

const SCHEDA = /^#\/libri\/([^/]+)$/;
const ELENCO = /^(#\/?|#\/libri\/?|#\/amici\/[^/]+)?$/;

/** Da chiamare una volta: ricorda quale copertina si è toccata, prima che la pagina cambi. */
export function ascoltaCopertine(): void {
  addEventListener('popstate', (evento) => {
    giaMostrato = 'hasUAVisualTransition' in evento && evento.hasUAVisualTransition === true;
  });
  addEventListener('hashchange', () => {
    // Dopo che la pagina è cambiata.
    setTimeout(() => {
      giaMostrato = false;
    });
  });
  document.addEventListener('click', (evento) => {
    if (evento.defaultPrevented || evento.button || evento.metaKey || evento.ctrlKey) return;
    if (evento.shiftKey || evento.altKey || !(evento.target instanceof Element)) return;
    const link = evento.target.closest<HTMLAnchorElement>('.vetrina a');
    const id = SCHEDA.exec(link?.getAttribute('href') ?? '')?.[1];
    if (!link || !id) return;
    const dove = link.matches('.tessera')
      ? 'griglia'
      : link.closest('.anche-in-lettura')
        ? 'accanto'
        : link.closest('.cinque')
          ? 'cinque'
          : 'riquadro';
    provenienza = { id, dove };
    parti(id, copertinaIn(id, dove));
  });
}

function copertinaIn(id: string, dove: string): HTMLElement | null {
  const suo = `[href="#/libri/${id}"]`;
  if (dove === 'griglia') return document.querySelector(`.tessera${suo} .tessera-copertina`);
  if (dove === 'cinque') return document.querySelector(`.cinque ${suo} .faccia`);
  if (dove === 'accanto') return document.querySelector(`.anche-in-lettura ${suo} .faccia`);
  return document.querySelector(`.in-lettura:has(> .in-lettura-testo ${suo}) > .faccia`);
}

/** Per il riquadro con la copertina, nella scheda. */
export function useCrescita(id: string): RefObject<HTMLDivElement | null> {
  const riquadro = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const nodo = riquadro.current;
    const faccia = () => nodo?.querySelector<HTMLElement>(':scope > .faccia');
    const qui = faccia();
    if (qui && viaggio?.id === id && !viaggio.moto) arriva(qui, true);
    // Mentre si smonta la scheda la copertina è ancora al suo posto.
    return () => {
      const inVetrina = window.aspetto.leggi() === 'vetrina';
      if (inVetrina && !giaMostrato && ELENCO.test(location.hash)) parti(id, faccia());
      else smetti();
    };
  }, [id]);
  return riquadro;
}

/** Per l'elenco: se una copertina sta tornando, la porta al suo posto appena c'è. */
export function useRientro(): void {
  useEffect(() => {
    const questo = viaggio;
    if (!questo || questo.moto) return;
    const { id } = questo;
    const dove = provenienza?.id === id ? provenienza.dove : 'griglia';
    let prima: number | undefined;
    // I primi fotogrammi servono all'elenco per tornare dov'era: si parte quando sta fermo.
    void aspetta(() => {
      const nodo = copertinaIn(id, dove) ?? copertinaIn(id, 'griglia');
      if (nodo && viaggio === questo) nascondi(nodo);
      const posto = nodo?.getBoundingClientRect();
      const quieto = posto !== undefined && posto.top === prima && siVede(posto);
      prima = posto?.top;
      return quieto;
    }, PAZIENZA / 2).then((trovato) => {
      if (viaggio !== questo) return;
      const meta = copertinaIn(id, dove) ?? copertinaIn(id, 'griglia');
      if (trovato && meta) arriva(meta, false);
      else smetti();
    });
  }, []);
}
