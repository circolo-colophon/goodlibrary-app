import { useSyncExternalStore } from 'react';

/**
 * Da dove si è aperta l'app. `interno` è il browser dentro un'altra app, come una chat: non si può
 * installare nulla e ciò che si salva lì si perde facilmente.
 */
export type Ambiente =
  'installata' | 'iphone' | 'android' | 'interno-iphone' | 'interno-android' | 'altro';

const DENTRO_UN_APP =
  /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Telegram|Line\/|Snapchat|TikTok|musical_ly/i;

export function riconosci({
  agente,
  tocchi,
  installata,
}: {
  agente: string;
  /** Un iPad si presenta come un Mac, ma ha lo schermo che si tocca. */
  tocchi: number;
  installata: boolean;
}): Ambiente {
  if (installata) return 'installata';
  if (/iPhone|iPad|iPod/.test(agente) || (/Macintosh/.test(agente) && tocchi > 1)) {
    // I browser veri su iPhone scrivono tutti `Safari/`, quelli dentro le app di solito no.
    const interno = DENTRO_UN_APP.test(agente) || !/Safari\//.test(agente);
    return interno ? 'interno-iphone' : 'iphone';
  }
  if (/Android/.test(agente)) {
    return DENTRO_UN_APP.test(agente) || /; wv\)/.test(agente) ? 'interno-android' : 'android';
  }
  return 'altro';
}

export function ambiente(): Ambiente {
  const suIPhone = (navigator as { standalone?: boolean }).standalone === true;
  return riconosci({
    agente: navigator.userAgent,
    tocchi: navigator.maxTouchPoints,
    // `minimal-ui` è una finestra senza barra degli indirizzi: la usa chi non ha `standalone`.
    installata:
      suIPhone ||
      matchMedia('(display-mode: standalone)').matches ||
      matchMedia('(display-mode: minimal-ui)').matches,
  });
}

/**
 * Come si installa da qui, quando non c'è un pulsante. `passa-a-…`: da qui non si può, o non
 * conviene, e si dice quale programma aprire.
 */
export type Modo =
  | 'iphone'
  | 'mac'
  | 'android'
  | 'firefox-android'
  | 'firefox-windows'
  | 'edge'
  | 'chrome'
  | 'passa-a-safari'
  | 'passa-a-chrome';

/**
 * Dove l'app installata ha un archivio suo, e parte vuota. Riletto il 31/12/2026:
 * - iPhone e iPad: https://webkit.org/tracking-prevention/
 * - Mac: «Safari does not copy over any other kind of local storage», cioè solo i cookie, che qui
 *   non si usano: https://webkit.org/blog/14445/webkit-features-in-safari-17-0/
 * Chrome ed Edge usano lo stesso archivio dentro e fuori dall'app. Così Firefox su Windows:
 * https://firefox-source-docs.mozilla.org/browser/components/taskbartabs/docs/index.html
 */
export const SEPARATI: readonly Modo[] = ['iphone', 'mac', 'passa-a-safari', 'passa-a-chrome'];

export function modoDi(agente: string, tocchi: number): Modo {
  const dove = riconosci({ agente, tocchi, installata: false });
  if (dove === 'interno-iphone') return 'passa-a-safari';
  if (dove === 'interno-android') return 'passa-a-chrome';
  if (dove === 'iphone') {
    return /CriOS|FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo/.test(agente) ? 'passa-a-safari' : 'iphone';
  }
  const firefox = /Firefox\//.test(agente);
  if (dove === 'android') return firefox ? 'firefox-android' : 'android';
  // Su Mac e Linux Firefox non installa nulla.
  if (firefox) return /Windows/.test(agente) ? 'firefox-windows' : 'passa-a-chrome';
  if (/Edg\//.test(agente)) return 'edge';
  if (/Macintosh/.test(agente) && /Version\/.*Safari\//.test(agente)) return 'mac';
  return 'chrome';
}

export const modo = (): Modo => modoDi(navigator.userAgent, navigator.maxTouchPoints);

/** Lo hanno Chrome e chi gli somiglia: permette di proporre l'installazione con un pulsante. */
interface PropostaInstallazione extends Event {
  prompt(): Promise<unknown>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Com'è andata la richiesta fatta da quando la pagina è aperta. */
export type EsitoInstallazione = 'attesa' | 'accettata' | 'rifiutata' | null;

interface Stato {
  proposta: PropostaInstallazione | null;
  esito: EsitoInstallazione;
}
let stato: Stato = { proposta: null, esito: null };
const ascoltatori = new Set<() => void>();
const cambia = (nuovo: Stato) => {
  stato = nuovo;
  for (const avvisa of ascoltatori) avvisa();
};

/**
 * La proposta può arrivare all'apertura o molto dopo: a chi non è mai stato qui Chrome la fa solo
 * dopo un tocco e 30 secondi (https://web.dev/articles/install-criteria). Se arriva, l'app non è
 * installata: `segna` lo ricorda.
 */
export function ascoltaInstallazione(segna: (installata: boolean) => void): void {
  if (ambiente() === 'installata') segna(true);
  window.addEventListener('beforeinstallprompt', (evento) => {
    if (ambiente() === 'installata') return;
    evento.preventDefault();
    cambia({ ...stato, proposta: evento as PropostaInstallazione });
    segna(false);
  });
  window.addEventListener('appinstalled', () => {
    cambia({ proposta: null, esito: 'accettata' });
    segna(true);
  });
}

async function proponi(): Promise<void> {
  const { proposta } = stato;
  if (!proposta) return;
  // Si può usare una volta sola.
  cambia({ proposta: null, esito: 'attesa' });
  let esito: EsitoInstallazione = null;
  try {
    await proposta.prompt();
    const { outcome } = await proposta.userChoice;
    esito = outcome === 'accepted' ? 'accettata' : 'rifiutata';
  } catch {
    // Il browser non ha voluto chiedere: restano i passi scritti.
  }
  if (stato.esito === 'attesa') cambia({ ...stato, esito });
}

/** `proponi` apre la richiesta del browser; è `null` se ora non si può. */
export function useInstalla(): {
  proponi: (() => Promise<void>) | null;
  esito: EsitoInstallazione;
} {
  const { proposta, esito } = useSyncExternalStore(
    (avvisa) => {
      ascoltatori.add(avvisa);
      return () => ascoltatori.delete(avvisa);
    },
    () => stato,
  );
  return { proponi: proposta && proponi, esito };
}
