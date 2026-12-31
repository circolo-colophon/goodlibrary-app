import type { ComponentProps, MouseEvent } from 'react';
import { sessione } from './dati';
import { conFotocamera } from './PrendiFoto';

/**
 * L'unica casella che apre la fotocamera da «Aggiungi». Sta fuori dalle pagine: toccando il
 * pulsante la pagina cambia, e una casella che sparisce perderebbe la foto.
 */
let casella: HTMLInputElement | null = null;
/** Quando si è toccato: da lì si conta il tempo per libro. */
let tocco = 0;

/** Da mettere una volta sola nell'app, sempre presente. */
export function FotocameraPronta() {
  return (
    <input
      ref={(nodo) => {
        casella = nodo;
      }}
      type="file"
      accept="image/*"
      capture="environment"
      hidden
      onChange={(evento) => {
        const file = evento.target.files?.[0];
        evento.target.value = '';
        if (!file) return;
        void sessione.carica().then(() => {
          sessione.daCapo();
          return sessione.aggiungiFoto('copertina', file, tocco);
        });
      }}
    />
  );
}

function apri(evento: MouseEvent) {
  // Chi lo apre in un'altra scheda vuole solo la pagina.
  if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
  if (!sessione.daCapo() || !casella || !conFotocamera()) return;
  // Prima la pagina, poi la fotocamera, nello stesso tocco: chi la chiude si trova già lì.
  evento.preventDefault();
  window.location.hash = '#/aggiungi';
  tocco = Date.now();
  casella.click();
}

/**
 * Il link ad «Aggiungi». Sul telefono apre subito la fotocamera, a meno che ci sia un libro a metà
 * da riprendere.
 */
export function ApriAggiungi(proprieta: Omit<ComponentProps<'a'>, 'href' | 'onClick'>) {
  // biome-ignore lint/a11y/useValidAnchor: porta davvero a una pagina, che si apre anche in un'altra scheda.
  return <a {...proprieta} href="#/aggiungi" onClick={apri} />;
}
