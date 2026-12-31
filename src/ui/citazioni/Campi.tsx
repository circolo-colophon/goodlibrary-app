import type { ReactNode, Ref } from 'react';

/** Il testo di una citazione e la sua pagina: gli stessi campi per aggiungerla e per correggerla. */
export function CampiCitazione({
  testo,
  pagina,
  scrivi,
  scriviPagina,
  nodo,
  subito = false,
  notaPagina,
  children,
}: {
  testo: string;
  pagina: string;
  scrivi: (testo: string) => void;
  scriviPagina: (pagina: string) => void;
  nodo?: Ref<HTMLTextAreaElement>;
  /** Il campo compare perché lo si è chiesto: si scrive senza un altro tocco. */
  subito?: boolean;
  notaPagina?: string | undefined;
  /** Ciò che sta tra il testo e la pagina. */
  children?: ReactNode;
}) {
  return (
    <>
      <label>
        Testo della citazione
        <textarea
          ref={nodo}
          className="scrivi-citazione"
          rows={8}
          value={testo}
          // biome-ignore lint/a11y/noAutofocus: vedi `subito`.
          autoFocus={subito}
          onChange={(evento) => scrivi(evento.target.value)}
        />
      </label>
      {children}
      <label className="campo-pagina">
        Pagina (facoltativa)
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={pagina}
          onChange={(evento) => scriviPagina(evento.target.value)}
        />
        {notaPagina && <small>{notaPagina}</small>}
      </label>
    </>
  );
}
