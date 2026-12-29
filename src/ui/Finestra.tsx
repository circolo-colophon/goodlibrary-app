import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';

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
  // Non `useEffect`: si chiuderebbe quando è già fuori dalla pagina, e il fuoco andrebbe perso.
  useLayoutEffect(() => {
    const nodo = finestra.current;
    nodo?.showModal();
    // Il titolo, così si sente che cosa si è aperto; il primo comando è un Tab più avanti.
    nodo?.querySelector('h2')?.focus();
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
      <h2 id={id} tabIndex={-1}>
        {titolo}
      </h2>
      {children}
    </dialog>
  );
}
