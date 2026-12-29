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
    installata: suIPhone || matchMedia('(display-mode: standalone)').matches,
  });
}

/** Lo ha solo Chrome: permette di proporre l'installazione quando ha senso, con un pulsante. */
interface PropostaInstallazione extends Event {
  prompt(): Promise<unknown>;
}

let proposta: PropostaInstallazione | null = null;
const ascoltatori = new Set<() => void>();
const cambia = (nuova: PropostaInstallazione | null) => {
  proposta = nuova;
  for (const avvisa of ascoltatori) avvisa();
};

/** L'evento arriva una volta sola, poco dopo l'apertura: va colto subito. */
export function ascoltaInstallazione(): void {
  window.addEventListener('beforeinstallprompt', (evento) => {
    if (ambiente() !== 'android') return;
    evento.preventDefault();
    cambia(evento as PropostaInstallazione);
  });
  window.addEventListener('appinstalled', () => cambia(null));
}

/** La funzione che apre la richiesta di Chrome, `null` se ora non si può. */
export function useInstalla(): (() => void) | null {
  const attuale = useSyncExternalStore(
    (avvisa) => {
      ascoltatori.add(avvisa);
      return () => ascoltatori.delete(avvisa);
    },
    () => proposta,
  );
  return (
    attuale &&
    (() => {
      // Si può usare una volta sola.
      cambia(null);
      void attuale.prompt();
    })
  );
}
