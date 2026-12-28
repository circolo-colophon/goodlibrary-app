import { type ReactNode, useEffect, useId, useRef } from 'react';

/** Una finestra sopra la pagina. Il browser tiene il fuoco dentro e lo restituisce alla chiusura. */
export function Finestra({
  titolo,
  chiudi,
  children,
}: {
  titolo: string;
  chiudi: () => void;
  children: ReactNode;
}) {
  const finestra = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const nodo = finestra.current;
    nodo?.showModal();
    return () => nodo?.close();
  }, []);
  return (
    <dialog
      ref={finestra}
      className="finestra"
      aria-labelledby={id}
      onCancel={(evento) => {
        evento.preventDefault();
        chiudi();
      }}
    >
      <h2 id={id}>{titolo}</h2>
      {children}
    </dialog>
  );
}
