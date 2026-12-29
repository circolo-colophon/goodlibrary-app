import { type ReactNode, useRef, useState } from 'react';
import type { Relazione } from '../../dominio/amicizie';
import { archivio, visibili } from '../dati';

export interface Persona {
  login: string;
  nome: string;
}
export type Decidi = (persona: Persona, prima: Relazione, si: boolean) => void;

const esito = ({ nome }: Persona, prima: Relazione, si: boolean, ora: Relazione): string => {
  if (si) {
    return ora === 'amici'
      ? `Ora tu e ${nome} siete amici: vi vedete a vicenda.`
      : `Hai chiesto l’amicizia a ${nome}. Se accetta, vi vedete a vicenda.`;
  }
  if (prima === 'ricevuta') return `Hai rifiutato la richiesta di ${nome}, che non riceve avvisi.`;
  if (prima === 'inviata') return `Hai annullato la richiesta a ${nome}.`;
  return `Tu e ${nome} non siete più amici.`;
};

/** Scrive una decisione e racconta com'è andata. Il messaggio va messo in un punto che non sparisce. */
export function useDecidi(): { decidi: Decidi; messaggio: ReactNode } {
  const [testo, setTesto] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const zona = useRef<HTMLDivElement>(null);
  const decidi: Decidi = async (persona, prima, si) => {
    setErrore(null);
    setTesto(null);
    try {
      await archivio.decidiAmicizia(persona.login, si);
      const ora = (await visibili.relazioni()).get(persona.login) ?? 'nessuna';
      setTesto(esito(persona, prima, si, ora));
      // Il pulsante toccato sparisce o cambia posto: la tastiera riparte da qui.
      zona.current?.focus({ preventScroll: true });
    } catch (problema) {
      setErrore(problema instanceof Error ? problema.message : 'Non riuscito.');
    }
  };
  const messaggio = (
    <div ref={zona} tabIndex={-1} className="esito">
      <div role="status">{testo && <p className="appena-finito">{testo}</p>}</div>
      {errore && (
        <p role="alert" className="errore">
          {errore}
        </p>
      )}
    </div>
  );
  return { decidi, messaggio };
}

/** Ciò che si può fare con chi non è ancora un amico. */
export function Legame({
  persona,
  relazione,
  decidi,
}: {
  persona: Persona;
  relazione: Exclude<Relazione, 'amici'>;
  decidi: Decidi;
}) {
  const { nome } = persona;
  if (relazione === 'ricevuta') {
    return (
      <div className="azioni">
        <button type="button" onClick={() => decidi(persona, relazione, true)}>
          Accetta<span className="nascosto"> la richiesta di {nome}</span>
        </button>
        <button
          type="button"
          className="secondario"
          onClick={() => decidi(persona, relazione, false)}
        >
          Rifiuta<span className="nascosto"> la richiesta di {nome}</span>
        </button>
      </div>
    );
  }
  if (relazione === 'inviata') {
    return (
      <div className="azioni">
        <span>Hai chiesto l’amicizia</span>
        <button
          type="button"
          className="secondario"
          onClick={() => decidi(persona, relazione, false)}
        >
          Annulla<span className="nascosto"> la richiesta a {nome}</span>
        </button>
      </div>
    );
  }
  return (
    <div className="azioni">
      <button type="button" className="secondario" onClick={() => decidi(persona, relazione, true)}>
        Chiedi l’amicizia<span className="nascosto"> a {nome}</span>
      </button>
    </div>
  );
}
