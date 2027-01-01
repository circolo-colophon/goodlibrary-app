import type { Effetto } from '../../dominio/stagioni';
import { DI_FONDO, quiete } from '../movimento';
import { attesa, disegno, durata, lato, passaggio, quanti, type Sorte, sorteggia } from './moto';
import './stagioni.css';

/** Una copertina in arrivo può tardare, o non arrivare mai se non c'è rete: poi si parte lo stesso. */
const PAZIENZA = 3_000;

const pausa = (ms: number) => new Promise((avanti) => setTimeout(avanti, ms));
const fotogramma = () => new Promise((avanti) => requestAnimationFrame(avanti));

/** I libri, o ciò che una pagina ha sotto il titolo, che invece c'è subito. */
const CONTENUTO = 'main :is(.faccia, .dorso, .pagina > :not(.testata))';

/** Aspetta che la pagina si veda, con le sue copertine, e che non si muova più nulla. */
async function paginaInVista(fermato: () => boolean): Promise<void> {
  const libri = document.getElementsByClassName('faccia');
  while (!document.querySelector(CONTENUTO) && !fermato()) await pausa(100);
  const fine = performance.now() + PAZIENZA;
  const mancano = () =>
    [...libri].some(
      (faccia) =>
        !faccia.classList.contains('cartoncino') && !faccia.querySelector('img')?.complete,
    );
  while (mancano() && performance.now() < fine && !fermato()) await pausa(100);
  await quiete();
  // Con l'app nascosta non ci sono fotogrammi: si parte quando torna davanti.
  await fotogramma();
  await fotogramma();
}

/**
 * Da sola `pause` aspetta il fotogramma dopo, che con l'app nascosta non arriva: tornando i pezzi
 * salterebbero avanti tutti insieme. Scrivendo l'ora la pausa è immediata.
 */
function ferma(moto: Animation): void {
  const ora = moto.currentTime;
  moto.pause();
  moto.currentTime = ora;
}

interface Pezzo {
  nodo: HTMLElement;
  sorte: Sorte;
  moto: Animation;
}

/**
 * Fa passare un effetto dietro alla pagina finché non si chiama la funzione che restituisce. Sta in
 * fondo a `body`, fuori da `main`, che entrando di lato lo trascinerebbe con sé. Muove solo
 * `transform` e `opacity`, quindi il lavoro è del compositore: qui si torna solo quando un pezzo esce.
 */
export function avvia(effetto: Effetto): () => void {
  const aria = document.createElement('div');
  const pezzi: Pezzo[] = [];
  let fermato = false;
  let forza = 0;
  let [larghezza, altezza] = [0, 0];

  /** Un altro passaggio dello stesso pezzo, da un altro punto. */
  const passa = (nodo: HTMLElement, delay: number): Omit<Pezzo, 'nodo'> => {
    const sorte = sorteggia(effetto);
    const moto = nodo.animate(passaggio(effetto, forza, sorte, larghezza, altezza), {
      duration: durata(effetto),
      delay,
      fill: 'both',
    });
    moto.id = DI_FONDO;
    if (document.visibilityState === 'hidden') ferma(moto);
    return { sorte, moto };
  };

  const continua = (pezzo: Pezzo) => {
    pezzo.moto.onfinish = () => {
      pezzo.moto.cancel();
      Object.assign(pezzo, passa(pezzo.nodo, 0));
      continua(pezzo);
    };
  };

  const riempi = () => {
    const totale = quanti(effetto, larghezza);
    for (const { nodo, moto } of pezzi.splice(totale)) {
      moto.cancel();
      nodo.remove();
    }
    for (let k = pezzi.length; k < totale; k++) {
      const nodo = document.createElement('i');
      nodo.style.width = `${lato(effetto, k)}px`;
      nodo.innerHTML = disegno(effetto, k);
      aria.append(nodo);
      const pezzo = { nodo, ...passa(nodo, attesa(k, totale)) };
      continua(pezzo);
      pezzi.push(pezzo);
    }
  };

  // Girando il telefono ogni pezzo continua da dov'era, sul nuovo schermo. L'altezza da sola cambia
  // anche scorrendo, quando la barra del browser si nasconde: la prende il passaggio dopo.
  const misure = new ResizeObserver(([voce]) => {
    if (!voce) return;
    const { width, height } = voce.contentRect;
    const girato = width !== larghezza;
    [larghezza, altezza] = [width, height];
    if (!girato) return;
    for (const { sorte, moto } of pezzi) {
      const dati = moto.effect as KeyframeEffect;
      dati.setKeyframes(passaggio(effetto, forza, sorte, larghezza, altezza));
    }
    riempi();
  });

  const inPrimoPiano = () => {
    const nascosta = document.visibilityState === 'hidden';
    for (const { moto } of pezzi) nascosta ? ferma(moto) : moto.play();
  };

  void paginaInVista(() => fermato).then(() => {
    if (fermato) return;
    aria.className = 'stagione';
    aria.dataset.stagione = effetto;
    aria.setAttribute('aria-hidden', 'true');
    document.body.append(aria);
    forza = Number(getComputedStyle(aria).getPropertyValue('--forza'));
    [larghezza, altezza] = [aria.clientWidth, aria.clientHeight];
    riempi();
    misure.observe(aria);
    document.addEventListener('visibilitychange', inPrimoPiano);
  });

  return () => {
    fermato = true;
    misure.disconnect();
    document.removeEventListener('visibilitychange', inPrimoPiano);
    for (const { moto } of pezzi) moto.cancel();
    aria.remove();
  };
}
