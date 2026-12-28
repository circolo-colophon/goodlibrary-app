import { type ReactNode, useState } from 'react';

/** Per le azioni che non si annullano: il primo tocco spiega, il secondo esegue. */
export function BottoneConferma({
  children,
  domanda,
  conferma,
  esegui,
}: {
  children: ReactNode;
  domanda: ReactNode;
  conferma: string;
  esegui: () => void;
}) {
  const [aperto, setAperto] = useState(false);
  if (!aperto) {
    return (
      <button type="button" className="secondario" onClick={() => setAperto(true)}>
        {children}
      </button>
    );
  }
  return (
    <div className="conferma" role="alert">
      <p>{domanda}</p>
      <div className="azioni">
        <button
          type="button"
          onClick={() => {
            setAperto(false);
            esegui();
          }}
        >
          {conferma}
        </button>
        <button type="button" className="secondario" onClick={() => setAperto(false)}>
          Annulla
        </button>
      </div>
    </div>
  );
}
