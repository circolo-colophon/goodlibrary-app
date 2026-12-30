import { Icona } from '../Icona';

/** Una casella che cerca mentre si scrive. */
export function CampoCerca({
  nome,
  esempio,
  cercato,
  cambia,
  subito = false,
}: {
  /** Che cosa si cerca, per chi usa uno screen reader. */
  nome: string;
  esempio: string;
  cercato: string;
  cambia: (testo: string) => void;
  /** Il campo compare perché lo si è chiesto: si scrive senza un altro tocco. */
  subito?: boolean;
}) {
  return (
    <label className="campo-cerca">
      <Icona nome="cerca" />
      <span className="nascosto">{nome}</span>
      <input
        type="search"
        placeholder={esempio}
        value={cercato}
        // biome-ignore lint/a11y/noAutofocus: il campo compare perché lo si è chiesto.
        autoFocus={subito && !cercato}
        autoComplete="off"
        enterKeyHint="search"
        onChange={(evento) => cambia(evento.target.value)}
        onKeyDown={(evento) => {
          // La ricerca è già fatta: «Invio» sul telefono chiude solo la tastiera.
          if (evento.key === 'Enter') evento.currentTarget.blur();
        }}
      />
    </label>
  );
}
